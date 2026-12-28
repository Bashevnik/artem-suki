// Уведомления в Telegram. Бот только отправляет, команд не слушает.
// Без TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID всё молча выключено: заказы и письма работают как раньше.
import { PRICING } from './site.js';
import { esc } from './mail.js';
import orderArt from './art/order.jpg';
import messageArt from './art/message.jpg';
import subscribeArt from './art/subscribe.jpg';
import mailArt from './art/mail.jpg';

const ART = { order: orderArt, message: messageArt, subscribe: subscribeArt, mail: mailArt };
const chats = env => String(env.TELEGRAM_CHAT_ID || '').split(',').map(s => s.trim()).filter(Boolean); // несколько получателей — через запятую
export const tgReady = env => !!env.TELEGRAM_BOT_TOKEN && chats(env).length > 0;

const cut = (s, n) => { s = String(s ?? '').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const E = (s, n) => esc(cut(s, n));
const quote = s => s ? `<blockquote>${s}</blockquote>` : '';
const block = (...x) => x.filter(Boolean).join('\n');
const card = (...x) => x.filter(Boolean).join('\n\n');
const gmail = (to, subject) => `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}`;
// wa.me понимает только номер с кодом страны
const whatsapp = v => /^\s*(\+|00)/.test(v || '') ? 'https://wa.me/' + v.replace(/\D/g, '').replace(/^00/, '') : null;
const web = u => /^https:\/\//.test(u || '') ? u : null; // в кнопки Telegram не принимает localhost и не-https
const btn = (text, url) => url ? { text, url } : null;
const rows = (...list) => list.map(r => r.filter(Boolean)).filter(r => r.length);

export function orderCard(env, o) {
  const c = o.customer;
  // подпись к картинке в Telegram — до 1024 знаков: от трёх сумок каждая пишется одной строкой
  const short = o.items.length > 2;
  const engraving = e => e && (e.type === 'text' ? `Гравировка «${cut(e.text, 40)}», шрифт № ${e.font}, ${e.size.toUpperCase()}` : 'Гравировка: логотип клиента')
    + (e.place.spot ? `, точка № ${e.place.spot}` : ', место отмечено на картинке');
  const bags = o.items.slice(0, 6).map((it, i) => {
    const d = PRICING.describe(it.config), e = it.config.engraving;
    const name = `<b>${o.items.length > 1 ? i + 1 + '. ' : ''}${esc(d.name)}</b> — ${it.price.total} €`;
    const colours = d.main + (d.second ? ' + ' + d.second : '');
    if (short) return `${name}, ${esc(colours)}${e ? ', с гравировкой' : ''}`;
    return block(name, esc([d.size, d.leather, colours, d.extra].filter(Boolean).join(' · ')), e && `<i>${esc(engraving(e))}</i>`);
  });
  if (o.items.length > 6) bags.push(`…и ещё ${o.items.length - 6}: всё в письме`);
  const link = name => web(`${env.PUBLIC_URL}/files/${o.id}/${name}?k=${o.fileToken}`);
  const logo = o.items.find(x => x.logo)?.logo;
  return {
    art: 'order',
    text: card(
      `${o.test ? '🧪 <b>ТЕСТ.</b> ' : '🧾 '}<b>У вас новый заказ</b>\n<code>${o.id}</code> · <b>${o.total} €</b> · оплачен`,
      ...(short ? [block(...bags)] : bags),
      quote(block(`<b>${E(c.name, 60)}</b>`, E([c.city, c.countryName].filter(Boolean).join(', '), 60), E(c.email, 80), E(c.phone, 30))),
      c.note && `💬 ${E(c.note, 120)}`,
    ),
    buttons: rows(
      [btn('Платёж в Stripe', o.paymentIntent ? `https://dashboard.stripe.com/${o.test ? 'test/' : ''}payments/${o.paymentIntent}` : null), btn('Письмо в Gmail', `https://mail.google.com/mail/u/0/#search/${o.id}`)],
      [btn('Логотип клиента', logo && link(logo))],
    ),
  };
}

export function formCard(env, o, mailOk) {
  const page = web(`${env.SITE_URL}/${o.page}`);
  const failed = !mailOk && '⚠️ Письмо на ящик не ушло: это уведомление — единственная копия.';
  if (o.kind === 'subscribe') return {
    art: 'subscribe',
    text: card('📮 <b>У вас новый подписчик</b>', quote(block(o.name && `<b>${E(o.name, 80)}</b>`, E(o.email, 120), o.phone && E(o.phone, 40))),
      'Сайт обещает за подписку код на бесплатную гравировку: отправьте его письмом.', failed),
    buttons: rows([btn('Отправить код', gmail(o.email, 'A.B. & Sons Leather')), btn('WhatsApp', whatsapp(o.phone))]),
  };
  return {
    art: 'message',
    text: card(
      `💬 <b>У вас новое сообщение с сайта</b>\nТема: ${esc(o.topic)}`,
      quote(E(o.message, 500)),
      block(`<b>${E(o.name, 80)}</b>`, E(o.contact, 120)),
      `<i>Страница /${E(o.page, 80)} · язык ${E((o.lang || 'en').toUpperCase(), 5)}</i>`,
      failed,
    ),
    buttons: rows([btn('Ответить', o.email ? gmail(o.email, 'A.B. & Sons Leather') : null), btn('WhatsApp', o.email ? null : whatsapp(o.contact)), btn('Открыть страницу', page)]),
  };
}

export function mailCard(m, gmailHost) {
  return {
    art: 'mail',
    text: card(
      '✉️ <b>У вас новое сообщение на почту</b>',
      block(`<b>${E(m.subject || '(без темы)', 120)}</b>`, `от ${E(m.from, 120)}`),
      quote(E(m.text, 450)),
    ),
    buttons: rows([btn('Открыть письмо', gmailHost && m.id ? `https://mail.google.com/mail/u/0/#search/rfc822msgid%3A${encodeURIComponent(m.id)}` : null)]),
  };
}

export const noteCard = text => ({ text });

async function call(env, method, body) {
  const r = await fetch(`${env.TELEGRAM_API || 'https://api.telegram.org'}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', body, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) console.error('telegram', method, r.status, String(j.description || '').slice(0, 200)); // адрес не пишем в журнал: в нём токен
  return r.status;
}

async function sendOne(env, chat, c) {
  const markup = c.buttons?.length ? JSON.stringify({ inline_keyboard: c.buttons }) : null;
  // сначала кадр сумки, если он есть, потом баннер; если Telegram не принял картинку, уходит просто текст
  for (const photo of [c.photo, c.art && { data: ART[c.art], type: 'image/jpeg' }].filter(Boolean)) {
    const fd = new FormData();
    fd.append('chat_id', chat); fd.append('caption', c.text); fd.append('parse_mode', 'HTML');
    fd.append('photo', new Blob([photo.data], { type: photo.type }), photo.type === 'image/png' ? 'photo.png' : 'photo.jpg');
    if (markup) fd.append('reply_markup', markup);
    const status = await call(env, 'sendPhoto', fd);
    if (status !== 400) return status === 200;
  }
  const fd = new FormData();
  fd.append('chat_id', chat); fd.append('text', c.text); fd.append('parse_mode', 'HTML'); fd.append('link_preview_options', '{"is_disabled":true}');
  if (markup) fd.append('reply_markup', markup);
  return await call(env, 'sendMessage', fd) === 200;
}

// Шлёт всем получателям, кроме уже получивших. Никогда не бросает: уведомление не должно ломать заказ или форму.
export async function tgSend(env, c, done = []) {
  const got = [...done];
  if (!tgReady(env)) return { ok: false, done: got };
  for (const chat of chats(env)) {
    if (got.includes(chat)) continue;
    try { if (await sendOne(env, chat, c)) got.push(chat); } catch (e) { console.error('telegram', e.name); }
  }
  return { ok: chats(env).every(x => got.includes(x)), done: got };
}
