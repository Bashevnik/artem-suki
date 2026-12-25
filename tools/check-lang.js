// Язык и валюта по стране: подменяем ответ о стране и смотрим, куда привёл сайт и в чём цены.
const BASE = process.env.BASE || 'http://localhost:8765/';
module.exports = async page => {
  let bad = 0;
  const say = (c, t) => { if (!c) bad++; console.log((c ? '  OK  ' : ' FAIL ') + t); };
  const st = () => page.eval(`return {p:location.pathname+location.search,l:document.documentElement.lang,c:document.querySelector('.hdr__cur-sum').textContent,x:(document.querySelector('.price [data-lei],#pdp-price [data-lei],[data-lei]')||{}).textContent}`);
  // после загрузки ждём, пока страница перестанет меняться (редирект, перекраска цен)
  const go = async url => { await page.open(BASE + url, '!!window.ABS'); let a = '', n = 0; for (let i = 0; i < 60; i++) { let b; try { b = JSON.stringify(await st()); } catch (e) { b = ''; } n = b && b === a ? n + 1 : 0; a = b; if (n >= 4) break; await page.wait(60); } return JSON.parse(a); };
  const fresh = async (cc, tz = 'Europe/Dublin', langs = 'en-US,en', ua) => { await page.geo(cc); await page.tz(tz); await page.agent(ua, langs); await page.clean(BASE); };
  const pick = (box, v) => page.eval(`document.querySelector('.hdr__cur').click();const b=document.querySelector('[data-${box}="${v}"]');b.click();return 1`);
  const see = (s, p, l, c, t) => say(s.p === p && s.l === l && s.c === c, `${t}: ${s.p} · ${s.l} · ${s.c} · ${s.x}` + (s.p === p && s.l === l && s.c === c ? '' : `  ← ждали ${p} · ${l} · ${c}`));
  await page.size(1280, 800);

  for (const [cc, path, l, c] of [['IT', '/it/', 'it', 'EUR'], ['ES', '/es/', 'es', 'EUR'], ['DE', '/de/', 'de', 'EUR'], ['AT', '/de/', 'de', 'EUR'], ['FR', '/fr/', 'fr', 'EUR'], ['RO', '/ro/', 'ro', 'RON'], ['MD', '/ro/', 'ro', 'EUR'], ['PL', '/pl/', 'pl', 'PLN'], ['NL', '/nl/', 'nl', 'EUR'], ['BE', '/nl/', 'nl', 'EUR'], ['GR', '/el/', 'el', 'EUR'], ['CY', '/el/', 'el', 'EUR'], ['FI', '/fi/', 'fi', 'EUR'], ['EE', '/et/', 'et', 'EUR'], ['LV', '/lv/', 'lv', 'EUR'], ['LT', '/lt/', 'lt', 'EUR'], ['SK', '/sk/', 'sk', 'EUR'], ['SI', '/sl/', 'sl', 'EUR'], ['HR', '/hr/', 'hr', 'EUR'], ['BG', '/bg/', 'bg', 'EUR'], ['CZ', '/cs/', 'cs', 'CZK'], ['HU', '/hu/', 'hu', 'HUF'], ['SE', '/sv/', 'sv', 'SEK'], ['DK', '/da/', 'da', 'DKK'], ['NO', '/nb/', 'nb', 'NOK'], ['IS', '/is/', 'is', 'ISK'], ['GB', '/', 'en', 'GBP'], ['US', '/', 'en', 'USD'], ['UA', '/', 'en', 'EUR'], ['PT', '/pt/', 'pt', 'EUR'], ['IE', '/', 'en', 'EUR']]) {
    await fresh(cc); see(await go(''), path, l, c, 'первый заход из ' + cc);
  }
  await fresh('IT', 'Europe/Bucharest', 'ro-RO,ro'); see(await go(''), '/it/', 'it', 'EUR', 'IP Италии, а компьютер румынский');
  await fresh('CH', 'Europe/Zurich', 'fr-CH,fr'); see(await go(''), '/fr/', 'fr', 'CHF', 'Швейцария, браузер на французском');
  await fresh('CH', 'Europe/Zurich', 'en-US,en'); see(await go(''), '/de/', 'de', 'CHF', 'Швейцария, браузер на английском');
  await fresh('BE', 'Europe/Brussels', 'fr-BE,fr'); see(await go(''), '/fr/', 'fr', 'EUR', 'Бельгия, браузер на французском');
  // меню: только языки страны и английский; валюта страны, евро, доллар
  for (const [cc, url, ls, cs] of [['IT', '', 'en,it', 'EUR,USD'], ['DE', '', 'en,de', 'EUR,USD'], ['RO', '', 'en,ro', 'RON,EUR,USD'], ['PL', '', 'en,pl', 'PLN,EUR,USD'], ['CH', '', 'en,de,fr,it', 'CHF,EUR,USD'], ['BE', '', 'en,de,fr,nl', 'EUR,USD'], ['US', '', '', 'USD,EUR'], ['GB', '', '', 'GBP,EUR,USD'], ['DE', 'it/', 'en,de,it', 'EUR,USD']]) {
    await fresh(cc); await go(url);
    const r = await page.eval(`document.querySelector('.hdr__cur').click();const v=q=>[...document.querySelectorAll(q)].filter(e=>e.offsetWidth);const n=q=>v(q).map(e=>e.dataset.lang||e.dataset.cur).join();return {l:n('.loc__box a'),f:n('.foot__langs a'),c:n('[data-cur]')}`);
    say(r.l === ls && r.f === ls && r.c === cs, `меню ${cc} /${url}: ${r.l || 'без языков'} · ${r.c}` + (r.f === ls ? '' : ' подвал ' + r.f));
  }
  await fresh('IT'); await go('it/'); await pick('cur', 'USD'); see(await st(), '/it/', 'it', 'USD', 'Италия: переключили на доллар');
  await fresh('IT'); see(await go('bag-rome?x=1'), '/it/bag-rome?x=1', 'it', 'EUR', 'внутренняя страница из Италии');

  await fresh('RO'); await go(''); await pick('cur', 'EUR'); see(await st(), '/ro/', 'ro', 'EUR', 'Румыния: переключили на евро');
  see(await go('ro/bag-bison'), '/ro/bag-bison', 'ro', 'EUR', 'евро остаётся на другой странице');
  await page.eval(`document.querySelector('.hdr__cur').click()`);
  say(await page.eval(`return [...document.querySelectorAll('[data-cur]')].map(b=>b.dataset.cur).join()`) === 'RON,EUR,USD', 'в меню Румынии лей, евро и доллар');
  await pick('cur', 'RON'); see(await st(), '/ro/bag-bison', 'ro', 'RON', 'обратно на леи');

  await fresh('IT'); await go(''); await pick('lang', 'en'); await page.wait(700); see(await go(''), '/', 'en', 'EUR', 'Италия выбрала английский: больше не перебрасывает');
  await page.geo('RO'); see(await go(''), '/ro/', 'ro', 'RON', 'та же Италия приехала в Румынию: язык и валюта новые');

  await fresh('RO'); see(await go('it/'), '/it/', 'it', 'RON', 'прямая ссылка /it/ никого не перебрасывает');
  await fresh('IT', 'Europe/Rome', 'it-IT,it', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'); see(await go(''), '/', 'en', 'EUR', 'Googlebot остаётся на английской странице');
  await fresh('RO', 'Europe/Bucharest', 'ro-RO,ro', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'); see(await go('ro/bag-bison'), '/ro/bag-bison', 'ro', 'EUR', 'Googlebot видит евро, как в разметке товара');
  await fresh(null, 'Europe/Rome', 'it-IT,it'); see(await go(''), '/it/', 'it', 'EUR', 'сервис страны не ответил: по часовому поясу Рима');
  await fresh(null, 'Europe/Athens', 'el-GR,el'); see(await go(''), '/el/', 'el', 'EUR', 'сервис страны не ответил: по часовому поясу Афин');
  await fresh(null, 'Asia/Kolkata'); see(await go(''), '/', 'en', 'EUR', 'сервис не ответил, пояс незнакомый');

  // возврат из Stripe на английский адрес
  await fresh('IE'); await go('fr/'); await page.eval(`sessionStorage.setItem('abs-lang-pay','fr')`);
  see(await go('thank-you?session_id=x'), '/fr/thank-you?session_id=x', 'fr', 'EUR', 'после оплаты вернули на французский');

  const e = page.errors(); say(!e.length, 'ошибок скриптов: ' + e.length + ' ' + e.join().slice(0, 300));
  await page.tz(''); await page.agent(); await page.clean(BASE); await page.geo('IE');
  console.log(bad ? 'ПРОВАЛЕНО: ' + bad : 'ИТОГО язык и валюта: всё прошло');
};
