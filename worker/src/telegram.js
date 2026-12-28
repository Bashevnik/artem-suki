// Отправка в Telegram: запросы к Bot API и рассылка карточек. Тексты карточек — в cards.js, команды — в bot.js.
// Без TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID всё молча выключено: заказы и письма работают как раньше.
import orderArt from './art/order.jpg';
import messageArt from './art/message.jpg';
import subscribeArt from './art/subscribe.jpg';
import mailArt from './art/mail.jpg';
import welcomeArt from './art/welcome.jpg';
import { plain } from './cards.js';

const ART = { order: orderArt, message: messageArt, subscribe: subscribeArt, mail: mailArt, welcome: welcomeArt };
const CAPTION = 1024; // предел подписи к картинке, в видимых знаках
export const owners = env => String(env.TELEGRAM_CHAT_ID || '').split(',').map(s => s.trim()).filter(Boolean);
export const tgReady = env => !!env.TELEGRAM_BOT_TOKEN && owners(env).length > 0;
export const hubOf = env => env.HUB.get(env.HUB.idFromName('hub'));

// Возвращает { status, ok, result }. Никогда не бросает.
export async function api(env, method, params) {
  const form = params instanceof FormData;
  try {
    const r = await fetch(`${env.TELEGRAM_API || 'https://api.telegram.org'}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`,
      { method: 'POST', body: form ? params : JSON.stringify(params || {}), ...(form ? {} : { headers: { 'Content-Type': 'application/json' } }), signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok && !/message is not modified/.test(j.description || '')) console.error('telegram', method, r.status, String(j.description || '').slice(0, 200)); // адрес не пишем в журнал: в нём токен
    return { status: r.status, ok: r.ok, result: j.result, description: j.description };
  } catch (e) { console.error('telegram', method, e.name); return { status: 0, ok: false }; }
}

export const markup = buttons => buttons?.length ? { inline_keyboard: buttons } : undefined;

export function sendText(env, chat, text, buttons, extra = {}) {
  return api(env, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: markup(buttons), ...extra });
}

// Картинка или файл из памяти
export function sendFile(env, chat, kind, data, type, name, caption, buttons) {
  const fd = new FormData();
  fd.append('chat_id', chat);
  if (caption) { fd.append('caption', caption); fd.append('parse_mode', 'HTML'); }
  fd.append(kind, new Blob([data], { type }), name);
  if (buttons?.length) fd.append('reply_markup', JSON.stringify(markup(buttons)));
  return api(env, kind === 'photo' ? 'sendPhoto' : 'sendDocument', fd);
}

// Карточка: { art?, photo?, text | [части], buttons }. Влезает в подпись — одно сообщение с картинкой,
// нет — картинка отдельно и следом весь текст; кнопки всегда под последним сообщением.
export async function sendCard(env, chat, c) {
  const texts = [].concat(c.text);
  // сначала кадр сумки, если он есть, потом баннер; если Telegram не принял картинку, уходит просто текст
  const pictures = [c.photo, c.art && { data: ART[c.art], type: 'image/jpeg' }].filter(Boolean);
  const fits = texts.length === 1 && plain(texts[0]).length <= CAPTION;
  for (const p of pictures) {
    const r = await sendFile(env, chat, 'photo', p.data, p.type, p.type === 'image/png' ? 'photo.png' : 'photo.jpg', fits ? texts[0] : null, fits ? c.buttons : null);
    if (r.status === 400) continue;
    if (!r.ok) return false;
    if (fits) return true;
    break;
  }
  for (const [i, t] of texts.entries()) if (!(await sendText(env, chat, t, i === texts.length - 1 ? c.buttons : null)).ok) return false;
  return true;
}

// Уведомление всем, кому положено, кроме уже получивших. Никогда не бросает: оно не должно ломать заказ или форму.
export async function tgSend(env, category, c, done = [], after) {
  const got = [...done];
  if (!tgReady(env)) return { ok: false, done: got };
  let list = owners(env);
  try { list = await hubOf(env).recipients(category, list); } catch (e) { console.error('telegram: список получателей', e.message); }
  for (const chat of list) {
    if (got.includes(chat)) continue;
    try {
      if (!await sendCard(env, chat, c)) continue;
      got.push(chat);
      if (after) await after(chat); // вложения: картинки сумок и логотипы
    } catch (e) { console.error('telegram', e.message); }
  }
  return { ok: list.every(x => got.includes(x)), done: got };
}
