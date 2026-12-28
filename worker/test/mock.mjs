// Имитация Stripe, Resend, Telegram и почтового сервера IMAP для проверки без аккаунтов. Не настоящий Stripe: карты, отказ банка и 3-D Secure здесь не проверяются.
import http from 'node:http';
import net from 'node:net';
import { createHmac } from 'node:crypto';
export const SECRET = 'whsec_mock';
export const sessions = new Map(), mails = [], tg = [], ctl = { mail: [], tgFail: null, stripeFail: false };
export const inbox = { password: 'app pass', validity: 7, letters: [], logins: 0, commands: [] };
// Почтовый сервер: ровно те команды, что шлёт src/inbox.js, без TLS
export function startImap() {
  return new Promise(res => { const srv = net.createServer(sock => {
    sock.on('error', () => {});
    const say = s => sock.write(Buffer.from(s + '\r\n', 'latin1'));
    let buf = '';
    sock.on('data', d => {
      buf += d.toString('latin1');
      let i;
      while ((i = buf.indexOf('\r\n')) >= 0) {
        const [tag, ...w] = buf.slice(0, i).split(' '), line = w.join(' '); buf = buf.slice(i + 2);
        inbox.commands.push(line.replace(/^LOGIN .*/, 'LOGIN'));
        const uids = inbox.letters.map(x => x.uid), next = Math.max(10, ...uids) + 1;
        if (w[0] === 'LOGIN') { inbox.logins++; say(line.includes('"' + inbox.password + '"') ? tag + ' OK' : tag + ' NO [AUTHENTICATIONFAILED] Invalid credentials'); }
        else if (w[0] === 'EXAMINE') { say(`* OK [UIDVALIDITY ${inbox.validity}] ok`); say(`* OK [UIDNEXT ${next}] ok`); say(tag + ' OK [READ-ONLY]'); }
        else if (w[1] === 'SEARCH') { const from = +/UID (\d+):/.exec(line)[1]; say('* SEARCH ' + uids.filter(u => u >= from).join(' ')); say(tag + ' OK'); }
        else if (w[1] === 'FETCH') {
          const x = inbox.letters.find(l => l.uid === +w[2]), head = Buffer.from(x.head + '\r\n\r\n'), body = Buffer.from(x.body);
          say(`* 1 FETCH (UID ${x.uid} BODY[HEADER.FIELDS (FROM SUBJECT)] {${head.length}}`); sock.write(head);
          say(` BODY[TEXT]<0> {${body.length}}`); sock.write(body); say(')'); say(tag + ' OK');
        } else if (w[0] === 'LOGOUT') { say(tag + ' OK'); sock.end(); }
        else say(tag + ' BAD');
      }
    });
    say('* OK mock IMAP');
  }).listen(8793, 'localhost', () => res(srv)); });
}
const API = 'http://localhost:8787';
export const sign = (raw, secret = SECRET, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex')}`;
export const post = (raw, sig) => fetch(API + '/webhook', { method: 'POST', body: raw, headers: { 'Stripe-Signature': sig } });
let n = 0;
export const event = (s, o = {}) => JSON.stringify({ id: o.id || 'evt_' + ++n, type: o.type || 'checkout.session.completed', livemode: !!o.live, data: { object: { id: s.id, metadata: { order: s.p['metadata[order]'] }, payment_status: o.pay || 'paid', currency: o.currency || 'eur', amount_total: o.amount ?? s.amount, payment_intent: 'pi_mock' } } });
export function start() {
  return new Promise(res => { const srv = http.createServer(async (q, r) => {
    const chunks = []; for await (const c of q) chunks.push(c);
    const b = Buffer.concat(chunks).toString();
    const json = (o, s = 200) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.url === '/v1/checkout/sessions') {
      if (ctl.stripeFail) return json({ error: { type: 'api_error' } }, 500);
      const p = Object.fromEntries(new URLSearchParams(b)), id = 'cs_test_' + ++n;
      let amount = 0; for (let i = 0; p[`line_items[${i}][quantity]`]; i++) amount += +p[`line_items[${i}][price_data][unit_amount]`];
      const s = { id, p, amount, auth: q.headers.authorization, idem: q.headers['idempotency-key'] };
      sessions.set(id, s); return json({ id, url: `http://localhost:8790/pay/${id}` });
    }
    if (q.url === '/emails') { const status = ctl.mail.shift() || 200; mails.push({ status, key: q.headers['idempotency-key'], body: JSON.parse(b) }); return json({ id: 'm' }, status); }
    const bot = /^\/bot[\w:-]+\/(\w+)$/.exec(q.url);
    if (bot) {
      const type = q.headers['content-type'] || '';
      const p = /json/.test(type) ? JSON.parse(b || '{}') : Object.fromEntries(await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': type } }).formData());
      const file = p.photo || p.document, chat = p.chat_id === undefined ? undefined : String(p.chat_id);
      const rm = typeof p.reply_markup === 'string' ? JSON.parse(p.reply_markup) : p.reply_markup;
      let status = 200;
      if (ctl.tgFail && chat === ctl.tgFail && /^send/.test(bot[1])) { status = 500; ctl.tgFail = null; }
      const text = p.caption || p.text || '';
      tg.push({ status, method: bot[1], chat, text, alert: p.show_alert, photo: p.photo ? { type: file.type, size: file.size } : null, file: p.document ? { name: file.name, type: file.type, text: await file.text() } : null, buttons: (rm?.inline_keyboard || []).flat(), keyboard: rm?.keyboard });
      return json({ ok: status === 200, result: bot[1] === 'getMe' ? { username: 'ab_mock_bot' } : { message_id: ++n } }, status);
    }
    const m = /^\/(pay|done)\/(\w+)/.exec(q.url), s = m && sessions.get(m[2]);
    if (s && m[1] === 'pay') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(`<h1>Mock Stripe ${s.amount}</h1><a id="ok" href="/done/${s.id}">pay</a> <a id="no" href="${s.p.cancel_url}">back</a>`); }
    if (s) { const raw = event(s); await post(raw, sign(raw)); r.writeHead(302, { Location: s.p.success_url }); return r.end(); }
    json({}, 404);
  }).listen(8790, 'localhost', () => res(srv)); });
}
