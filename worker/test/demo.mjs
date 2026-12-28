// Живая проба бота без выкладки: настоящий Telegram, всё остальное имитируется, заказы выдуманные.
// Из worker/: node --env-file=.env.telegram test/demo.mjs. Остановить — Ctrl+C.
// Пока бот выложен в прод (стоит адрес для обновлений), проба не работает: Telegram не отдаёт обновления дважды.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start, startImap, sessions, inbox, event, post, sign } from './mock.mjs';
import { PRICING } from '../src/site.js';

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) { console.error('Нет TELEGRAM_BOT_TOKEN'); process.exit(1); }
const tgApi = (method, body) => fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(r => r.json());
if ((await tgApi('getWebhookInfo')).result?.url) { console.error('У бота стоит вебхук (он выложен): проба отменена'); process.exit(1); }

const API = 'http://localhost:8787', ORIGIN = 'http://localhost:8766', tmp = mkdtempSync(join(tmpdir(), 'abs-demo-'));
await start(); await startImap();
writeFileSync(join(tmp, 'vars'), 'STRIPE_SECRET_KEY=sk_test_mock\nSTRIPE_WEBHOOK_SECRET=whsec_mock\nRESEND_API_KEY=re_mock\nORDER_EMAIL=seller@example.com\nIMAP_USER=shop@example.com\nIMAP_PASSWORD=app pass\n');
const vars = { PAYMENTS_MODE: 'test', SITE_URL: 'https://ab-and-sons.com', ALLOWED_ORIGINS: ORIGIN, PUBLIC_URL: API, STRIPE_API: 'http://localhost:8790', RESEND_API: 'http://localhost:8790', IMAP_HOST: 'localhost', IMAP_PORT: '8793' };
const w = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--test-scheduled', '--port', '8787', '--ip', 'localhost', '--persist-to', join(tmp, 'state'), '--env-file', '.env.telegram', '--env-file', join(tmp, 'vars'), ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
for (const s of [w.stdout, w.stderr]) s.on('data', d => { const t = String(d); if (/ERROR|telegram|bot /i.test(t)) process.stdout.write(t.replaceAll(token, '***')); });
process.on('exit', () => w.kill());
for (let i = 0; ; i++) { try { await fetch(API); break; } catch { if (i > 300 || w.exitCode !== null) throw new Error('wrangler не поднялся'); await new Promise(r => setTimeout(r, 200)); } }

const wait = ms => new Promise(r => setTimeout(r, ms));
const picture = name => readFileSync(`../concept/img/${name}.webp`); // в настоящем заказе это кадр из конструктора
async function order(items, customer) {
  const ship = PRICING.shipFor(customer.country), clean = items.map(x => PRICING.clean(x));
  const fd = new FormData();
  fd.append('order', JSON.stringify({ items, customer, terms: true, total: clean.reduce((s, c) => s + PRICING.bag(c, ship).total, 0) }));
  items.forEach((x, i) => fd.append('preview-' + i, new Blob([picture(x.model + '-' + x.main)]), 'x'));
  items.forEach((x, i) => { if (x.engraving?.type === 'logo') fd.append('logo-' + i, new Blob([readFileSync('src/art/subscribe.jpg')]), 'x'); });
  const r = await (await fetch(API + '/checkout', { method: 'POST', body: fd, headers: { Origin: ORIGIN, 'CF-Connecting-IP': '10.0.0.' + sessions.size } })).json();
  if (!r.order) throw new Error('заказ не создан: ' + JSON.stringify(r));
  const raw = event([...sessions.values()].pop());
  await post(raw, sign(raw));
  await wait(3000);
}
const bag = o => ({ model: 'bison', size: 0, extra: false, leather: 'crazy-horse', main: 'green', second: null, engraving: null, ...o });
const form = b => fetch(API + '/contact', { method: 'POST', headers: { Origin: ORIGIN, 'CF-Connecting-IP': '10.3.0.1' }, body: JSON.stringify(b) }).then(() => wait(1500));
const cron = () => fetch(API + '/__scheduled').then(() => wait(2500));

await cron(); // настройка команд и «Почта подключена»
await order([bag({ engraving: { type: 'text', text: 'A.B. 2026', size: 'm', font: '3', place: { spot: 2, onBag: { x: .5, y: .42 } } } })],
  { name: 'Ion Popescu (пример)', email: 'ion@example.com', phone: '+373 600 00 000', street: 'str. Exemplu 12, ap. 4', city: 'Chișinău', zip: 'MD-2001', country: 'MD', note: 'Подарок, позвоните перед отправкой' });
await order([bag({ model: 'rome', main: 'wine', extra: true, engraving: { type: 'logo', logoText: 'Studio', place: { spot: null, onBag: { x: .3, y: .6 } } } }), bag()],
  { name: 'Anna Rossi (пример)', email: 'anna@example.com', phone: '+39 333 000 00 00', street: 'Via Esempio 3', city: 'Torino', zip: '10121', country: 'IT', note: '' });
await form({ kind: 'message', topic: 'size', name: 'Mark (пример)', contact: 'mark@example.com', message: 'Hello! Can you make the Bison bag a bit bigger, to fit a 17" laptop?', page: 'bag-bison', lang: 'en' });
await form({ kind: 'subscribe', email: 'subscriber@example.com' });
inbox.letters.push({ uid: 20, head: 'From: Maria <maria@example.com>\r\nSubject: =?UTF-8?B?' + Buffer.from('Вопрос о доставке (пример)').toString('base64') + '?=\r\nMessage-ID: <demo@example.com>\r\nContent-Type: text/plain; charset=utf-8', body: 'Здравствуйте! Сколько идёт посылка в Румынию?' });
await cron();
console.log('Бот на связи. Откройте чат и нажмите /start.');

const secret = createHash('sha256').update('abs-tg:' + token).digest('hex');
let offset = ((await tgApi('getUpdates', { offset: -1 })).result?.[0]?.update_id ?? -1) + 1;
for (;;) {
  try {
    const r = await tgApi('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] });
    if (!r.ok) { console.log('getUpdates', r.description); await wait(5000); continue; }
    for (const u of r.result) {
      offset = u.update_id + 1;
      await fetch(API + '/tg', { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': secret }, body: JSON.stringify(u) });
    }
  } catch (e) { console.log('сеть:', e.message); await wait(3000); }
}
