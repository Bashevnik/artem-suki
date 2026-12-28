// Тексты и кнопки карточек: заказ, сообщение с сайта, подписка, письмо.
import { PRICING } from './site.js';
import { esc } from './mail.js';

const TZ = 'Europe/Chisinau';
export const STATUS = { new: ['🆕', 'новый'], work: ['🔨', 'в работе'], shipped: ['📦', 'отправлен'], done: ['✅', 'доставлен'], cancelled: ['❌', 'отменён'] };

export const cut = (s, n) => { s = String(s ?? '').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
export const E = (s, n = 4000) => esc(cut(s, n));
export const plain = html => html.replace(/<[^>]*>/g, '').replace(/&(lt|gt|quot|amp);/g, ' ');
export const when = iso => iso ? new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '';
export const day = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(t));
const quote = s => s ? `<blockquote>${s}</blockquote>` : '';
const lines = (...x) => x.filter(Boolean).join('\n');
const card = (...x) => x.filter(Boolean).join('\n\n');
export const gmail = (to, subject) => `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}`;
// wa.me понимает только номер с кодом страны
export const whatsapp = v => /^\s*(\+|00)/.test(v || '') ? 'https://wa.me/' + v.replace(/\D/g, '').replace(/^00/, '') : null;
export const web = u => /^https:\/\//.test(u || '') ? u : null; // в кнопки Telegram не принимает localhost и не-https
export const url = (text, u) => u ? { text, url: u } : null;
export const cb = (text, data) => ({ text, callback_data: data });
export const rows = (...list) => list.map(r => r.filter(Boolean)).filter(r => r.length);

// Делит блоки на сообщения не длиннее предела Telegram
export function split(blocks, max = 3900) {
  const out = [''];
  for (const b of blocks.filter(Boolean)) {
    if (out.at(-1) && plain(out.at(-1) + b).length > max) out.push('');
    out[out.length - 1] += (out.at(-1) ? '\n\n' : '') + b;
  }
  return out;
}

export const bagName = it => PRICING.describe(it.config).name;

function bagBlock(it, i, many) {
  const d = PRICING.describe(it.config), e = it.config.engraving, p = it.price, at = e?.place?.onBag;
  const row = (k, v) => v ? `${k}: <b>${esc(v)}</b>` : '';
  const sum = [['сумка с доставкой', p.base], ['размер', p.size], ['доп.', p.extra], ['гравировка', p.engraving]].filter(x => x[1]).map(x => `${x[0]} ${x[1]} €`).join(' · ');
  return quote(lines(
    `👜 <b>${many ? i + 1 + '. ' : ''}${esc(d.name)}</b> — ${p.total} €`,
    row('Размер', [d.size, d.dims].filter(Boolean).join(', ')),
    row('Кожа', d.leather),
    row('Цвет', d.main),
    row('Второй цвет', d.second || 'нет'),
    row('Дополнительно', d.extra),
    !e && 'Гравировка: <b>нет</b>',
    e?.type === 'text' && `Гравировка: <b>«${esc(e.text)}»</b>, шрифт № ${esc(e.font)}, размер ${esc(e.size.toUpperCase())}`,
    e?.type === 'logo' && `Гравировка: <b>логотип клиента</b>${e.logoText ? ` и надпись «${esc(e.logoText)}»` : ''}`,
    e && row('Место', (e.place.spot ? `точка № ${e.place.spot}` : 'своё, отмечено на картинке') + (at ? ` (${Math.round(at.x * 100)}% слева, ${Math.round(at.y * 100)}% сверху)` : '')),
    `<i>${sum}</i>`,
  ));
}

// Все данные заказа. fresh — это новое уведомление, а не открытая из меню карточка.
export function orderCard(env, o, fresh) {
  const c = o.customer, status = o.status || 'new', [icon, label] = STATUS[status];
  const head = lines(
    `${o.test ? '🧪 <b>ТЕСТ.</b> ' : '🧾 '}<b>${fresh ? 'У вас новый заказ' : 'Заказ'}</b>`,
    `<code>${o.id}</code> · <b>${o.total} €</b> · оплачен ${when(o.paidAt)}`,
    `Статус: ${icon} <b>${label}</b>`,
    o.by && `<i>Изменил: ${E(o.by, 40)}, ${when(o.changed)}</i>`,
    o.track && `Трек-номер: <code>${E(o.track, 80)}</code>`,
    o.note && `📝 ${E(o.note, 300)}`,
  );
  const buyer = quote(lines(
    `👤 <b>${E(c.name, 100)}</b>`,
    E(c.street, 200),
    E([c.zip, c.city].filter(Boolean).join(' '), 120) + (c.countryName ? `, ${E(c.countryName, 60)}` : ''),
    c.phone && `📞 ${E(c.phone, 40)}`,
    `✉️ ${E(c.email, 200)}`,
    c.note && `💬 ${E(c.note, 500)}`,
  ));
  const pay = o.paymentIntent ? `Платёж Stripe: <code>${E(o.paymentIntent, 60)}</code>` : '';
  return {
    art: 'order',
    text: split([head, ...o.items.map((it, i) => bagBlock(it, i, o.items.length > 1)), buyer, pay]),
    buttons: orderButtons(env, o),
  };
}

export function orderButtons(env, o) {
  const s = o.status || 'new', set = (text, to) => cb(text, `os|${o.id}|${to}`);
  const steps = {
    new: [set('🔨 В работу', 'work'), set('📦 Отправлен', 'shipped')],
    work: [set('📦 Отправлен', 'shipped'), set('↩︎ Новый', 'new')],
    shipped: [set('✅ Доставлен', 'done'), set('↩︎ В работу', 'work')],
    done: [set('↩︎ Отправлен', 'shipped')],
    cancelled: [set('↩︎ Вернуть', 'new')],
  }[s];
  const c = o.customer;
  return rows(
    steps,
    [cb('🚚 Трек-номер', `ot|${o.id}`), cb('📝 Заметка', `on|${o.id}`)],
    [url('✉️ Написать', gmail(c.email, `A.B. & Sons, order ${o.id}`)), url('WhatsApp', whatsapp(c.phone))],
    [cb('🖼 Фото и файлы', `of|${o.id}`), url('Stripe', o.paymentIntent ? `https://dashboard.stripe.com/${o.test ? 'test/' : ''}payments/${o.paymentIntent}` : null)],
    [s === 'new' || s === 'work' ? cb('❌ Отменить', `oc|${o.id}`) : null, cb('📦 Все заказы', 'ol|all|0'), cb('☰ Меню', 'm')],
  );
}

const TOPIC_ICON = { гравировка: '✒️', 'свой размер': '📐', 'корпоративный заказ': '🏢' };

// Сообщение с формы, подписка или письмо: m = { n, at, kind, done, data }
export function messageCard(env, m, fresh) {
  const d = m.data, done = m.done && `✓ Обработано: ${E(m.done, 40)}`;
  const failed = d.failed && '⚠️ Письмо на ящик не ушло: это уведомление — единственная копия.';
  const foot = [m.done ? null : cb('✓ Обработано', `md|${m.n}`), cb('💬 Все сообщения', 'ml|0'), cb('☰ Меню', 'm')];
  if (m.kind === 'subscribe') return {
    art: 'subscribe',
    text: card(`📮 <b>${fresh ? 'У вас новый подписчик' : 'Подписчик'}</b> · ${when(m.at)}`,
      quote(lines(d.name && `<b>${E(d.name, 80)}</b>`, E(d.email, 120), d.phone && E(d.phone, 40))),
      'Сайт обещает за подписку код на бесплатную гравировку: отправьте его письмом.', failed, done),
    buttons: rows([url('✉️ Отправить код', gmail(d.email, 'A.B. & Sons Leather')), url('WhatsApp', whatsapp(d.phone))], foot),
  };
  if (m.kind === 'mail') return {
    art: 'mail',
    text: card(`✉️ <b>${fresh ? 'У вас новое сообщение на почту' : 'Письмо'}</b> · ${when(m.at)}`,
      lines(`<b>${E(d.subject || '(без темы)', 120)}</b>`, `от ${E(d.from, 120)}`), quote(E(d.text, fresh ? 500 : 3000)), done),
    buttons: rows([url('Открыть письмо', d.gmail && d.id ? `https://mail.google.com/mail/u/0/#search/rfc822msgid%3A${encodeURIComponent(d.id)}` : null)], foot),
  };
  return {
    art: 'message',
    text: card(
      `💬 <b>${fresh ? 'У вас новое сообщение с сайта' : 'Сообщение с сайта'}</b> · ${when(m.at)}`,
      `${TOPIC_ICON[d.topic] || '💭'} Тема: ${esc(d.topic)}`,
      quote(E(d.message, fresh ? 600 : 3000)),
      lines(`👤 <b>${E(d.name, 80)}</b>`, E(d.contact, 120)),
      `<i>Страница /${E(d.page, 80)} · язык ${E((d.lang || 'en').toUpperCase(), 5)}</i>`,
      failed, done,
    ),
    buttons: rows([url('✉️ Ответить', d.email ? gmail(d.email, 'A.B. & Sons Leather') : null), url('WhatsApp', d.email ? null : whatsapp(d.contact)), url('Открыть страницу', web(`${env.SITE_URL}/${d.page}`))], foot),
  };
}
