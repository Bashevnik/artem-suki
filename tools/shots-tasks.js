// Скриншоты по правкам из листа «Таски Саня»: каталог без списка товаров и страница товара.
const BASE = 'http://localhost:8765/index.html';
const OUT = 'C:/Users/alexbashevnik/AppData/Local/Temp/claude/s/017142149157/scratchpad/shots/';
require('fs').mkdirSync(OUT, { recursive: true });

module.exports = async page => {
  await page.size(1440, 900);

  await page.goto(BASE + '#catalogue', 2600);
  await page.eval(`document.querySelector('#cat-cats').scrollIntoView({block:'start'})`);
  await page.wait(1200);
  await page.shot(OUT + 'cat-tiles.jpg');
  await page.eval(`document.querySelector('.catban').scrollIntoView({block:'center'})`);
  await page.wait(1200);
  await page.shot(OUT + 'cat-banner.jpg');

  await page.goto(BASE + '#bag-bison', 2800);
  await page.shot(OUT + 'pdp-top.jpg');
  // шаг кожи и цвета
  await page.eval(`document.querySelector('.lts').closest('fieldset').scrollIntoView({block:'start'})`);
  await page.wait(1200);
  await page.shot(OUT + 'pdp-leather-colours.jpg');
  // выбираем доп. цвет и ждём перекраску
  const picked = await page.eval(`
    const sw=[...document.querySelectorAll('input[name=second]')];
    const el=sw[6]; if(!el) return null; el.click();
    const m=[...document.querySelectorAll('input[name=main]')]; if(m[3]) m[3].click();
    return {second:el.value, main:(m[3]||{}).value};`);
  await page.wait(2500);
  await page.eval(`document.querySelector('#pdp-stage').scrollIntoView({block:'center'})`);
  await page.wait(900);
  await page.shot(OUT + 'pdp-recolour.jpg');
  const state = await page.eval(`
    const cv=document.querySelector('#pdp-cv');
    return {canvasShown:cv&&!cv.hidden, w:cv?cv.width:0,
            main:document.querySelector('#v-main').textContent, second:document.querySelector('#v-second').textContent,
            note:(document.querySelector('#pdp-note')||{}).textContent||''};`);
  console.log('выбрано:', JSON.stringify(picked), '| состояние:', JSON.stringify(state));

  await page.eval(`document.querySelector('#pdp-faq').scrollIntoView({block:'start'})`);
  await page.wait(1200);
  await page.shot(OUT + 'pdp-faq.jpg');
  const faq = await page.eval(`return {n:document.querySelectorAll('#pdp-faq details').length,
    q:[...document.querySelectorAll('#pdp-faq summary')].map(s=>s.textContent.slice(0,60))};`);
  console.log('FAQ товара:', faq.n, 'вопросов');
  faq.q.forEach(q => console.log('   -', q));
  const steps = await page.eval(`return [...document.querySelectorAll('.opt__title')].map(e=>e.textContent.trim());`);
  console.log('шаги сборки:', steps.join(' | '));
};
