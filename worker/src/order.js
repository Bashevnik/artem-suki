// Один Durable Object = один заказ. Операции внутри идут строго по очереди, поэтому повторный webhook ничего не удвоит.
import { DurableObject } from 'cloudflare:workers';
import { buildMail, sendMail } from './mail.js';
const DAY = 864e5, CHUNK = 1.5e6; // строка SQLite не больше 2 МБ
const RETRY = [1, 5, 15, 60, 180, 360, 720]; // минуты между попытками отправить письмо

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
  async alarm() {
    const o = await this.ctx.storage.get('order');
    if (!o || o.status !== 'paid' || o.mail.sent) { await this.ctx.storage.deleteAll(); return; }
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
    await this.ctx.storage.put('order', o);
    // заказ оплачен, письмо не ушло — повторяем, пока не уйдёт; после отправки заказ хранится ещё 400 дней
    await this.ctx.storage.setAlarm(Date.now() + (ok ? 400 * DAY : soon ? 1000 : RETRY[Math.min(o.mail.tries, RETRY.length) - 1] * (Number(this.env.RETRY_MINUTE_MS) || 6e4)));
  }
}
