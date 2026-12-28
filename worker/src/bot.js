// Бот отвечает людям: меню, заказы, сообщения, статистика, доступ. Telegram присылает сюда обновления (POST /tg).
import { CATEGORIES, STATUSES } from './hub.js';
import { api, hubOf, markup, owners, sendCard, sendFile, sendText, tgReady } from './telegram.js';
import { E, STATUS, bagName, cb, cut, day, messageCard, orderCard, plain, rows, url, web, when } from './cards.js';

const PAGE = 6, SETUP = 1; // поменяли команды или описание — увеличить SETUP, бот перенастроит себя сам
const KEYBOARD = { keyboard: [['📦 Заказы', '💬 Сообщения'], ['📊 Статистика', '☰ Меню']], resize_keyboard: true, is_persistent: true };
const CAT = { orders: '🧾 Заказы', messages: '💬 Сообщения с сайта', subs: '📮 Подписчики', mail: '✉️ Письма на почту' };
const COMMANDS = [['menu', 'Главное меню'], ['orders', 'Заказы'], ['messages', 'Сообщения'], ['stats', 'Статистика'], ['find', 'Найти заказ: /find Иван'], ['settings', 'Уведомления'], ['help', 'Помощь']];
const back = [cb('☰ Меню', 'm')];
const cancel = rows([cb('Отмена', 'x')]);

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
// Подтверждает, что запрос прислал Telegram. Выводится из токена, отдельный секрет не нужен.
export const hookSecret = async env => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('abs-tg:' + env.TELEGRAM_BOT_TOKEN)));

// Команды, кнопка «Меню» и адрес для обновлений. Вызывается по расписанию, делает работу один раз.
export async function setupBot(env) {
  if (!tgReady(env)) return 'off';
  const hub = hubOf(env), hook = web(env.PUBLIC_URL) ? env.PUBLIC_URL + '/tg' : null;
  const stamp = [SETUP, hook, (await hookSecret(env)).slice(0, 12), owners(env).join()].join(' ');
  if (await hub.get('setup') === stamp) return 'ok';
  const commands = COMMANDS.map(([command, description]) => ({ command, description }));
  const calls = [
    api(env, 'setMyCommands', { commands }),
    api(env, 'setChatMenuButton', { menu_button: { type: 'commands' } }),
    ...owners(env).map(id => api(env, 'setMyCommands', { commands: [...commands, { command: 'access', description: 'Кто имеет доступ' }], scope: { type: 'chat', chat_id: id } })),
    api(env, 'setMyShortDescription', { short_description: 'Заказы и сообщения с ab-and-sons.com.' }),
    api(env, 'setMyDescription', { description: 'Служебный бот A.B. & Sons:\n\n🧾 оплаченные заказы со всеми деталями\n💬 сообщения из формы на сайте\n✉️ письма на почту\n📮 новые подписчики\n\nДоступ выдаёт владелец.' }),
    ...(hook ? [api(env, 'setWebhook', { url: hook, secret_token: await hookSecret(env), allowed_updates: ['message', 'callback_query'] })] : []),
  ];
  const me = await api(env, 'getMe');
  if (me.ok) await hub.set('bot', me.result.username);
  // команды владельца и описание могут не примениться (например, он ещё не нажал Start) — из-за этого не переделываем
  const done = await Promise.all(calls);
  if (!me.ok || !done[0].ok || !done[1].ok || (hook && !done.at(-1).ok)) return 'error';
  await hub.set('setup', stamp);
  return 'done';
}

// Уведомление («У вас новый…» или карточка с картинкой) остаётся в чате: меню и списки поверх него не пишем
const fresh = m => /У вас нов/.test(m?.text || m?.caption || '');

// Показать экран: по нажатию кнопки переписываем то же сообщение, по команде шлём новое.
// same — это та же карточка с новым состоянием, её переписываем всегда.
async function show(x, text, buttons, same) {
  const m = x.message;
  if (m && (same || !(m.photo || fresh(m)))) {
    const picture = !!m.photo;
    if (!picture || plain(text).length <= 1024) {
      const r = await api(x.env, picture ? 'editMessageCaption' : 'editMessageText', { chat_id: x.chat, message_id: m.message_id, [picture ? 'caption' : 'text']: text, parse_mode: 'HTML', link_preview_options: picture ? undefined : { is_disabled: true }, reply_markup: markup(buttons) });
      if (r.ok || /not modified/.test(r.description || '')) return;
    }
  }
  await sendText(x.env, x.chat, text, buttons);
}

// Карточка заказа или сообщения: длинная уходит несколькими сообщениями
async function showCard(x, c, same) {
  const texts = [].concat(c.text);
  if (texts.length === 1) return show(x, texts[0], c.buttons, same);
  // длинную карточку при смене статуса не шлём заново: меняем только кнопки и пишем, что сделано
  if (same && x.message) {
    await api(x.env, 'editMessageReplyMarkup', { chat_id: x.chat, message_id: x.message.message_id, reply_markup: markup(c.buttons) });
    return sendText(x.env, x.chat, texts[0].split('\n\n')[0]);
  }
  for (const [i, t] of texts.entries()) await sendText(x.env, x.chat, t, i === texts.length - 1 ? c.buttons : null);
}

async function menu(x) {
  const n = await x.hub.counts(), added = n.orders.new || 0, work = n.orders.work || 0;
  await show(x, [
    '<b>A.B. &amp; SONS · ЗАКАЗЫ</b>',
    '',
    `🆕 Новых заказов: <b>${added}</b>`,
    `🔨 В работе: <b>${work}</b>`,
    `💬 Необработанных сообщений: <b>${n.open}</b>`,
    x.owner && n.requests ? `\n🔑 Просят доступ: <b>${n.requests}</b>` : null,
  ].filter(s => s !== null).join('\n'), rows(
    [cb(`📦 Заказы${added ? ` · ${added}` : ''}`, 'ol|all|0'), cb(`💬 Сообщения${n.open ? ` · ${n.open}` : ''}`, 'ml|0')],
    [cb('📊 Статистика', 'st'), cb('🔔 Уведомления', 'se')],
    [x.owner ? cb('👥 Доступ', 'u') : null, cb('❓ Помощь', 'h')],
    [url('🌐 Открыть сайт', web(x.env.SITE_URL))],
  ));
}

const orderLine = o => `${STATUS[o.status][0]} ${o.total} € · ${cut(o.customer.name, 18)} · ${when(o.paidAt).slice(0, 5)}`;

async function orderList(x, filter, page) {
  const f = STATUSES.includes(filter) ? filter : 'all';
  const { rows: list, total } = await x.hub.orders(f, page * PAGE, PAGE);
  const tab = (key, label) => cb(f === key ? `• ${label}` : label, `ol|${key}|0`);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  await show(x, [`📦 <b>Заказы${f === 'all' ? '' : ' · ' + STATUS[f][1]}</b> — ${total}`, ...list.map(o => `\n${STATUS[o.status][0]} <code>${o.id}</code>\n<b>${o.total} €</b> · ${E(o.customer.name, 40)}, ${E(o.customer.city, 30)}\n<i>${E(o.items.map(bagName).join(', '), 90)}</i>`), total ? null : '\nЗдесь пока пусто.'].filter(Boolean).join('\n'), rows(
    ...list.map(o => [cb(orderLine(o), `o|${o.id}`)]),
    [page > 0 ? cb('‹', `ol|${f}|${page - 1}`) : null, pages > 1 ? cb(`${page + 1} / ${pages}`, 'noop') : null, page + 1 < pages ? cb('›', `ol|${f}|${page + 1}`) : null],
    [tab('all', 'Все'), tab('new', '🆕'), tab('work', '🔨'), tab('shipped', '📦'), tab('done', '✅'), tab('cancelled', '❌')],
    back,
  ));
}

async function openOrder(x, id) {
  const o = await x.hub.order(id);
  if (!o) return show(x, 'Этого заказа в боте нет.', rows(back));
  await showCard(x, orderCard(x.env, o));
}

// Картинки сумок и файлы логотипов — из хранилища самого заказа
export async function orderFiles(env, chat, o, file) {
  let sent = 0;
  for (const [i, it] of o.items.entries()) {
    const title = `${o.items.length > 1 ? i + 1 + '. ' : ''}${E(bagName(it))} · <code>${o.id}</code>`;
    for (const [name, label] of [[it.preview, 'Вид сумки'], [it.logo, 'Файл логотипа']]) {
      const f = name && await file(name);
      if (!f) continue;
      const picture = name === it.preview;
      let r = await sendFile(env, chat, picture ? 'photo' : 'document', f.data, f.type, `${o.id}-${name}`, `${label}: ${title}`);
      if (!r.ok && picture) r = await sendFile(env, chat, 'document', f.data, f.type, `${o.id}-${name}`, `${label}: ${title}`);
      if (r.ok) sent++;
    }
  }
  return sent;
}

async function messageList(x, page) {
  const { rows: list, total } = await x.hub.messages(page * PAGE, PAGE);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const icon = { message: '💬', subscribe: '📮', mail: '✉️' };
  const who = m => m.kind === 'mail' ? m.data.from : m.data.name || m.data.email;
  await show(x, total ? `💬 <b>Сообщения</b> — ${total}\n\n<i>● — ещё не обработано</i>` : '💬 <b>Сообщения</b>\n\nПока пусто.', rows(
    ...list.map(m => [cb(`${m.done ? '✓' : '●'} ${icon[m.kind]} ${cut(who(m), 24)} · ${when(m.at).slice(0, 5)}`, `mo|${m.n}`)]),
    [page > 0 ? cb('‹', `ml|${page - 1}`) : null, pages > 1 ? cb(`${page + 1} / ${pages}`, 'noop') : null, page + 1 < pages ? cb('›', `ml|${page + 1}`) : null],
    back,
  ));
}

async function stats(x) {
  const all = await x.hub.allOrders();
  const paid = all.filter(o => o.status !== 'cancelled');
  const real = paid.filter(o => !o.test), use = real.length ? real : paid; // пока настоящих нет, считаем тестовые и пишем об этом
  const since = days => { const from = day(Date.now() - (days - 1) * 864e5); return use.filter(o => day(Date.parse(o.paidAt)) >= from); };
  const sum = list => list.reduce((s, o) => s + o.total, 0);
  const line = (label, list) => `${label}: <b>${list.length}</b> · <b>${sum(list)} €</b>`;
  const models = {};
  for (const o of since(30)) for (const it of o.items) models[bagName(it)] = (models[bagName(it)] || 0) + 1;
  const top = Object.entries(models).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const bar = n => '▰'.repeat(Math.round(n / top[0][1] * 8)).padEnd(8, '▱');
  const msgs = await x.hub.messageDates(new Date(Date.now() - 30 * 864e5).toISOString());
  const count = k => msgs.filter(m => m.kind === k).length;
  await show(x, [
    '📊 <b>Статистика</b>' + (!real.length && paid.length ? ' · <i>тестовые заказы</i>' : ''),
    '',
    line('Сегодня', since(1)), line('7 дней', since(7)), line('30 дней', since(30)), line('Всего', use),
    use.length ? `Средний чек: <b>${Math.round(sum(use) / use.length)} €</b>` : null,
    top.length ? '\n<b>Что берут (30 дней)</b>\n' + top.map(([n, k]) => `<code>${bar(k)}</code> ${E(n, 30)} — ${k}`).join('\n') : null,
    `\n<b>Обращения за 30 дней</b>\nС сайта: ${count('message')} · письма: ${count('mail')} · подписки: ${count('subscribe')}`,
  ].filter(s => s !== null).join('\n'), rows([x.owner && all.length ? cb('⬇️ Все заказы в Excel', 'sx') : null], back));
}

// Excel с русскими настройками открывает такой CSV по двойному клику
async function exportCsv(x) {
  const all = await x.hub.allOrders();
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = '\t' + s; return /[";\n\t]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ['Номер', 'Оплачен', 'Статус', 'Сумма, €', 'Тест', 'Имя', 'Email', 'Телефон', 'Страна', 'Город', 'Индекс', 'Адрес', 'Сумки', 'Комментарий', 'Трек-номер', 'Заметка'];
  const body = all.map(o => [o.id, when(o.paidAt), STATUS[o.status][1], o.total, o.test ? 'да' : '', o.customer.name, o.customer.email, o.customer.phone, o.customer.countryName, o.customer.city, o.customer.zip, o.customer.street, o.items.map(bagName).join(', '), o.customer.note, o.track, o.note]);
  const csv = '\ufeff' + [head, ...body].map(r => r.map(cell).join(';')).join('\r\n');
  await sendFile(x.env, x.chat, 'document', new TextEncoder().encode(csv), 'text/csv', `orders-${day()}.csv`, `Все заказы: ${all.length}`);
}

async function settings(x) {
  const u = await x.hub.access(x.from, x.owner);
  const off = u.mute.split(',');
  await show(x, '🔔 <b>Уведомления</b>\n\nЧто присылать именно вам:', rows(...CATEGORIES.map(c => [cb(`${off.includes(c) ? '🔕' : '✅'} ${CAT[c]}`, `sm|${c}`)]), back));
}

const who = u => u.username ? '@' + u.username : u.name || 'без юзернейма';
async function people(x) {
  const list = await x.hub.users(), bot = await x.hub.get('bot');
  const tag = { owner: '👑', staff: '✅', invite: '⏳', request: '❓' };
  await show(x, [
    '👥 <b>Доступ</b>',
    '',
    ...list.map(u => `${tag[u.role]} ${E(who(u), 40)}${u.name && u.username ? ` — ${E(u.name, 40)}` : ''}${u.role === 'invite' ? ' · <i>ждём Start</i>' : u.role === 'request' ? ' · <i>просит доступ</i>' : ''}`),
    '',
    `👑 владелец · ✅ доступ есть · ⏳ приглашён${bot ? `\nСсылка на бота: https://t.me/${bot}` : ''}`,
  ].join('\n'), rows(
    [cb('➕ Дать доступ по @username', 'ua')],
    ...list.filter(u => u.role === 'request').map(u => [cb(`✅ ${cut(who(u), 24)}`, `ug|${u.uid}`), cb('✖️ Отклонить', `ur|${u.uid}`)]),
    ...list.filter(u => u.role === 'staff' || u.role === 'invite').map(u => [cb(`➖ Убрать ${cut(who(u), 24)}`, `ud|${u.uid}`)]),
    back,
  ));
}

async function help(x) {
  await show(x, [
    '❓ <b>Что умеет бот</b>',
    '',
    '<b>Присылает сам</b>: новые оплаченные заказы, сообщения из формы на сайте, письма на почту, подписчиков.',
    '',
    '<b>Заказ</b>: кнопками меняется статус, добавляется трек-номер и заметка. Их видят все, у кого есть доступ. Покупателю бот ничего не отправляет.',
    '',
    '<b>Найти заказ</b>: просто напишите номер, имя, email, телефон, город или трек-номер.',
    '',
    '«❌ Отменить» только помечает заказ. Деньги возвращаются вручную в Stripe.',
    x.owner ? '\n<b>Доступ</b>: /add @username — и пусть человек откроет бота и нажмёт Start.' : null,
  ].filter(s => s !== null).join('\n'), rows(back));
}

async function welcome(x) {
  const name = E(x.from.name.split(' ')[0] || 'Привет', 40);
  await sendCard(x.env, x.chat, { art: 'welcome', text: `<b>${name}, вы в деле.</b>\nСюда приходят заказы и сообщения с ab-and-sons.com.` });
  await sendText(x.env, x.chat, 'Кнопки снизу — быстрый доступ, синяя «Меню» — все команды.', null, { reply_markup: KEYBOARD });
  await menu(x);
}

async function find(x, text) {
  if (text.length < 2) return sendText(x.env, x.chat, 'Напишите хотя бы два знака: номер, имя, email или город.', rows(back));
  const list = await x.hub.find(text);
  if (!list.length) return sendText(x.env, x.chat, `По запросу «${E(text, 60)}» заказов не нашлось.`, rows(back));
  await sendText(x.env, x.chat, `🔎 Найдено: ${list.length}`, rows(...list.map(o => [cb(orderLine(o), `o|${o.id}`)]), back));
}

async function addUser(x, raw) {
  const name = String(raw).trim().replace(/^(https?:\/\/)?t\.me\//i, '').replace(/^@/, '');
  if (!/^[a-z][a-z0-9_]{3,31}$/i.test(name)) return sendText(x.env, x.chat, 'Это не похоже на юзернейм. Нужен вид @username (латиница, цифры, _).', cancel);
  await x.hub.setPending(x.chat, null);
  const r = await x.hub.invite(name), bot = await x.hub.get('bot');
  if (r.state === 'exists') await sendText(x.env, x.chat, `У @${E(name)} доступ уже есть или приглашение отправлено.`);
  else if (r.state === 'active') {
    await sendText(x.env, x.chat, `✅ @${E(name)} получил доступ.`);
    await granted(x.env, r.user.chat);
  } else await sendText(x.env, x.chat, `⏳ @${E(name)} в списке. Пусть откроет ${bot ? `https://t.me/${bot}` : 'этого бота'} и нажмёт <b>Start</b> — доступ включится сам.`);
  await people({ ...x, message: null });
}

const granted = (env, chat) => sendText(env, chat, '🔓 <b>Вам дали доступ.</b>\nСюда будут приходить заказы и сообщения с сайта.', rows([cb('☰ Открыть меню', 'm')]), {});

// Ответ на вопрос бота: юзернейм, трек-номер или заметка
async function pending(x, state, text) {
  const [kind, id] = state.split(':');
  if (kind === 'add') return addUser(x, text);
  await x.hub.setPending(x.chat, null);
  const value = text.trim() === '-' ? null : cut(text, kind === 'track' ? 80 : 300);
  const o = await x.hub.setOrder(id, { [kind === 'track' ? 'track' : 'note']: value }, x.from.name);
  if (!o) return sendText(x.env, x.chat, 'Этого заказа в боте нет.', rows(back));
  await showCard({ ...x, message: null }, orderCard(x.env, o));
}

async function onMessage(x, text, state) {
  const [cmd, ...rest] = text.split(/\s+/), arg = rest.join(' ');
  const command = { '📦 Заказы': '/orders', '💬 Сообщения': '/messages', '📊 Статистика': '/stats', '☰ Меню': '/menu' }[text] || (cmd.startsWith('/') ? cmd.split('@')[0] : null);
  if (!command) return state ? pending(x, state, text) : find(x, text);
  if (state) await x.hub.setPending(x.chat, null);
  if (command === '/start') return welcome(x);
  if (command === '/orders') return orderList(x, 'all', 0);
  if (command === '/messages') return messageList(x, 0);
  if (command === '/stats') return stats(x);
  if (command === '/settings') return settings(x);
  if (command === '/help') return help(x);
  if (command === '/find') return arg ? find(x, arg) : sendText(x.env, x.chat, 'Напишите номер, имя, email или город.', rows(back));
  if (x.owner && command === '/access') return people(x);
  if (x.owner && command === '/add') {
    if (arg) return addUser(x, arg);
    await x.hub.setPending(x.chat, 'add');
    return sendText(x.env, x.chat, 'Пришлите @username человека.', cancel);
  }
  return menu(x);
}

// Возвращает всплывающую подсказку для нажатой кнопки
async function onButton(x, data) {
  const [a, b, c] = data.split('|');
  if (a === 'm') return void await menu(x);
  if (a === 'h') return void await help(x);
  if (a === 'x') { await x.hub.setPending(x.chat, null); await show(x, 'Отменено.', rows(back)); return; }
  if (a === 'ol') return void await orderList(x, b, Math.max(0, Number(c) || 0));
  if (a === 'o') return void await openOrder(x, b);
  if (a === 'os' && STATUSES.includes(c)) {
    const o = await x.hub.setOrder(b, { status: c }, x.from.name);
    if (!o) return 'Заказа нет';
    await showCard(x, orderCard(x.env, o, fresh(x.message)), true);
    return `${STATUS[c][0]} ${STATUS[c][1]}`;
  }
  if (a === 'oc') return void await show(x, `❌ Отменить заказ <code>${E(b, 20)}</code>?\n\nЭто только отметка в боте. Деньги покупателю вернуть нужно вручную в Stripe.`, rows([cb('Да, отменить', `os|${b}|cancelled`), cb('Нет', `o|${b}`)]));
  if (a === 'ot' || a === 'on') {
    await x.hub.setPending(x.chat, `${a === 'ot' ? 'track' : 'note'}:${b}`);
    await sendText(x.env, x.chat, `${a === 'ot' ? '🚚 Пришлите трек-номер' : '📝 Напишите заметку'} для <code>${E(b, 20)}</code>.\nЧтобы стереть, пришлите «-».`, cancel);
    return;
  }
  if (a === 'of') {
    const o = await x.hub.order(b);
    if (!o) return 'Заказа нет';
    const stub = x.env.ORDERS.get(x.env.ORDERS.idFromName(o.id));
    return await orderFiles(x.env, x.chat, o, name => stub.file(name, o.fileToken)) ? 'Отправил' : 'У этого заказа файлов нет';
  }
  if (a === 'ml') return void await messageList(x, Math.max(0, Number(b) || 0));
  if (a === 'mo' || a === 'md') {
    const m = a === 'md' ? await x.hub.setDone(Number(b), x.from.name) : await x.hub.message(Number(b));
    if (!m) return 'Сообщения нет';
    await showCard(x, messageCard(x.env, m, a === 'md' && fresh(x.message)), a === 'md');
    return a === 'md' ? 'Отмечено' : undefined;
  }
  if (a === 'st') return void await stats(x);
  if (a === 'se') return void await settings(x);
  if (a === 'sm') { await x.hub.toggleMute(x.chat, b); await settings(x); return; }
  // дальше только владелец
  if (!x.owner) return a === 'noop' ? undefined : 'Это может только владелец';
  if (a === 'sx') { await exportCsv(x); return; }
  if (a === 'u') return void await people(x);
  if (a === 'ua') { await x.hub.setPending(x.chat, 'add'); await sendText(x.env, x.chat, 'Пришлите @username человека, которому дать доступ.', cancel); return; }
  if (a === 'ug' || a === 'ur') {
    const u = await x.hub.decide(Number(b), a === 'ug');
    if (u && a === 'ug') await granted(x.env, u.chat);
    await people(x);
    return u ? (a === 'ug' ? 'Доступ выдан' : 'Отклонено') : 'Уже решено';
  }
  if (a === 'ud') {
    const u = await x.hub.userById(Number(b));
    if (!u) return void await people(x);
    return void await show(x, `Убрать доступ у <b>${E(who(u), 40)}</b>?\n\nУже полученные сообщения останутся в чате этого человека.`, rows([cb('Да, убрать', `uy|${u.uid}`), cb('Нет', 'u')]));
  }
  if (a === 'uy') { const u = await x.hub.remove(Number(b)); await people(x); return u ? 'Доступ убран' : undefined; }
}

export async function handleUpdate(env, update) {
  const q = update.callback_query, m = q ? q.message : update.message, f = q ? q.from : m?.from;
  if (!f || !m || m.chat?.type !== 'private') return;
  const hub = hubOf(env), chat = String(m.chat.id);
  const from = { chat, username: f.username || '', name: [f.first_name, f.last_name].filter(Boolean).join(' ') || f.username || chat };
  const owner = owners(env).includes(chat);
  const u = await hub.access(from, owner);
  const x = { env, hub, chat, from, owner, message: q ? m : null };

  if (u.role !== 'owner' && u.role !== 'staff') {
    if (q) return void await api(env, 'answerCallbackQuery', { callback_query_id: q.id, text: 'Нет доступа', show_alert: true });
    if (u.role === 'blocked') return;
    await sendText(env, chat, `🔒 <b>Это служебный бот A.B. &amp; Sons.</b>\nДоступ выдаёт владелец.${from.username ? ` Ваш юзернейм: @${E(from.username)}` : ''}`);
    if (u.fresh) for (const id of owners(env)) await sendText(env, id, `🔑 <b>Просят доступ</b>\n${E(from.name, 60)}${from.username ? ` · @${E(from.username)}` : ''}`, rows([cb('✅ Дать доступ', `ug|${u.uid}`), cb('✖️ Отклонить', `ur|${u.uid}`)]));
    return;
  }
  if (q) {
    const note = await onButton(x, String(q.data || '')).catch(e => { console.error('bot', e.stack || e); return 'Не получилось, попробуйте ещё раз'; });
    await api(env, 'answerCallbackQuery', { callback_query_id: q.id, text: note });
    return;
  }
  // приглашённый впервые нажал Start: сообщаем владельцу
  if (u.fresh) for (const id of owners(env)) await sendText(env, id, `✅ ${E(from.name, 60)}${from.username ? ` (@${E(from.username)})` : ''} открыл бота и получил доступ.`);
  if (typeof m.text === 'string') await onMessage(x, m.text.trim(), u.pending);
}
