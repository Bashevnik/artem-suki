// Адреса без решёток: прямой заход, клики, назад/вперёд, старые ссылки с #, canonical сам на себя.
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/', // BASE=https://ab-and-sons.com/ — проверить живой сайт
  SITE = 'https://ab-and-sons.com/';
const keys = [...fs.readFileSync(path.join(__dirname, '../concept/sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)/g)].map(m => m[1].slice(SITE.length));
module.exports = async page => {
  let ok = 0, bad = 0;
  const say = (c, t) => { c ? ok++ : bad++; console.log((c ? '  OK  ' : ' FAIL ') + t); };
  const state = async () => JSON.parse(await page.eval(`const v=document.querySelector('.view:not([hidden])');return JSON.stringify({p:location.pathname.slice(1)+location.search+location.hash,v:v&&v.dataset.view,c:document.querySelector('link[rel=canonical]').href,og:document.querySelector('meta[property="og:url"]').content,h1:document.querySelectorAll('h1').length,t:document.title,y:Math.round(scrollY),hashLinks:document.querySelectorAll('a[href*="#"]').length,bar:!!document.querySelector('.pdpbar:not([hidden])'),img:[...document.images].filter(i=>i.currentSrc&&i.complete&&!i.naturalWidth).length})`));
  const until = async (f, ms = 8000) => { let s; for (const t = Date.now(); Date.now() - t < ms;) { try { s = await state(); if (f(s)) return s; } catch (e) { /* страница ещё грузится */ } await page.wait(80); } return s; };
  const view = k => !k ? 'home' : k.startsWith('bag-') ? 'product' : k.split('?')[0];
  const good = k => s => s.p === k && s.v === view(k) && s.c === SITE + k.split('?')[0] && s.og === s.c && s.h1 === 1 && !s.hashLinks && !s.img;
  const want = async (k, label) => { const f = good(k), s = await until(f); say(f(s), label + (f(s) ? '' : ' ' + JSON.stringify(s))); return s; };
  await page.size(1280, 800);
  for (const k of keys) { await page.goto(BASE + k, 300); await want(k, 'прямой заход /' + k); }
  const titles = {};
  await page.goto(BASE, 300); await want('', 'старт с главной');
  const click = sel => page.eval(`const a=[...document.querySelectorAll('${sel}')].pop();if(!a)return 'нет ссылки';a.click();return 1`);
  const path2 = ['backpacks', 'bag-rome', 'about', 'travel-bags', 'bag-bison', 'catalogue'];
  for (const k of path2) { await click(`a[href="${k}"]`); await want(k, 'клик → /' + k); }
  for (const k of [...path2].reverse().slice(1)) { await page.eval('history.back()'); await want(k, 'назад → /' + k); }
  await page.eval('history.back()'); await want('', 'назад → /');
  await page.eval('history.forward()'); await want('backpacks', 'вперёд → /backpacks');
  await click('a[href="catalogue?leather=saffiano"]');
  let s = await until(x => x.p === 'catalogue?leather=saffiano' && x.y > 100);
  say(s.v === 'catalogue' && s.y > 100 && s.c === SITE + 'catalogue', 'кожа Saffiano: каталог прокручен к списку ' + s.y);
  await click('.hdr__logo'); await want('', 'логотип → /');
  await page.eval(`document.querySelector('a[data-scroll="#choose"]').click()`);
  s = await until(x => x.y > 500); say(s.p === '' && s.y > 500, 'кнопка «Compare» прокрутила, адрес чистый: ' + s.y);
  for (const [h, k] of [['#backpacks', 'backpacks'], ['#bag-bison', 'bag-bison'], ['#home', ''], ['#leather-kentucky', 'catalogue?leather=kentucky'], ['#choose', ''], ['#nothing', '']]) {
    await page.goto(BASE + h, 300); await want(k, 'старая ссылка /' + h + ' → /' + k);
  }
  await page.size(390, 800); await page.goto(BASE, 300); await want('', 'телефон, главная');
  await click('a[href="bag-jacob"], .card__link[href^="bag-"]');
  s = await until(x => x.v === 'product' && x.bar); say(s.v === 'product' && s.bar, 'телефон: полоса заказа появилась после клика, /' + s.p);
  await click('a[href="about"]'); s = await until(x => x.v === 'about' && !x.bar); say(s.v === 'about' && !s.bar, 'телефон: вне товара полосы нет');
  const e = await page.errors(); say(!e.length, 'ошибок в консоли: ' + e.length + ' ' + JSON.stringify(e).slice(0, 300));
  console.log(`\nИТОГО адреса: прошло ${ok}, провалено ${bad}`);
};
