import { sessions, mails, tg, inbox, ctl, event, post, sign } from './mock.mjs';
import { PRICING } from '../src/site.js';
const API = 'http://localhost:8787', ORIGIN = 'http://localhost:8766';
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, ...Array(50).fill(7)]);
const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
const bag = (o = {}) => ({ model: 'bison', size: 0, extra: false, leather: 'crazy-horse', main: 'green', second: null, engraving: null, ...o });
const text = { type: 'text', text: 'A.B. <b>', size: 'm', font: '3', place: { spot: 2, onBag: { x: .5, y: .5 } } };
const cust = { name: 'Test <i>Buyer', email: 'buyer@example.com', phone: '+400', street: 'Str 1', city: 'Cluj', zip: '400', country: 'RO', note: 'gift' };
const until = async f => { for (let i = 0; i < 100; i++) { const v = await f(); if (v) return v; await new Promise(r => setTimeout(r, 100)); } return null; };
export default async function () {
  let bad = 0, ip = 0;
  const ok = (c, t, x = '') => { if (!c) bad++; console.log((c ? '  OK  ' : ' FAIL ') + t + (c ? '' : ' ' + JSON.stringify(x))); };
  const send = async (body, files = {}, headers = {}) => {
    const fd = new FormData(); fd.append('order', JSON.stringify(body));
    for (const [k, v] of Object.entries(files)) fd.append(k, new Blob([v]), 'x');
    const r = await fetch(API + '/checkout', { method: 'POST', body: fd, headers: { Origin: ORIGIN, 'CF-Connecting-IP': '10.0.0.' + ++ip, ...headers } });
    return { s: r.status, j: await r.json().catch(() => null), h: r.headers };
  };
  const order = (items, total, o = {}) => ({ items, total, terms: true, customer: { ...cust, ...o } });
  const last = () => [...sessions.values()].pop();

  // цена: 1200/5.24 → 230, +20 доставка; гравировка M 12; логотип 15; подкладка 3
  const items = [bag({ engraving: text }), bag({ model: 'rome', extra: true, engraving: { type: 'logo', logoText: 'Hi', place: { spot: null, onBag: { x: .1, y: .2 } } } })];
  const want = 262 + (145 + 20 + 3 + 15);
  let r = await send(order(items, want), { 'preview-0': png, 'logo-1': svg });
  ok(r.s === 200 && r.j.url, 'корзина из двух сумок → ссылка на оплату', r);
  const s = last(), id = r.j.order;
  ok(s.amount === want * 100 && s.p['line_items[0][price_data][currency]'] === 'eur', `сумма в Stripe ${want} EUR`, s.amount);
  ok(s.idem === id && s.p['metadata[order]'] === id && !JSON.stringify(s.p).includes('gift'), 'в metadata только номер заказа');
  for (const [t, b] of [['сумма подменена на 1 €', order(items, 1)], ['сумма для Европы, адрес в США', order([bag()], 250, { country: 'US' })]]) { r = await send(b, { 'logo-1': svg }); ok(r.s === 409 && r.j.total, t + ' → отказ', r); }
  r = await send(order([bag()], 270, { country: 'US' })); ok(r.s === 200, 'США: +40 € вместо +20 €', r);
  const n = sessions.size;
  for (const [t, b, f, code] of [
    ['неизвестная модель', order([bag({ model: 'x' })], 250), {}, 400], ['размер вне списка', order([bag({ size: 9 })], 250), {}, 400], ['custom size', order([bag({ size: 'custom' })], 250), {}, 400],
    ['размер гравировки __proto__', order([bag({ engraving: { ...text, size: '__proto__' } })], 250), {}, 400], ['пустая корзина', order([], 0), {}, 400], ['11 сумок', order(Array(11).fill(bag()), 2750), {}, 400],
    ['без согласия', { ...order([bag()], 250), terms: false }, {}, 400], ['страна не из списка', order([bag()], 250, { country: 'RU' }), {}, 400], ['плохой email', order([bag()], 250, { email: 'x' }), {}, 400],
    ['логотип без файла', order([items[1]], 183), {}, 400], ['файл не картинка', order([items[1]], 183), { 'logo-0': 'MZ exe' }, 415], ['файл больше 5 МБ', order([bag()], 250), { 'preview-0': new Uint8Array(5.1 * 1048576).fill(1) }, 413], ['запрос больше 20 МБ', order([bag()], 250), { z: new Uint8Array(21 * 1048576) }, 413]]) { r = await send(b, f); ok(r.s === code, `${t} → ${code}`, r); }
  ok(sessions.size === n, 'ни один плохой запрос не дошёл до Stripe');
  r = await send(order([bag()], 250), {}, { Origin: 'https://evil.example' }); ok(r.s === 403 && !r.h.get('access-control-allow-origin'), 'чужой сайт → 403', r);
  ctl.stripeFail = true; r = await send(order([bag()], 250)); ctl.stripeFail = false; ok(r.s === 502 && r.j.error === 'payment_unavailable', 'Stripe недоступен → понятная ошибка', r);

  const url = new URL(s.p.success_url), st = async () => (await fetch(`${API}/status?order=${id}&t=${url.searchParams.get('t')}`, { headers: { Origin: ORIGIN } })).json();
  ok((await st()).status === 'pending', 'до оплаты статус pending');
  const raw = event(s);
  ok((await post(raw, sign(raw, 'whsec_other'))).status === 400, 'webhook с чужой подписью → 400');
  ok((await post(raw.replace('eur', 'usd'), sign(raw))).status === 400, 'webhook с изменённым телом → 400');
  ok((await post(raw, sign(raw, undefined, Date.now() / 1000 - 900 | 0))).status === 400, 'старый webhook → 400');
  const liveRaw = event(s, { live: true }); ok((await post(liveRaw, sign(liveRaw))).status === 400, 'боевое событие в тестовом режиме → 400');
  const low = event(s, { amount: 100 }); ok(await (await post(low, sign(low))).text() === 'amount mismatch' && (await st()).status === 'pending', 'webhook с другой суммой не закрывает заказ');
  const wait = event(s, { pay: 'unpaid' }); await post(wait, sign(wait)); ok((await st()).status === 'processing' && !mails.length, 'банк ещё обрабатывает → письма нет');
  ctl.mail = [422, 500];
  if (!process.env.NO_TG) ctl.tgFail = '222'; // второму получателю Telegram с первого раза не отвечает
  const res = await Promise.all([1, 2, 3].map(async () => (await post(raw, sign(raw))).text()));
  ok(res.filter(x => x === 'paid').length === 1 && res.filter(x => x === 'duplicate').length === 2, 'три одинаковых webhook сразу → обработан один', res);
  const good = await until(() => mails.find(m => m.status === 200));
  const again = event(s, { type: 'checkout.session.async_payment_succeeded' }); await post(again, sign(again));
  ok(mails[0]?.body.attachments?.length === 2 && !good?.body.attachments, 'вложения: картинка и логотип; после отказа почты остаются ссылки');
  const h = good?.body.html || '';
  ok(['Bison', 'Rome', 'Dark green', '№ 3', 'M, средний', 'Red lining', 'точка № 2', '10% слева, 20% сверху', 'buyer@example.com', '+400', 'Str 1', 'Romania', 'gift', 'Hi'].every(x => h.includes(x)), 'в письме модель, цвет, шрифт, место, адрес, комментарий');
  ok(h.includes('A.B. &lt;b&gt;') && !h.includes('<i>Buyer'), 'ввод покупателя в письме экранирован');
  const links = [...new Set([...h.matchAll(/href="([^"]+files[^"]+)"/g)].map(m => m[1]))], fs = await Promise.all(links.map(u => fetch(u)));
  ok(links.length === 2 && fs.every(x => x.status === 200), 'ссылки на картинку и логотип открываются', links);
  ok(fs.some(x => /attachment/.test(x.headers.get('content-disposition')) && /svg/.test(x.headers.get('content-type'))), 'SVG только скачивается');
  ok((await fetch(links[0].replace(/k=.*/, 'k=' + url.searchParams.get('t')))).status === 404, 'файл без ключа из письма не отдаётся');
  ok((await st()).status === 'paid', 'статус paid');
  const codes = []; for (let i = 0; i < 13; i++) codes.push((await fetch(API + '/checkout', { method: 'POST', body: 'x', headers: { Origin: ORIGIN, 'CF-Connecting-IP': '10.9.9.9' } })).status);
  ok(codes.includes(429), 'частые запросы → 429', codes);
  ok(mails.map(m => m.status).join() === '422,500,200', 'почта отказала дважды → повторы, доставлено ровно одно письмо', mails.map(m => m.status));
  const TG = !process.env.NO_TG;
  if (TG) {
    await until(() => tg.filter(x => x.chat === '222' && x.file).length);
    const log = tg.filter(x => x.chat).map(x => x.chat + ':' + x.status + ':' + x.method), t = tg.find(x => x.chat === '111');
    ok(log.join() === '111:200:sendPhoto,111:200:sendDocument,222:500:sendPhoto,222:200:sendPhoto,222:200:sendDocument', 'заказ → обоим карточка и файл логотипа; повтор только тому, кто не получил', log);
    const all = tg.filter(x => x.chat === '111').map(x => x.text).join('\n');
    ok(['У вас новый заказ', 'ТЕСТ', id, want + ' €', 'Bison', 'Rome', 'Гравировка', 'Str 1', '400 Cluj', 'Romania', '+400', 'buyer@example.com', 'gift', '№ 3', 'точка № 2', '10% слева, 20% сверху', 'pi_mock'].every(x => all.includes(x)) && all.includes('&lt;i&gt;Buyer'), 'в уведомлении все данные заказа, ввод экранирован', all);
    ok(t.photo?.type === 'image/png' && t.buttons.some(b => /dashboard\.stripe\.com\/test\/payments\/pi_mock/.test(b.url)) && t.buttons.some(b => b.callback_data === `os|${id}|work`), 'картинка сумки из заказа, кнопки статуса и платежа', t.buttons);
    ok(tg.filter(x => x.file).every(x => /logo-2\.svg/.test(x.file.name)), 'логотип клиента приходит файлом', tg.filter(x => x.file).map(x => x.file.name));
  } else ok(!tg.length, 'без настроек Telegram ничего не шлётся', tg.length);
  // формы сайта
  const form = async (b, h = {}) => { const r = await fetch(API + '/contact', { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: { Origin: ORIGIN, 'CF-Connecting-IP': '10.1.0.' + ++ip, ...h } }); return [r.status, await r.json()]; };
  const msg = { kind: 'message', topic: 'size', name: '<b>Ann</b>', contact: 'ann@example.com', message: 'Hi\nthere', page: 'it/bag-bison', lang: 'it' }, m0 = mails.length;
  ok((await form(msg))[0] === 200, 'сообщение принято');
  const fm = mails.at(-1).body;
  ok(fm.to[0] === 'seller@example.com' && fm.reply_to === 'ann@example.com' && fm.html.includes('&lt;b&gt;Ann') && !fm.html.includes('<b>Ann') && fm.subject.includes('свой размер') && fm.html.includes('it/bag-bison'), 'письмо на ящик заказов, ответ уйдёт клиенту, ввод экранирован', fm);
  ok((await form({ ...msg, contact: '+40 725 000 000' }))[0] === 200 && !mails.at(-1).body.reply_to, 'можно оставить телефон');
  ok((await form({ kind: 'subscribe', email: 'sub@example.com' }))[0] === 200 && /Подписка/.test(mails.at(-1).body.subject), 'подписка принята');
  ok(mails.length === m0 + 3, 'три письма', mails.length - m0);
  const bads = [await form({ ...msg, contact: 'x' }), await form({ ...msg, message: ' ' }), await form({ kind: 'subscribe', email: 'a@b' }), await form({ kind: 'x' }), await form('null'), await form('{')];
  ok(bads.every(x => x[0] === 400), 'пустое и неверное → 400', bads);
  ok((await form({ ...msg, message: 'x'.repeat(20000) }))[0] === 413, 'слишком длинное → 413');
  ok((await form({ ...msg, trap: 'spam' }))[0] === 200 && mails.length === m0 + 3, 'робот в скрытом поле: письма нет');
  ok((await form(msg, { Origin: 'https://evil.example' }))[0] === 403, 'чужой сайт → 403');
  ctl.mail.push(500); ok((await form(msg))[0] === 502, 'почта не приняла → посетитель видит ошибку');
  const fc = []; for (let i = 0; i < 8; i++) fc.push((await form({ kind: 'x' }, { 'CF-Connecting-IP': '10.8.8.8' }))[0]);
  ok(fc.includes(429), 'частые отправки → 429', fc);
  if (TG) {
    await until(() => tg.some(x => /сообщение с сайта/.test(x.text)) && tg.some(x => /подписчик/.test(x.text)));
    const t = tg.find(x => /сообщение с сайта/.test(x.text));
    ok(t && t.text.includes('У вас новое сообщение с сайта') && t.text.includes('&lt;b&gt;Ann') && t.text.includes('свой размер') && t.text.includes('it/bag-bison') && t.photo?.type === 'image/jpeg' && t.buttons.some(b => b.url?.includes('to=ann%40example.com')), 'форма → Telegram с баннером и кнопкой «Ответить»', t);
    ok(tg.some(x => /sub@example\.com/.test(x.text) && /подписчик/.test(x.text)), 'подписка → Telegram');
    ok(tg.some(x => x.buttons.some(b => b.url === 'https://wa.me/40725000000')), 'телефон → кнопка WhatsApp');
    ok(tg.some(x => /Письмо на ящик не ушло/.test(x.text)), 'почта не приняла письмо → Telegram всё равно сообщает');

    // входящая почта по расписанию
    const tick = async () => { const n = tg.length; await fetch(API + '/__scheduled?cron=' + encodeURIComponent('*/2 * * * *')); await new Promise(r => setTimeout(r, 700)); return tg.slice(n).filter(x => x.chat === '111'); };
    const letter = (uid, from, subject, body, extra = '') => ({ uid, head: `From: ${from}\r\nSubject: ${subject}\r\nMessage-ID: <m${uid}@example.com>\r\n${extra}`, body });
    const b64 = s => Buffer.from(s).toString('base64'), plain = 'Content-Type: text/plain; charset=utf-8';
    inbox.letters.push(letter(5, 'old@example.com', 'old', 'old', plain));
    let got = await tick();
    ok(got.length === 1 && /Почта подключена/.test(got[0].text), 'первый запуск: только «почта подключена», старые письма не пересылаются', got);
    inbox.letters.push(
      letter(11, `=?UTF-8?B?${b64('Иван Петров')}?= <ivan@example.com>`, `=?UTF-8?B?${b64('Вопрос про рюкзак')}?=`, `--zz\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64('Здравствуйте, есть ли синий?\n\n> старая переписка')}\r\n--zz\r\nContent-Type: text/html\r\n\r\n<p>x</p>\r\n--zz--\r\n`, 'Content-Type: multipart/alternative; boundary="zz"'),
      letter(12, 'Orders <orders@mail.ab-and-sons.com>', 'site copy', 'x', plain),
      letter(13, 'news@shop.example', 'sale', 'x', plain + '\r\nList-Unsubscribe: <https://example.com>'),
      letter(14, 'Anna <anna@example.com>', '=?windows-1251?Q?=CF=F0=E8=E2=E5=F2?=', '<style>p{}</style><p>Caf=C3=A9 &amp; <b>bag</b></p>', 'Content-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable'),
    );
    got = await tick();
    ok(got.length === 2 && got.every(x => x.text.includes('У вас новое сообщение на почту')), 'два письма от людей; копия с сайта и рассылка пропущены', got.map(x => x.text));
    ok(/Иван Петров/.test(got[0]?.text) && /Вопрос про рюкзак/.test(got[0].text) && /есть ли синий\?/.test(got[0].text) && !/старая/.test(got[0].text), 'кириллица, base64, без цитаты', got[0]?.text);
    ok(/Привет/.test(got[1]?.text) && /Café &amp; bag/.test(got[1].text) && !got[0].buttons.some(b => b.url), 'windows-1251 и HTML-письмо', got[1]);
    ok(!(await tick()).length, 'повторный запуск: ничего нового');
    ok(!inbox.commands.some(c => /^SELECT|STORE|BODY\[/.test(c)), 'ящик только на чтение, письма не помечаются');
    inbox.password = 'changed';
    got = await tick(); const again = await tick();
    ok(got.length === 1 && /Не получается зайти/.test(got[0].text) && !again.length && inbox.logins === 4, 'неверный пароль: одно предупреждение и пауза', [got, again, inbox.logins]);
  }
  // цена на сервере и на странице товара совпадает у всех моделей — сверяется в browser.mjs
  ok(PRICING.EUROPE.every(c => !PRICING.WORLD.includes(c)), 'списки стран не пересекаются');
  return bad;
}
