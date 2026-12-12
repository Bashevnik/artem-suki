// Проверка новой шапки: меню в строку на десктопе, выпадающая витрина, бургер на узких экранах.
const BASE = 'http://localhost:8765/index.html';
const OUT = 'C:/Users/ALEXBA~1/AppData/Local/Temp/claude/3cbd6531112fd0df/5f41baa2-5e05-4145-86ba-2ac348c6759d/scratchpad/shots/';
require('fs').mkdirSync(OUT, { recursive: true });
const say = (g, m) => console.log((g ? '  OK  ' : ' БЕДА ') + m);

module.exports = async page => {
  for (const [w, h, tag] of [[1440, 900, 'desk'], [1280, 800, 'lap'], [1100, 760, 'small'], [390, 844, 'phone']]) {
    await page.size(w, h);
    await page.goto(BASE + '#home', 2400);
    const st = await page.eval(`
      const nav=document.querySelector('.hdr__nav'), b=document.querySelector('.hdr__menu');
      const vis=e=>e&&getComputedStyle(e).display!=='none';
      return {nav:vis(nav), burger:vis(b), hdr:document.documentElement.dataset.hdr,
              navW:nav?nav.getBoundingClientRect().width:0,
              overlap:(()=>{const n=nav&&nav.getBoundingClientRect(),l=document.querySelector('.hdr__logo').getBoundingClientRect(),t=document.querySelector('.hdr__tools').getBoundingClientRect();
                return n? (n.right>l.left+1)|| (l.right>t.left+1) : (l.right>t.left+1);})()};`);
    say(tag === 'desk' || tag === 'lap' ? st.nav && !st.burger : !st.nav && st.burger,
        `${tag} ${w}px: меню в строку ${st.nav}, бургер ${st.burger}, вариант ${st.hdr}`);
    say(!st.overlap, `${tag}: шапка не налезает сама на себя`);
    await page.shot(OUT + 'menu-' + tag + '.jpg');
  }
  // выпадающая витрина
  await page.size(1440, 900);
  await page.goto(BASE + '#home', 2400);
  const box = await page.eval(`const a=document.querySelector('.hdr__nav a[data-dd="travel"]');const r=a.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};`);
  await page.hover(box.x, box.y);
  await page.wait(900);
  const dd = await page.eval(`
    const d=document.querySelector('#dd');
    return {open:!d.hidden, cards:d.querySelectorAll('.dd__card').length,
            names:[...d.querySelectorAll('.dd__n span:first-child')].map(s=>s.textContent),
            imgs:[...d.querySelectorAll('.dd__pic img')].filter(i=>i.complete&&i.naturalWidth===0).length,
            bottom:Math.round(d.getBoundingClientRect().bottom)};`);
  say(dd.open && dd.cards > 0 && dd.imgs === 0, `витрина Travel Bags: ${dd.cards} моделей (${dd.names.join(', ')}), битых картинок ${dd.imgs}, низ ${dd.bottom}px`);
  await page.shot(OUT + 'menu-dd.jpg');
  // уходим мышью — панель закрывается
  await page.hover(700, 700);
  await page.wait(700);
  const closed = await page.eval(`return document.querySelector('#dd').hidden;`);
  say(closed, 'панель закрывается, когда мышь ушла');
  const errs = [...page.errors(), ...page.logs()];
  say(errs.length === 0, 'ошибок в консоли: ' + errs.length + ' ' + errs.slice(0, 3).join(' | '));
};
