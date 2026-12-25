// Письмо продавцу об оплаченном заказе (Resend).
import { PRICING } from './site.js';
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function buildMail(env, o, withFiles) {
  const link = name => `${env.PUBLIC_URL}/files/${o.id}/${name}?k=${o.fileToken}`;
  const row = (a, b) => b ? `<tr><td style="padding:4px 16px 4px 0;color:#666;vertical-align:top">${a}</td><td style="padding:4px 0"><b>${esc(b)}</b></td></tr>` : '';
  const c = o.customer;
  const bags = o.items.map((it, i) => {
    const d = PRICING.describe(it.config), e = it.config.engraving, at = e?.place;
    return `<h2 style="font-size:18px;margin:28px 0 6px">${i + 1}. ${esc(d.name)} — ${it.price.total} €</h2>
${it.preview ? `<p><a href="${link(it.preview)}"><img src="${link(it.preview)}" width="480" alt="Вид сумки" style="max-width:100%;border:0"></a></p>` : ''}
<table style="border-collapse:collapse;font-size:15px">
${row('Размер', `${d.size}, ${d.dims}`)}${row('Кожа', d.leather)}${row('Основной цвет', d.main)}${row('Второй цвет', d.second || 'нет')}${row('Дополнительно', d.extra)}
${!e ? row('Гравировка', 'нет') : row('Гравировка', e.type === 'text' ? 'текст' : 'логотип или рисунок') + row('Текст', e.type === 'text' ? e.text : e.logoText)
  + (e.type === 'text' ? row('Шрифт', '№ ' + e.font) + row('Размер гравировки', { s: 'S, маленький', m: 'M, средний', l: 'L, большой' }[e.size]) : '')
  + row('Место', at.spot ? `точка № ${at.spot}` : 'своё, отмечено на картинке')
  + row('Координаты на сумке', at.onBag ? `${Math.round(at.onBag.x * 100)}% слева, ${Math.round(at.onBag.y * 100)}% сверху` : '')}
</table>${it.logo ? `<p><a href="${link(it.logo)}">Скачать файл логотипа</a></p>` : ''}`;
  }).join('');
  const html = `<div style="font-family:Arial,sans-serif;color:#16140f;max-width:640px">
<h1 style="font-size:22px">${o.test ? 'ТЕСТ. ' : ''}Оплачен заказ ${o.id}: ${o.total} €</h1>
<table style="border-collapse:collapse;font-size:15px">${row('Покупатель', c.name)}${row('Email', c.email)}${row('Телефон', c.phone)}
${row('Адрес', `${c.street}, ${c.zip} ${c.city}, ${c.countryName}`)}${row('Комментарий', c.note)}${row('Оплачено', o.paidAt)}${row('Платёж в Stripe', o.paymentIntent)}</table>
${bags}</div>`;
  const text = [`${o.test ? 'ТЕСТ. ' : ''}Оплачен заказ ${o.id}: ${o.total} €`, `${c.name}, ${c.email}, ${c.phone}`, `${c.street}, ${c.zip} ${c.city}, ${c.countryName}`, c.note && 'Комментарий: ' + c.note,
    ...o.items.map((it, i) => { const d = PRICING.describe(it.config); return `${i + 1}. ${d.name}, ${it.price.total} €. ${d.size} (${d.dims}), ${d.leather}, цвет ${d.main}${d.second ? ' + ' + d.second : ''}${d.extra ? ', ' + d.extra : ''}. Гравировка: ${d.engraving || 'нет'}${it.preview ? `\nКартинка: ${link(it.preview)}` : ''}${it.logo ? `\nЛоготип: ${link(it.logo)}` : ''}`; })].filter(Boolean).join('\n\n');
  const attachments = withFiles ? o.items.flatMap(it => [it.preview, it.logo]).filter(Boolean).map(n => ({ path: link(n), filename: `${o.id}-${n}` })) : [];
  return { from: env.MAIL_FROM, to: [env.ORDER_EMAIL], reply_to: c.email, subject: `${o.test ? '[ТЕСТ] ' : ''}Оплачен заказ ${o.id}, ${o.total} €`, html, text, ...(attachments.length ? { attachments } : {}) };
}

export async function sendMail(env, body, key) {
  return fetch((env.RESEND_API || 'https://api.resend.com') + '/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
}
