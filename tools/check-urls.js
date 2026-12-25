// Адреса всех языков: страница открывается напрямую, в ней один main и один h1, canonical на себя, hreflang взаимные,
// картинки целы, ничего не вылезает на телефоне. PART=0/3 — треть списка (так быстрее, см. check.js).
// BASE=https://ab-and-sons.com/ — проверить живой сайт.
const BASE = process.env.BASE || 'http://localhost:8765/', SITE = 'https://ab-and-sons.com/', LANGS = 'en de fr nl it el es pt fi et lv lt sk sl hr bg pl cs hu ro sv da nb is'.split(' ');
const [part, parts] = (process.env.PART || '0/1').split('/').map(Number);
module.exports = async page => {
  let ok = 0, bad = 0;
  const say = (c, t) => { c ? ok++ : bad++; if (!c || t[0] === '!') console.log((c ? '  OK  ' : ' FAIL ') + t); };
  const xml = await (await fetch(BASE + 'sitemap.xml')).text();
  const all = [...xml.matchAll(/<loc>([^<]+)/g)].map(m => m[1].slice(SITE.length)), set = new Set(all);
  say(all.length === set.size && all.length % LANGS.length === 0, `!адресов в sitemap ${all.length}`);
  const cut = k => { const i = k.indexOf('/'), l = k.slice(0, i); return i > 0 && LANGS.includes(l) ? [l, k.slice(i + 1)] : ['en', k]; };
  const at = (l, p) => SITE + (l === 'en' ? '' : l + '/') + p;
  if (part === 0) {
    // переходы кликом, назад и вперёд; до обхода адресов: после 50 страниц Chromium обрезает историю
    await page.size(1280, 800); await page.open(BASE, '!!window.ABS');
    const until = async (e, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { try { if (await page.eval('return ' + e)) return true; } catch (x) { /* страница меняется */ } await page.wait(60); } return false; };
    const click = sel => page.eval(`const a=[...document.querySelectorAll(${JSON.stringify(sel)})].pop();a&&a.click();return !!a`);
    const here = p => until(`location.pathname==='/${p}'&&document.readyState==='complete'&&!!window.ABS`);
    for (const p of ['backpacks', 'bag-rome', 'about', 'travel-bags', 'bag-bison', 'catalogue']) { await page.wait(400); await click(`a[href="${p}"]`); say(await here(p), '!клик → /' + p); }
    for (const p of ['bag-bison', 'travel-bags']) { await page.wait(500); await page.eval('history.back()'); say(await here(p), '!назад → /' + p); }
    await page.wait(500); await page.eval('history.forward()'); say(await here('bag-bison'), '!вперёд → /bag-bison');
    await page.open(BASE + 'catalogue?leather=saffiano', '!!window.ABS'); say(await until('scrollY>100&&!document.querySelector("#leather-note").hidden'), '!каталог прокручен к списку Saffiano');
    await page.open(BASE + 'about', '!!window.ABS'); await click('.hdr__logo'); say(await here(''), '!логотип → /');
    for (const [h, p] of [['#backpacks', 'backpacks'], ['#bag-bison', 'bag-bison'], ['#leather-kentucky', 'catalogue'], ['#nothing', '']]) { await page.open(BASE + 'about', 'true'); await page.open(BASE + h, 'true'); say(await here(p), `!старая ссылка /${h} → /${p}`); }
    await page.open(BASE + 'it/', '!!window.ABS'); await click('.card__link'); say(await until(`location.pathname.startsWith('/it/bag-')&&document.readyState==='complete'`), '!с итальянской главной карточка ведёт в /it/');
  }
  for (const k of all.filter((_, i) => i % parts === part)) {
    const [l, p] = cut(k), html = await (await fetch(BASE + k)).text(), err = [];
    const n = re => (html.match(re) || []).length;
    if (n(/<main[\s>]/g) !== 1 || n(/<h1[\s>]/g) !== 1) err.push('main/h1');
    if (n(/<!--/g)) err.push('комментарий в коде');
    if (!html.includes(`<html lang="${l}"`)) err.push('lang');
    if (!html.includes(`<link rel="canonical" href="${SITE + k}">`)) err.push('canonical');
    for (const x of LANGS) if (!html.includes(`<link rel="alternate" hreflang="${x}" href="${at(x, p)}">`) || !set.has(at(x, p).slice(SITE.length))) err.push('hreflang ' + x);
    if (!html.includes(`hreflang="x-default" href="${at('en', p)}"`)) err.push('x-default');
    if (/href="[^"]*#/.test(html)) err.push('ссылка с #');
    await page.size(390, 800);
    if (!await page.open(BASE + k, '!!window.ABS')) err.push('не открылась');
    const s = await page.eval(`document.querySelectorAll('img[loading=lazy]').forEach(i=>i.loading='eager');return {p:location.pathname.slice(1),o:document.documentElement.scrollWidth-innerWidth,img:[...document.images].filter(i=>i.currentSrc&&i.complete&&!i.naturalWidth).length}`);
    if (s.p !== k) err.push('увело на /' + s.p);
    if (s.o > 1) err.push('вылет ' + s.o + 'px');
    if (s.img) err.push('битых картинок ' + s.img);
    say(!err.length, '/' + k + ' ' + err.join(', '));
  }
  const e = page.errors().concat(page.logs()).filter(x => !/ViewTransition/.test(x)); // браузер прерывает плавный переход, когда уходим слишком быстро
  say(!e.length, '!ошибок в консоли: ' + e.length + ' ' + JSON.stringify(e).slice(0, 300));
  console.log(`ИТОГО адреса (часть ${part + 1} из ${parts}): прошло ${ok}, провалено ${bad}`);
};
