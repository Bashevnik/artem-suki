// Память бота: кто имеет доступ, копии заказов и сообщений, служебные отметки. Один объект на всё (имя «hub»).
import { DurableObject } from 'cloudflare:workers';

export const CATEGORIES = ['orders', 'messages', 'subs', 'mail'];
export const STATUSES = ['new', 'work', 'shipped', 'done', 'cancelled'];
const DAY = 864e5, KEEP = 400 * DAY; // столько же хранится оплаченный заказ
const MAX_REQUESTS = 50; // чужие /start не должны раздувать таблицу и засыпать владельца

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS users(uid INTEGER PRIMARY KEY AUTOINCREMENT, chat TEXT UNIQUE, username TEXT, name TEXT, role TEXT NOT NULL, mute TEXT NOT NULL DEFAULT '', pending TEXT, added TEXT);
        CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, paid TEXT, total INTEGER, test INTEGER, status TEXT NOT NULL DEFAULT 'new', track TEXT, note TEXT, by TEXT, changed TEXT, find TEXT, data TEXT);
        CREATE TABLE IF NOT EXISTS messages(n INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT UNIQUE, at TEXT, kind TEXT, data TEXT, done TEXT);
        CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT);`);
    });
  }
  q(sql, ...args) { return this.ctx.storage.sql.exec(sql, ...args).toArray(); }
  one(sql, ...args) { return this.q(sql, ...args)[0] || null; }

  // ——— люди ———
  // Кто пишет боту. Юзернейм нужен только чтобы один раз узнать приглашённого; дальше человека узнаём по chat id.
  async access({ chat, username, name }, isOwner) {
    let u = this.one('SELECT * FROM users WHERE chat=?', chat);
    const invite = !isOwner && username && (!u || u.role === 'request') && this.one("SELECT * FROM users WHERE role='invite' AND lower(username)=lower(?)", username);
    let fresh = false;
    if (isOwner && u?.role !== 'owner') {
      if (u) this.q("UPDATE users SET role='owner' WHERE uid=?", u.uid);
      else this.q("INSERT INTO users(chat,username,name,role,added) VALUES(?,?,?,'owner',?)", chat, username || null, name, new Date().toISOString());
    } else if (invite) {
      if (u) this.q('DELETE FROM users WHERE uid=?', u.uid);
      this.q("UPDATE users SET chat=?, username=?, name=?, role='staff' WHERE uid=?", chat, username, name, invite.uid);
      fresh = true;
    } else if (!isOwner && u?.role === 'owner') { // убрали из TELEGRAM_CHAT_ID
      this.q("UPDATE users SET role='request' WHERE uid=?", u.uid);
    } else if (!u) {
      if (this.one("SELECT COUNT(*) n FROM users WHERE role IN ('request','blocked')").n >= MAX_REQUESTS) return { role: 'blocked' };
      this.q("INSERT INTO users(chat,username,name,role,added) VALUES(?,?,?,'request',?)", chat, username || null, name, new Date().toISOString());
      fresh = true;
    }
    if (u) this.q('UPDATE users SET username=?, name=? WHERE chat=?', username || null, name, chat);
    u = this.one('SELECT * FROM users WHERE chat=?', chat);
    return { ...u, fresh };
  }
  async users() { return this.q("SELECT * FROM users WHERE role IN ('owner','staff','invite','request') ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'staff' THEN 1 WHEN 'invite' THEN 2 ELSE 3 END, uid"); }
  async userById(uid) { return this.one('SELECT * FROM users WHERE uid=?', uid); }
  async invite(username) {
    const u = this.one('SELECT * FROM users WHERE lower(username)=lower(?) ORDER BY chat IS NULL', username);
    if (u && (u.role === 'owner' || u.role === 'staff' || u.role === 'invite')) return { state: 'exists', user: u };
    if (u?.chat) { this.q("UPDATE users SET role='staff' WHERE uid=?", u.uid); return { state: 'active', user: { ...u, role: 'staff' } }; }
    this.q("INSERT INTO users(username,name,role,added) VALUES(?,?,'invite',?)", username, '', new Date().toISOString());
    return { state: 'invited' };
  }
  // Ответ на заявку того, кто уже нажал Start
  async decide(uid, allow) {
    const u = this.one("SELECT * FROM users WHERE uid=? AND role='request'", uid);
    if (u) this.q('UPDATE users SET role=? WHERE uid=?', allow ? 'staff' : 'blocked', uid);
    return u;
  }
  async remove(uid) {
    const u = this.one("SELECT * FROM users WHERE uid=? AND role IN ('staff','invite')", uid);
    if (u) this.q('DELETE FROM users WHERE uid=?', uid);
    return u;
  }
  async setPending(chat, v) { this.q('UPDATE users SET pending=? WHERE chat=?', v, chat); }
  async toggleMute(chat, cat) {
    const u = this.one('SELECT mute FROM users WHERE chat=?', chat);
    if (!u || !CATEGORIES.includes(cat)) return;
    const set = new Set(u.mute.split(',').filter(Boolean));
    set.has(cat) ? set.delete(cat) : set.add(cat);
    this.q('UPDATE users SET mute=? WHERE chat=?', [...set].join(','), chat);
  }
  // Кому слать уведомление этого вида: владельцы из настроек и все допущенные, кроме отключивших
  async recipients(category, owners) {
    const known = new Map(this.q("SELECT chat, role, mute FROM users WHERE chat IS NOT NULL").map(u => [u.chat, u]));
    const all = new Set([...owners, ...[...known.values()].filter(u => u.role === 'staff').map(u => u.chat)]);
    return [...all].filter(c => !(known.get(c)?.mute || '').split(',').includes(category));
  }

  // ——— заказы ———
  async saveOrder(o) {
    const c = o.customer;
    const find = [o.id, c.name, c.email, c.phone, (c.phone || '').replace(/\D/g, ''), c.city, c.countryName].join(' ').toLowerCase();
    const data = { id: o.id, created: o.created, paidAt: o.paidAt, total: o.total, test: o.test, paymentIntent: o.paymentIntent, fileToken: o.fileToken, customer: c, items: o.items };
    this.q('INSERT OR IGNORE INTO orders(id,paid,total,test,find,data) VALUES(?,?,?,?,?,?)', o.id, o.paidAt, o.total, o.test ? 1 : 0, find, JSON.stringify(data));
  }
  row(r) { return r && { ...JSON.parse(r.data), status: r.status, track: r.track, note: r.note, by: r.by, changed: r.changed }; }
  async order(id) { return this.row(this.one('SELECT * FROM orders WHERE id=?', id)); }
  async orders(status, offset, limit) {
    const where = STATUSES.includes(status) ? 'WHERE status=?' : '', args = where ? [status] : [];
    return { total: this.one(`SELECT COUNT(*) n FROM orders ${where}`, ...args).n, rows: this.q(`SELECT * FROM orders ${where} ORDER BY paid DESC LIMIT ? OFFSET ?`, ...args, limit, offset).map(r => this.row(r)) };
  }
  async find(text) {
    const s = String(text).toLowerCase().trim();
    return this.q('SELECT * FROM orders WHERE instr(find, ?) > 0 OR instr(lower(coalesce(track,\'\')), ?) > 0 ORDER BY paid DESC LIMIT 8', s, s).map(r => this.row(r));
  }
  async allOrders() { return this.q('SELECT * FROM orders ORDER BY paid DESC').map(r => this.row(r)); }
  async setOrder(id, patch, by) {
    for (const k of ['status', 'track', 'note']) if (k in patch) this.q(`UPDATE orders SET ${k}=?, by=?, changed=? WHERE id=?`, patch[k], by, new Date().toISOString(), id);
    return this.order(id);
  }

  // ——— сообщения с форм, подписки, письма ———
  async addMessage(kind, data, key) {
    this.q('INSERT OR IGNORE INTO messages(key,at,kind,data) VALUES(?,?,?,?)', key, new Date().toISOString(), kind, JSON.stringify(data));
    return this.one('SELECT n FROM messages WHERE key=?', key).n;
  }
  msg(r) { return r && { n: r.n, at: r.at, kind: r.kind, done: r.done, data: JSON.parse(r.data) }; }
  async message(n) { return this.msg(this.one('SELECT * FROM messages WHERE n=?', n)); }
  async messages(offset, limit) { return { total: this.one('SELECT COUNT(*) n FROM messages').n, rows: this.q('SELECT * FROM messages ORDER BY n DESC LIMIT ? OFFSET ?', limit, offset).map(r => this.msg(r)) }; }
  async setDone(n, by) { this.q('UPDATE messages SET done=? WHERE n=?', by, n); return this.message(n); }

  async counts() {
    const by = Object.fromEntries(this.q('SELECT status, COUNT(*) n FROM orders GROUP BY status').map(r => [r.status, r.n]));
    return { orders: by, open: this.one('SELECT COUNT(*) n FROM messages WHERE done IS NULL').n, requests: this.one("SELECT COUNT(*) n FROM users WHERE role='request'").n };
  }
  async messageDates(since) { return this.q('SELECT kind, at FROM messages WHERE at>=?', since); }

  // ——— служебное ———
  async get(k) { const r = this.one('SELECT v FROM kv WHERE k=?', k); return r ? JSON.parse(r.v) : null; }
  async set(k, v) { this.q('INSERT INTO kv VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, JSON.stringify(v)); }
  async inbox() { return this.get('inbox'); }
  async setInbox(state) { await this.set('inbox', state); }
  async purge(now = Date.now()) {
    const old = new Date(now - KEEP).toISOString();
    this.q('DELETE FROM orders WHERE paid<?', old);
    this.q('DELETE FROM messages WHERE at<?', old);
    this.q("DELETE FROM users WHERE role IN ('request','blocked') AND added<?", new Date(now - 30 * DAY).toISOString());
  }
}
