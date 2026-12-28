// Один Durable Object = один заказ. Операции внутри идут строго по очереди, поэтому повторный webhook ничего не удвоит.
import { DurableObject } from 'cloudflare:workers';
import { buildMail, sendMail } from './mail.js';
import { orderCard } from './cards.js';
import { hubOf, tgReady, tgSend } from './telegram.js';
import { orderFiles } from './bot.js';
const DAY = 864e5, CHUNK = 1.5e6; // строка SQLite не больше 2 МБ
const RETRY = [1, 5, 15, 60, 180, 360, 720]; // минуты между попытками отправить письмо или уведомление
const TG_TRIES = 12; // письмо шлём, пока не уйдёт, а уведомление в Telegram после 12 попыток (~3 суток) бросаем

export class Order extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS files(name TEXT, part INTEGER, type TEXT, data BLOB, PRIMARY KEY(name, part));
        CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY);`);
    });
  }
  async create(order, files) {
    if (await this.ctx.storage.get('order')) throw new Error('order exists');
    for (const f of files) for (let i = 0; i * CHUNK < f.data.byteLength; i++)
      this.ctx.storage.sql.exec('INSERT INTO files VALUES(?,?,?,?)', f.name, i, f.type, f.data.slice(i * CHUNK, (i + 1) * CHUNK));
    await this.ctx.storage.put('order', { ...order, status: 'pending', mail: { tries: 0, sent: false, files: true } });
    await this.ctx.storage.setAlarm(Date.now() + 3 * DAY); // неоплаченный заказ с личными данными стирается
  }
  // Возвращает, что сделано: для журнала и тестов
  async stripeEvent(ev) {
    const o = await this.ctx.storage.get('order');
    if (!o) return 'unknown order';
    if (this.ctx.storage.sql.exec('SELECT 1 FROM events WHERE id=?', ev.id).toArray().length) return 'duplicate';
    const s = ev.session;
    let result = 'ignored';
    if (o.status !== 'paid') {
      if (s.paid) {
        if (s.currency !== 'eur' || s.amount !== o.total * 100) { console.error('amount mismatch', o.id); result = 'amount mismatch'; }
        else {
          Object.assign(o, { status: 'paid', paidAt: new Date().toISOString(), paymentIntent: s.paymentIntent, test: !s.live });
          if (tgReady(this.env)) o.tg = { tries: 0, sent: false, done: [] };
          await this.ctx.storage.setAlarm(Date.now());
          result = 'paid';
        }
      } else if (ev.type === 'checkout.session.completed') { o.status = 'processing'; await this.ctx.storage.setAlarm(Date.now() + 30 * DAY); result = 'processing'; }
      else if (ev.type === 'checkout.session.async_payment_failed') { o.status = 'failed'; result = 'failed'; }
    }
    await this.ctx.storage.put('order', o);
    this.ctx.storage.sql.exec('INSERT INTO events VALUES(?)', ev.id);
    return result;
  }
  // Счётчик писем с форм за день: отдельный объект «forms-<дата>», стирается сам
  async bump(cap) {
    const n = (await this.ctx.storage.get('forms') || 0) + 1;
    if (n > cap) return false;
    await this.ctx.storage.put('forms', n);
    await this.ctx.storage.setAlarm(Date.now() + 2 * DAY);
    return true;
  }
  async status(token) {
    const o = await this.ctx.storage.get('order');
    return o && o.statusToken === token ? { order: o.id, status: o.status, total: o.total } : null;
  }
  async file(name, token) {
    const o = await this.ctx.storage.get('order');
    if (!o || o.fileToken !== token) return null;
    const rows = this.ctx.storage.sql.exec('SELECT type, data FROM files WHERE name=? ORDER BY part', name).toArray();
    return rows.length ? { type: rows[0].type, data: await new Blob(rows.map(r => r.data)).arrayBuffer() } : null;
  }
  // Счётчики писем о заказе и уведомления в Telegram независимы: сбой одного не задерживает другое
  wait(tries) { return Date.now() + RETRY[Math.min(tries, RETRY.length) - 1] * (Number(this.env.RETRY_MINUTE_MS) || 6e4); }
  async mailOrder(o) {
    let ok = false, soon = false;
    try {
      // ключ повтора: Resend не отправит то же письмо второй раз, даже если ответ потерялся
      const r = await sendMail(this.env, buildMail(this.env, o, o.mail.files), `order-${o.id}-${o.mail.files ? 'a' : 'b'}`);
      ok = r.ok;
      if (!ok) {
        console.error('mail', o.id, r.status, (await r.text()).slice(0, 200));
        if (o.mail.files && (r.status === 400 || r.status === 422)) { o.mail.files = false; soon = true; } // почта не смогла забрать вложения: шлём со ссылками
      }
    } catch (e) { console.error('mail', o.id, e.message); }
    o.mail.tries++;
    o.mail.sent = ok;
    o.mail.next = soon ? Date.now() + 1000 : this.wait(o.mail.tries);
  }
  async tgOrder(o) {
    try {
      const hub = hubOf(this.env);
      await hub.saveOrder(o);
      const data = await hub.order(o.id); // со статусом: его могли поменять, пока шли повторы
      const card = orderCard(this.env, data, true), first = o.items.find(x => x.preview);
      if (first) card.photo = await this.file(first.preview, o.fileToken) || undefined; // кадр сумки в выбранном цвете с меткой гравировки
      // остальные картинки и логотипы досылаются следом; первая картинка уже в самой карточке
      const rest = { ...data, items: data.items.map(it => ({ ...it, preview: card.photo && it.preview === first.preview ? null : it.preview })) };
      const r = await tgSend(this.env, 'orders', card, o.tg.done, chat => orderFiles(this.env, chat, rest, name => this.file(name, o.fileToken)));
      o.tg.done = r.done;
      o.tg.sent = r.ok;
    } catch (e) { console.error('telegram', o.id, e.message); }
    o.tg.tries++;
    o.tg.next = this.wait(o.tg.tries);
    if (!o.tg.sent && o.tg.tries >= TG_TRIES) { console.error('telegram: не доставлено', o.id); o.tg.sent = true; }
  }
  async alarm() {
    const o = await this.ctx.storage.get('order');
    const jobs = o?.status === 'paid' ? [[o.mail, x => this.mailOrder(x)], ...(o.tg ? [[o.tg, x => this.tgOrder(x)]] : [])].filter(([s]) => !s.sent) : [];
    if (!jobs.length) { await this.ctx.storage.deleteAll(); return; }
    await Promise.all(jobs.filter(([s]) => !s.next || s.next <= Date.now() + 100).map(([, run]) => run(o)));
    await this.ctx.storage.put('order', o);
    // заказ оплачен, письмо не ушло — повторяем, пока не уйдёт; после отправки заказ хранится ещё 400 дней
    const next = jobs.map(([s]) => s).filter(s => !s.sent).map(s => s.next);
    await this.ctx.storage.setAlarm(next.length ? Math.min(...next) : Date.now() + 400 * DAY);
  }
}
