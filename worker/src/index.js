// Оплата A.B. & Sons: заказ с сайта → Stripe Checkout → webhook → письмо и Telegram продавцу.
import { PRICING, SITE } from './site.js';
import { createSession, verifySignature } from './stripe.js';
import { DAY_CAP, readForm, sendForm } from './contact.js';
import { messageCard } from './cards.js';
import { hubOf, tgReady, tgSend } from './telegram.js';
import { handleUpdate, hookSecret, setupBot } from './bot.js';
import { checkInbox } from './inbox.js';
export { Order } from './order.js';
export { Hub } from './hub.js';

const MB = 1048576, MAX_BODY = 20 * MB, MAX_FILE = 5 * MB;
const token = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
const orderNo = () => { const A = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; return 'AB-' + [...crypto.getRandomValues(new Uint8Array(10))].map(b => A[b & 31]).join(''); };
const ORDER_RE = /^AB-[2-9A-HJ-NP-Z]{10}$/;
const stub = (env, id) => env.ORDERS.get(env.ORDERS.idFromName(id));

class Refuse extends Error { constructor(status, code, extra) { super(code); Object.assign(this, { status, code, extra }); } }

// Тип файла определяем по содержимому, а не по имени
function sniff(buf) {
  const b = new Uint8Array(buf, 0, Math.min(buf.byteLength, 1024)), is = (...x) => x.every((v, i) => v === null || b[i] === v);
  if (is(0x89, 0x50, 0x4e, 0x47)) return ['png', 'image/png'];
  if (is(0xff, 0xd8, 0xff)) return ['jpg', 'image/jpeg'];
  if (is(0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50)) return ['webp', 'image/webp'];
  if (/^\uFEFF?\s*(<\?xml|<!--|<!doctype svg|<svg)/i.test(new TextDecoder().decode(b))) return ['svg', 'image/svg+xml'];
  return null;
}

function keyReady(env) {
  const live = env.PAYMENTS_MODE === 'live';
  return !!env.STRIPE_WEBHOOK_SECRET && !!env.RESEND_API_KEY && !!env.ORDER_EMAIL && (live ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/).test(env.STRIPE_SECRET_KEY || '');
}

function customerOf(c) {
  const S = PRICING.str, out = { name: S(c?.name, 100), email: S(c?.email, 200), phone: S(c?.phone, 40), street: S(c?.street, 200), city: S(c?.city, 100), zip: S(c?.zip, 20), country: S(c?.country, 2), note: S(c?.note, 500) };
  for (const k of ['name', 'street', 'city', 'zip']) if (!out[k]) throw new Refuse(400, 'invalid', { field: k });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) throw new Refuse(400, 'invalid', { field: 'email' });
  if (!PRICING.EUROPE.includes(out.country) && !PRICING.WORLD.includes(out.country)) throw new Refuse(400, 'invalid', { field: 'country' });
  out.countryName = new Intl.DisplayNames(['en'], { type: 'region' }).of(out.country);
  return out;
}

async function checkout(req, env) {
  if (!keyReady(env)) throw new Refuse(503, 'not_configured');
  const len = Number(req.headers.get('Content-Length'));
  if (!len) throw new Refuse(411, 'length_required');
  if (len > MAX_BODY) throw new Refuse(413, 'too_large');
  if (!/^multipart\/form-data/i.test(req.headers.get('Content-Type') || '')) throw new Refuse(415, 'bad_type');
  let fd, body;
  try {
    fd = await req.formData();
    const raw = fd.get('order');
    if (typeof raw !== 'string' || raw.length > 65536) throw 0;
    body = JSON.parse(raw);
  } catch { throw new Refuse(400, 'bad_request'); }
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > PRICING.MAX_ITEMS) throw new Refuse(400, 'invalid', { field: 'items' });
  if (body.terms !== true) throw new Refuse(400, 'invalid', { field: 'terms' });

  const customer = customerOf(body.customer), ship = PRICING.shipFor(customer.country), files = [];
  const take = async (key, name, required, onlyImage) => {
    const f = fd.get(key);
    if (!f || typeof f === 'string') { if (required) throw new Refuse(400, 'invalid', { field: 'logo' }); return null; }
    if (f.size > MAX_FILE) throw new Refuse(413, 'file_too_large');
    const data = await f.arrayBuffer(), t = sniff(data);
    if (!t || (onlyImage && t[0] === 'svg')) throw new Refuse(415, 'file_type');
    files.push({ name: `${name}.${t[0]}`, type: t[1], data });
    return `${name}.${t[0]}`;
  };
  const items = [];
  for (const [i, it] of body.items.entries()) {
    let config;
    try { config = PRICING.clean(it); } catch (e) { throw new Refuse(400, 'invalid', { field: e.message, item: i }); }
    items.push({
      config, price: PRICING.bag(config, ship),
      preview: await take('preview-' + i, 'bag-' + (i + 1), false, true),
      logo: config.engraving?.type === 'logo' ? await take('logo-' + i, 'logo-' + (i + 1), true, false) : null,
    });
  }
  const total = items.reduce((s, x) => s + x.price.total, 0);
  // Сумма из браузера нужна только для сверки: если покупатель видел другую, не списываем молча
  if (body.total !== total) throw new Refuse(409, 'price_changed', { total });

  const id = orderNo(), statusToken = token(16), fileToken = token(16);
  await stub(env, id).create({ id, statusToken, fileToken, created: new Date().toISOString(), total, customer, items }, files);
  const meta = { order: id };
  let session;
  try {
    session = await createSession(env, {
      mode: 'payment', client_reference_id: id, customer_email: customer.email, metadata: meta,
      success_url: `${env.SITE_URL}/thank-you?order=${id}&t=${statusToken}`, cancel_url: `${env.SITE_URL}/payment-cancelled`,
      adaptive_pricing: { enabled: false }, // списываем ровно в евро
      line_items: items.map(({ config, price }) => {
        const d = PRICING.describe(config);
        return { quantity: 1, price_data: { currency: 'eur', unit_amount: price.total * 100, product_data: {
          name: d.name, description: [d.leather, d.main + (d.second ? ' + ' + d.second.toLowerCase() : ''), d.size, d.extra, d.engraving && 'engraving: ' + d.engraving].filter(Boolean).join(', ').slice(0, 450),
          images: [`${env.SITE_URL}/img/${PRICING.model(config.model).colors[0]}.webp`] } } };
      }),
      payment_intent_data: { metadata: meta, description: `A.B. & Sons order ${id}`, shipping: { name: customer.name, phone: customer.phone, address: { line1: customer.street, city: customer.city, postal_code: customer.zip, country: customer.country } } },
    }, id);
  } catch (e) { console.error(id, e.message); throw new Refuse(502, 'payment_unavailable'); }
  return { url: session.url, order: id };
}

async function webhook(req, env) {
  if (Number(req.headers.get('Content-Length')) > MB) return new Response('too large', { status: 413 });
  const raw = await req.text();
  if (!await verifySignature(raw, req.headers.get('Stripe-Signature'), env.STRIPE_WEBHOOK_SECRET)) return new Response('bad signature', { status: 400 });
  const ev = JSON.parse(raw), s = ev.data?.object || {}, id = s.metadata?.order;
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed'].includes(ev.type) || !ORDER_RE.test(id || '')) return new Response('ignored');
  if (!!ev.livemode !== (env.PAYMENTS_MODE === 'live')) return new Response('wrong mode', { status: 400 });
  const r = await stub(env, id).stripeEvent({ id: ev.id, type: ev.type, session: { paid: s.payment_status === 'paid', currency: s.currency, amount: s.amount_total, paymentIntent: s.payment_intent, live: ev.livemode } });
  console.log('webhook', id, ev.type, r);
  return new Response(r);
}

async function contact(req, env, ctx) {
  if (!env.RESEND_API_KEY || !env.ORDER_EMAIL) throw new Refuse(503, 'not_configured');
  const raw = await req.text();
  if (raw.length > 16384) throw new Refuse(413, 'too_large');
  let b; try { b = JSON.parse(raw); } catch { throw new Refuse(400, 'bad_request'); }
  if (b?.trap) return { ok: true }; // скрытое поле заполняют только роботы: отвечаем «ок» и ничего не шлём
  const o = readForm(b);
  if (o.bad) throw new Refuse(400, 'invalid', { field: o.bad });
  if (!await stub(env, 'forms-' + new Date().toISOString().slice(0, 10)).bump(DAY_CAP)) { console.error('forms: дневной предел'); throw new Refuse(503, 'busy'); }
  const r = await sendForm(env, o).catch(e => ({ ok: false, status: e.message }));
  // посетитель не ждёт Telegram; если письмо не ушло, уведомление всё равно отправим
  if (tgReady(env)) ctx.waitUntil(notifyForm(env, o, !r.ok).catch(e => console.error('telegram form', e.message)));
  if (!r.ok) { console.error('form mail', r.status); throw new Refuse(502, 'mail'); }
  return { ok: true };
}

// Сообщение сохраняется в боте и рассылается тем, у кого есть доступ
async function notifyForm(env, o, failed) {
  const hub = hubOf(env), kind = o.kind === 'subscribe' ? 'subscribe' : 'message';
  const n = await hub.addMessage(kind, { ...o, failed }, crypto.randomUUID());
  await tgSend(env, kind === 'subscribe' ? 'subs' : 'messages', messageCard(env, await hub.message(n), true));
}

// Обновления от Telegram. Ошибку не возвращаем: иначе Telegram будет слать то же самое снова и снова.
async function telegramHook(req, env) {
  if (!tgReady(env)) return new Response('off', { status: 404 });
  const enc = new TextEncoder(), got = enc.encode(req.headers.get('X-Telegram-Bot-Api-Secret-Token') || ''), want = enc.encode(await hookSecret(env));
  if (got.length !== want.length || !crypto.subtle.timingSafeEqual(got, want)) return new Response('forbidden', { status: 403 });
  if (Number(req.headers.get('Content-Length')) > MB) return new Response('too large', { status: 413 });
  try { await handleUpdate(env, await req.json()); } catch (e) { console.error('bot', e.stack || e); }
  return new Response('ok');
}

export default {
  async scheduled(event, env) {
    if (!tgReady(env)) return;
    console.log('бот:', await setupBot(env).catch(e => e.message));
    console.log('почта:', await checkInbox(env, hubOf(env)));
    await hubOf(env).purge();
  },
  async fetch(req, env, ctx) {
    const url = new URL(req.url), p = url.pathname;
    if (p === '/webhook' && req.method === 'POST') return webhook(req, env);
    if (p === '/tg' && req.method === 'POST') return telegramHook(req, env);
    if (p.startsWith('/files/') && req.method === 'GET') {
      const [, , id, name] = p.split('/');
      const f = ORDER_RE.test(id) && /^[\w-]+\.\w+$/.test(name || '') ? await stub(env, id).file(name, url.searchParams.get('k')) : null;
      if (!f) return new Response('Not found', { status: 404 });
      // SVG может содержать скрипт: отдаём только на скачивание и без прав
      return new Response(f.data, { headers: { 'Content-Type': f.type, 'Content-Disposition': `${f.type === 'image/svg+xml' ? 'attachment' : 'inline'}; filename="${id}-${name}"`, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'private, max-age=3600', 'Referrer-Policy': 'no-referrer' } });
    }
    const origin = req.headers.get('Origin'), allowed = env.ALLOWED_ORIGINS.split(',').includes(origin);
    const head = { 'Vary': 'Origin', 'Cache-Control': 'no-store', ...(allowed ? { 'Access-Control-Allow-Origin': origin } : {}) };
    const json = (o, status = 200) => Response.json(o, { status, headers: head });
    if (!['/checkout', '/status', '/contact'].includes(p)) return json({ error: 'not_found' }, 404);
    if (!allowed) return json({ error: 'origin' }, 403);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...head, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    const ip = req.headers.get('CF-Connecting-IP') || 'local';
    try {
      if (p === '/status' && req.method === 'GET') {
        if (!(await env.STATUS_LIMIT.limit({ key: ip })).success) throw new Refuse(429, 'too_many');
        const id = url.searchParams.get('order') || '', s = ORDER_RE.test(id) ? await stub(env, id).status(url.searchParams.get('t')) : null;
        return s ? json(s) : json({ error: 'not_found' }, 404);
      }
      if (p === '/checkout' && req.method === 'POST') {
        if (!(await env.CHECKOUT_LIMIT.limit({ key: ip })).success) throw new Refuse(429, 'too_many');
        return json(await checkout(req, env));
      }
      if (p === '/contact' && req.method === 'POST') {
        if (!(await env.FORM_LIMIT.limit({ key: ip })).success) throw new Refuse(429, 'too_many');
        return json(await contact(req, env, ctx));
      }
      return json({ error: 'method' }, 405);
    } catch (e) {
      if (e instanceof Refuse) return json({ error: e.code, ...e.extra }, e.status);
      console.error(e.stack || e);
      return json({ error: 'server' }, 500);
    }
  },
};
