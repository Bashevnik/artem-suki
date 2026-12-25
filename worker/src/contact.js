// Формы сайта: «Contact us» и подписка → письмо на тот же ящик, что и заказы.
import { PRICING } from './site.js';
import { esc, sendMail } from './mail.js';
export const DAY_CAP = 60; // бесплатный Resend — 100 писем в день на всё: остальное держим для оплаченных заказов
const TOPIC = { engraving: 'гравировка', size: 'свой размер', corporate: 'корпоративный заказ', other: 'другое' };
const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

// Возвращает готовые поля либо { bad: имя поля }
export function readForm(b) {
  const S = PRICING.str, o = { kind: b?.kind, name: S(b?.name, 100), email: S(b?.email, 200), phone: S(b?.phone, 40), contact: S(b?.contact, 200), page: S(b?.page, 100), lang: S(b?.lang, 5) };
  if (o.kind === 'subscribe') { if (!EMAIL.test(o.email)) return { bad: 'email' }; return o; }
  if (o.kind !== 'message') return { bad: 'kind' };
  o.topic = TOPIC[b.topic] || TOPIC.other;
  o.message = typeof b.message === 'string' ? b.message.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 3000) : '';
  for (const k of ['name', 'contact', 'message']) if (!o[k]) return { bad: k };
  if (EMAIL.test(o.contact)) o.email = o.contact; else if ((o.contact.match(/\d/g) || []).length < 6) return { bad: 'contact' };
  return o;
}

export function sendForm(env, o) {
  const sub = o.kind === 'subscribe';
  const rows = [['Имя', o.name], ['Email или телефон', sub ? '' : o.contact], ['Email', sub ? o.email : ''], ['Телефон', o.phone], ['Тема', o.topic], ['Сообщение', o.message], ['Страница', `${env.SITE_URL}/${o.page}`], ['Язык сайта', o.lang], ['Время', new Date().toISOString()]].filter(r => r[1]);
  const title = sub ? 'Новая подписка на рассылку' : `Сообщение с сайта: ${o.topic}`;
  const hint = sub ? 'Сайт обещает за подписку код на бесплатную гравировку. Код нужно отправить человеку ответом на это письмо.' : o.email ? 'Чтобы ответить клиенту, просто ответьте на это письмо.' : 'Клиент оставил телефон, ответьте звонком или в мессенджере.';
  const html = `<div style="font-family:Arial,sans-serif;color:#16140f;max-width:640px"><h1 style="font-size:22px">${esc(title)}</h1><table style="border-collapse:collapse;font-size:15px">${rows.map(([a, b]) => `<tr><td style="padding:4px 16px 4px 0;color:#666;vertical-align:top">${a}</td><td style="padding:4px 0;white-space:pre-wrap"><b>${esc(b)}</b></td></tr>`).join('')}</table><p>${hint}</p></div>`;
  return sendMail(env, { from: env.MAIL_FROM, to: [env.ORDER_EMAIL], ...(o.email ? { reply_to: o.email } : {}), subject: sub ? `Подписка: ${o.email}` : `Сообщение с сайта (${o.topic}): ${o.name}`, html, text: [title, ...rows.map(r => r.join(': ')), hint].join('\n\n') }, 'form-' + crypto.randomUUID());
}
