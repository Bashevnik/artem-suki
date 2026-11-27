// Сценарий проверки витрины кликами. Запуск: node cdp.js 9333 ./check-site.js
const BASE = 'http://localhost:8765/index.html';
const OUT = 'C:/Users/ALEXBA~1/AppData/Local/Temp/claude/3cbd6531112fd0df/5f41baa2-5e05-4145-86ba-2ac348c6759d/scratchpad/shots/';
require('fs').mkdirSync(OUT, { recursive: true });
const ok = [], bad = [];
const say = (good, msg) => { (good ? ok : bad).push(msg); console.log((good ? '  OK  ' : ' БЕДА ') + msg); };

module.exports = async page => {
  await page.size(1440, 900);

  // 1. Главная грузится, картинки целы
  await page.goto(BASE + '#home', 2600);
  const home = await page.eval(`
    const imgs=[...document.querySelectorAll('.view:not([hidden]) img')];
    return {n:imgs.length, broken:imgs.filter(i=>i.currentSrc&&i.complete&&i.naturalWidth===0).map(i=>i.getAttribute('src')),
            title:document.title, hero:document.querySelector('.hero__bag.is-on')?.currentSrc||''};`);
  say(home.broken.length === 0, `главная: картинок ${home.n}, битых ${home.broken.length} ${home.broken.slice(0,3).join(' ')}`);

  // 2. Лента: ждём смены кадра, проверяем что меняется и имя совпадает с картинкой
  const reel = [];
  for (let i = 0; i < 6; i++) {
    await page.wait(1000);
    reel.push(await page.eval(`
      const on=[...document.querySelectorAll('.hero__bag')].find(i=>getComputedStyle(i).opacity>0.9);
      const H=window.SITE.HERO, i=+document.querySelector('.hero__count b').textContent-1;
      return {n:document.querySelector('.hero__count b').textContent, id:H[i],
              name:document.querySelector('.hero__now-model').textContent,
              src:(on&&on.currentSrc||'').split('/').pop()};`));
  }
  const uniq = new Set(reel.map(r => r.n));
  say(uniq.size >= 4, `лента: за 6 с сменилось кадров ${uniq.size} — ${reel.map(r => r.n + ':' + r.name).join(' ')}`);
  const mism = reel.filter(r => r.src && r.id && !r.src.startsWith(r.id));
  say(mism.length === 0, `лента: имя и фото совпадают (несовпадений ${mism.length}${mism.length ? ': ' + mism.map(m => m.name + '/' + m.src).join(', ') : ''})`);
  await page.shot(OUT + '01-home.jpg');

  // 3. Клик по карточке сумки -> страница товара
  await page.eval(`document.querySelector('[data-grid="all"]').scrollIntoView({block:'center'});`);
  await page.wait(900);
  await page.clickSel('[data-grid="all"] .card__link');
  await page.wait(1400);
  const prod = await page.eval(`
    const v=document.querySelector('.view[data-view="product"]');
    const imgs=[...document.querySelectorAll('.view:not([hidden]) img')];
    return {open:!!v&&!v.hidden, hash:location.hash, h1:document.querySelector('.view:not([hidden]) h1')?.textContent||'',
            broken:imgs.filter(i=>i.currentSrc&&i.complete&&i.naturalWidth===0).length, dots:document.querySelectorAll('.view:not([hidden]) .dot').length};`);
  say(prod.open && prod.broken === 0, `карточка открылась: ${prod.hash} «${prod.h1.trim().slice(0,40)}», битых ${prod.broken}, кружков цвета ${prod.dots}`);
  await page.shot(OUT + '02-product.jpg');

  // 4. Клик по кружку цвета -> перекраска
  if (prod.dots > 1) {
    const before = await page.eval(`return document.querySelector('.view:not([hidden]) .card__color, .view:not([hidden]) [class*=color]')?.textContent||''`);
    await page.clickSel('.view:not([hidden]) .dot:nth-of-type(2)');
    await page.wait(1200);
    const after = await page.eval(`
      const c=document.querySelector('#pdp-cv');
      return {canvas:!!c, w:c?c.width:0, color:document.querySelector('.view:not([hidden]) [class*=color]')?.textContent||''};`);
    say(after.canvas && after.w > 0, `смена цвета: холст перекраски ${after.w}px, подпись «${after.color.trim()}»`);
    await page.shot(OUT + '03-color.jpg');
  }

  // 5. Переходы по меню
  for (const [hash, label] of [['#catalogue', 'каталог'], ['#travel-bags', 'дорожные'], ['#backpacks', 'рюкзаки'], ['#messenger-bags', 'мессенджеры'], ['#about', 'about us'], ['#terms', 'terms']]) {
    await page.goto(BASE + hash, 1600);
    const r = await page.eval(`
      const v=[...document.querySelectorAll('.view')].find(x=>!x.hidden);
      const imgs=[...v.querySelectorAll('img')];
      return {view:v?.dataset.view, h1:(v.querySelector('h1')?.textContent||'').trim().slice(0,45),
              broken:imgs.filter(i=>i.currentSrc&&i.complete&&i.naturalWidth===0).length, imgs:imgs.length};`);
    say(r.broken === 0, `${label}: вид ${r.view}, картинок ${r.imgs}, битых ${r.broken} — «${r.h1}»`);
  }
  await page.shot(OUT + '04-about.jpg');

  // 6. Логотип возвращает на главную
  await page.goto(BASE + '#catalogue', 1500);
  await page.clickSel('.hdr__logo');
  await page.wait(1200);
  const back = await page.eval(`return {hash:location.hash, view:[...document.querySelectorAll('.view')].find(x=>!x.hidden)?.dataset.view};`);
  say(back.view === 'home', `клик по логотипу вернул на ${back.view} (${back.hash})`);

  // 7. Форма контакта открывается
  await page.goto(BASE + '#home', 1500);
  await page.eval('window.scrollTo(0,0)'); await page.wait(400); await page.clickSel('.hdr__contact');
  await page.wait(900);
  const pop = await page.eval(`const d=document.querySelector('#contact'); return {open:!!d&&!d.hidden, topics:document.querySelectorAll('.topic').length};`);
  say(pop.open, `форма «Contact us» открылась, тем ${pop.topics}`);
  await page.shot(OUT + '05-contact.jpg');

  // 8. Телефон
  await page.size(390, 844);
  await page.goto(BASE + '#home', 2200);
  const mob = await page.eval(`
    const imgs=[...document.querySelectorAll('.view:not([hidden]) img')];
    return {iw:innerWidth, overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
            broken:imgs.filter(i=>i.currentSrc&&i.complete&&i.naturalWidth===0).length,
            src:(document.querySelector('.hero__bag.is-on')?.currentSrc||'').split('/').slice(-2).join('/')};`);
  say(mob.overflow <= 1 && mob.broken === 0 && mob.src.startsWith("m/"), `телефон: innerWidth ${mob.iw}, вылет ${mob.overflow}px, битых ${mob.broken}, герой ${mob.src}`);
  await page.shot(OUT + '06-mobile.jpg');

  await page.goto(BASE + '#about', 2000);
  const mobAbout = await page.eval(`return {overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth, imgs:document.querySelectorAll('.view:not([hidden]) img').length};`);
  say(mobAbout.overflow <= 1, `телефон, About us: вылет ${mobAbout.overflow}px, фото ${mobAbout.imgs}`);
  await page.shot(OUT + '07-mobile-about.jpg');

  const errs = page.errors().concat(page.logs());
  say(errs.length === 0, `ошибок в консоли: ${errs.length}${errs.length ? ' — ' + errs.slice(0, 3).join(' | ') : ''}`);

  console.log('\nИТОГО: прошло ' + ok.length + ', провалено ' + bad.length);
  if (bad.length) console.log(bad.map(b => '  - ' + b).join('\n'));
};
