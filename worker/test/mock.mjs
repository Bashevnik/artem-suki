// Имитация Stripe и Resend для проверки без аккаунтов. Не настоящий Stripe: карты, отказ банка и 3-D Secure здесь не проверяются.
import http from 'node:http';
import { createHmac } from 'node:crypto';
export const SECRET = 'whsec_mock';
export const sessions = new Map(), mails = [], ctl = { mail: [], stripeFail: false };
const API = 'http://localhost:8787';
export const sign = (raw, secret = SECRET, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex')}`;
export const post = (raw, sig) => fetch(API + '/webhook', { method: 'POST', body: raw, headers: { 'Stripe-Signature': sig } });
let n = 0;
export const event = (s, o = {}) => JSON.stringify({ id: o.id || 'evt_' + ++n, type: o.type || 'checkout.session.completed', livemode: !!o.live, data: { object: { id: s.id, metadata: { order: s.p['metadata[order]'] }, payment_status: o.pay || 'paid', currency: o.currency || 'eur', amount_total: o.amount ?? s.amount, payment_intent: 'pi_mock' } } });
export function start() {
  return new Promise(res => { const srv = http.createServer(async (q, r) => {
    let b = ''; for await (const c of q) b += c;
    const json = (o, s = 200) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.url === '/v1/checkout/sessions') {
      if (ctl.stripeFail) return json({ error: { type: 'api_error' } }, 500);
      const p = Object.fromEntries(new URLSearchParams(b)), id = 'cs_test_' + ++n;
      let amount = 0; for (let i = 0; p[`line_items[${i}][quantity]`]; i++) amount += +p[`line_items[${i}][price_data][unit_amount]`];
      const s = { id, p, amount, auth: q.headers.authorization, idem: q.headers['idempotency-key'] };
      sessions.set(id, s); return json({ id, url: `http://localhost:8790/pay/${id}` });
    }
    if (q.url === '/emails') { const status = ctl.mail.shift() || 200; mails.push({ status, key: q.headers['idempotency-key'], body: JSON.parse(b) }); return json({ id: 'm' }, status); }
    const m = /^\/(pay|done)\/(\w+)/.exec(q.url), s = m && sessions.get(m[2]);
    if (s && m[1] === 'pay') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(`<h1>Mock Stripe ${s.amount}</h1><a id="ok" href="/done/${s.id}">pay</a> <a id="no" href="${s.p.cancel_url}">back</a>`); }
    if (s) { const raw = event(s); await post(raw, sign(raw)); r.writeHead(302, { Location: s.p.success_url }); return r.end(); }
    json({}, 404);
  }).listen(8790, 'localhost', () => res(srv)); });
}
