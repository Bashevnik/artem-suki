// Меню бота и доступ: обновления присылаем так же, как это делает Telegram. Запускается после api.mjs (заказ уже есть).
import { createHash } from 'node:crypto';
import { tg } from './mock.mjs';
const API = 'http://localhost:8787', SECRET = createHash('sha256').update('abs-tg:1:mock').digest('hex');
export default async function () {
  let bad = 0, n = 0;
  const ok = (c, t, x = '') => { if (!c) bad++; console.log((c ? '  OK  ' : ' FAIL ') + t + (c ? '' : ' ' + JSON.stringify(x))); };
  const hook = async (update, secret = SECRET) => {
    const from = tg.length;
    const r = await fetch(API + '/tg', { method: 'POST', body: JSON.stringify({ update_id: ++n, ...update }), headers: { 'X-Telegram-Bot-Api-Secret-Token': secret } });
    const got = tg.slice(from);
    return Object.assign(got, { code: r.status, text: got.map(x => x.text).join('\n'), buttons: got.flatMap(x => x.buttons) });
  };
  const person = (id, username) => ({ id, username, first_name: username || 'Anon' });
  const say = (id, username, text) => hook({ message: { message_id: ++n, chat: { id, type: 'private' }, from: person(id, username), text } });
  const press = (id, username, data, message = { text: 'меню' }) => hook({ callback_query: { id: 'q' + ++n, from: person(id, username), data, message: { message_id: ++n, chat: { id, type: 'private' }, ...message } } });
  const boss = (text) => say(111, 'boss', text), tap = (data, m) => press(111, 'boss', data, m);
  const button = (r, re) => r.buttons.find(b => re.test(b.callback_data || ''))?.callback_data;

  ok((await hook({}, 'nope')).code === 403, 'чужой запрос на /tg без секрета → 403');

  // чужой человек
  let r = await say(333, 'Petya', '/start');
  ok(r[0].chat === '333' && /служебный бот/.test(r[0].text) && !/Заказ/.test(r[0].text), 'посторонний не видит ничего', r.text);
  ok(r.filter(x => /Просят доступ/.test(x.text)).map(x => x.chat).join() === '111,222', 'владельцам приходит заявка', r.map(x => x.chat));
  const grant = button(r, /^ug\|/);
  r = await say(333, 'Petya', '/orders');
  ok(r.length === 1 && /служебный бот/.test(r.text), 'повторно владельцев не дёргает и заказов не отдаёт', r.text);
  r = await press(333, 'Petya', 'ol|all|0');
  ok(r.length === 1 && r[0].method === 'answerCallbackQuery' && r[0].alert, 'старые кнопки без доступа не работают', r);

  // меню
  r = await boss('/start');
  ok(r.some(x => x.photo) && r.some(x => x.keyboard?.flat().includes('☰ Меню')), 'после Start: приветствие с баннером и кнопки внизу', r.map(x => x.method));
  r = await boss('☰ Меню');
  ok(/Новых заказов: <b>1</.test(r.text) && /Просят доступ: <b>1</.test(r.text) && ['ol|all|0', 'ml|0', 'st', 'se', 'u', 'h'].every(d => r.buttons.some(b => b.callback_data === d)), 'главное меню со счётчиками', r.text);

  // заказы
  r = await boss('📦 Заказы');
  const open = button(r, /^o\|AB-/), id = open?.slice(2);
  ok(open && /Заказы/.test(r.text), 'список заказов', r.text);
  r = await tap(open);
  ok(r.some(x => x.method === 'editMessageText') && ['Str 1', 'buyer@example.com', 'Bison', 'Rome', 'Статус: 🆕'].every(x => r.text.includes(x)), 'карточка заказа со всеми данными', r.text);
  r = await tap(`os|${id}|work`, { text: 'У вас новый заказ', photo: [{}] });
  ok(r.some(x => x.method === 'editMessageCaption' && /в работе/.test(x.text) && /boss/.test(x.text) && /У вас новый заказ/.test(x.text)), 'статус меняется прямо в уведомлении', r.map(x => x.method + ' ' + x.text));
  r = await tap('m', { text: 'У вас новый заказ' });
  ok(r.some(x => x.method === 'sendMessage') && !r.some(x => /^editMessage/.test(x.method)), '«Меню» из уведомления не затирает его', r.map(x => x.method));
  await tap(`ot|${id}`);
  r = await boss('RO123456789');
  ok(/Трек-номер: <code>RO123456789/.test(r.text), 'трек-номер добавлен', r.text);
  await tap(`on|${id}`);
  r = await boss('позвонить <клиенту>');
  ok(/позвонить &lt;клиенту&gt;/.test(r.text), 'заметка добавлена и экранирована', r.text);
  r = await tap(`oc|${id}`);
  ok(/вручную в Stripe/.test(r.text) && button(r, /\|cancelled$/), 'отмена только после подтверждения', r.text);
  r = await tap('ol|work|0');
  ok(button(r, /^o\|/) === open, 'фильтр «в работе»', r.text);
  r = await tap('ol|shipped|0');
  ok(/пока пусто/.test(r.text), 'пустой фильтр', r.text);
  r = await boss('ro123456');
  ok(button(r, /^o\|/) === open, 'поиск по трек-номеру', r.text);
  r = await boss('/find buyer@example');
  ok(button(r, /^o\|/) === open, 'поиск по email', r.text);
  r = await boss('нетакого');
  ok(/не нашлось/.test(r.text), 'поиск без результата', r.text);
  r = await tap(`of|${id}`);
  ok(r.some(x => x.photo?.type === 'image/png') && r.some(x => /logo-2\.svg/.test(x.file?.name || '')), 'фото и файлы по кнопке', r.map(x => x.method));
  r = await boss('📊 Статистика');
  ok(/тестовые заказы/.test(r.text) && /Сегодня: <b>1</.test(r.text) && /Bison/.test(r.text) && button(r, /^sx$/), 'статистика', r.text);
  r = await tap('sx');
  const csv = r.find(x => x.file)?.file.text || '';
  ok(csv.includes('Номер;Оплачен') && csv.includes(id) && csv.includes('"\t+400"') && csv.includes('RO123456789'), 'выгрузка в Excel', csv.slice(0, 300));

  // сообщения
  r = await boss('💬 Сообщения');
  const mo = button(r, /^mo\|/);
  ok(mo && /Сообщения/.test(r.text), 'список сообщений', r.text);
  r = await tap(mo);
  const md = button(r, /^md\|/);
  ok(md, 'сообщение открывается', r.text);
  r = await tap(md);
  ok(/Обработано: boss/.test(r.text) && !button(r, /^md\|/), 'отметка «обработано»', r.text);

  // доступ по юзернейму
  r = await boss('/add @Masha_Work');
  ok(/в списке/.test(r.text) && /ждём Start/.test(r.text) && /t\.me\/ab_mock_bot/.test(r.text), 'приглашение по юзернейму', r.text);
  r = await say(444, 'masha_work', '/start');
  ok(r.some(x => x.chat === '444' && x.keyboard) && r.some(x => x.chat === '111' && /получил доступ/.test(x.text)), 'приглашённый нажал Start и вошёл (регистр не важен)', r.text);
  r = await say(555, 'masha_work2', '/start');
  ok(/служебный бот/.test(r.text), 'похожий юзернейм не пускает', r.text);
  r = await say(444, 'masha_work', '/menu');
  ok(/ЗАКАЗЫ/.test(r.text) && !r.buttons.some(b => b.callback_data === 'u'), 'сотрудник видит меню без раздела «Доступ»', r.text);
  r = await press(444, 'masha_work', 'sx');
  ok(!r.some(x => x.file), 'выгрузка только владельцу', r.map(x => x.method));
  r = await press(444, 'masha_work', 'u');
  ok(!/👥/.test(r.text), 'сотрудник не может управлять доступом', r.text);
  r = await say(444, 'masha_work', '/add @hacker1');
  ok(!/в списке/.test(r.text), 'и приглашать тоже', r.text);

  r = await tap(grant);
  ok(r.some(x => x.chat === '333' && /дали доступ/.test(x.text)), 'заявка принята кнопкой', r.text);
  r = await say(333, 'Petya', '/menu');
  ok(/ЗАКАЗЫ/.test(r.text), 'после этого меню открывается', r.text);

  // уведомления идут всем допущенным и отключаются по видам
  await press(444, 'masha_work', 'sm|messages');
  const before = tg.length;
  await fetch(API + '/contact', { method: 'POST', headers: { Origin: 'http://localhost:8766', 'CF-Connecting-IP': '10.2.0.1' }, body: JSON.stringify({ kind: 'message', topic: 'other', name: 'Bob', contact: 'bob@example.com', message: 'yo', page: '', lang: 'en' }) });
  await new Promise(res => setTimeout(res, 800));
  const to = tg.slice(before).filter(x => /новое сообщение с сайта/.test(x.text)).map(x => x.chat).sort().join();
  ok(to === '111,222,333', 'сообщение получили все допущенные, кроме отключившего этот вид', to);

  // убрать доступ
  r = await boss('/access');
  const del = r.buttons.find(b => /Убрать @masha_work$/i.test(b.text))?.callback_data;
  r = await tap(del);
  const yes = button(r, /^uy\|/);
  ok(yes && /Убрать доступ/.test(r.text), 'удаление с подтверждением', r.text);
  await tap(yes);
  r = await say(444, 'masha_work', '/orders');
  ok(/служебный бот/.test(r.text) && !/AB-/.test(r.text), 'после удаления доступа нет', r.text);

  // настройка бота по расписанию: команды и кнопка «Меню»; адрес для обновлений только по https
  const called = tg.map(x => x.method);
  ok(called.includes('setMyCommands') && called.includes('setChatMenuButton') && !called.includes('setWebhook'), 'команды и кнопка «Меню» поставлены; локальный адрес вебхуком не ставится');
  return bad;
}
