// Проверка задачи 7: основной и дополнительный цвет должны работать на каждой сумке.
const BASE = 'http://localhost:8765/';
const OUT = require('path').join(process.env.SHOTS || require('os').tmpdir(), '/').replace(/\\/g, '/');
require('fs').mkdirSync(OUT, { recursive: true });

module.exports = async page => {
  await page.size(1440, 900);
  await page.open(BASE);
  const [part, parts] = (process.env.PART || '0/1').split('/').map(Number);
  const models = (await page.eval(`return window.SITE.MODELS.map(m => m.id);`)).filter((_, i) => i % parts === part);
  let ok = 0, bad = [];
  for (const id of models) {
    await page.open(BASE + 'bag-' + id);
    // берём цвета, которых точно нет у фото: корпус тёмно-зелёный, отделка карамель
    const res = await page.eval(`
      const pick = (name, val) => { const el=[...document.querySelectorAll('input[name='+name+']')].find(i=>i.value===val); if(el){el.click(); return true;} return false; };
      const a = pick('main','green'), b = pick('second','caramel');
      return {a,b};`);
    // ждём перекраску, а не фиксированную паузу
    for (const t = Date.now(); Date.now() - t < 5000;) { await page.wait(100); if (await page.eval(`const c=document.querySelector('#pdp-cv');return !!c&&!c.hidden&&c.width>0&&document.querySelector('#v-second').textContent==='Caramel'`)) break; }
    const st = await page.eval(`
      const cv=document.querySelector('#pdp-cv');
      return {shown: !!cv && !cv.hidden, w: cv?cv.width:0,
              main: (document.querySelector('#v-main')||{}).textContent,
              second: (document.querySelector('#v-second')||{}).textContent};`);
    if (res.a && res.b && st.second === 'Caramel') { ok++; console.log('  OK  ' + id.padEnd(12) + st.main + ' + ' + st.second + ', холст ' + (st.shown ? st.w : "нет (родное фото)")); }
    else { bad.push(id); console.log(' БЕДА ' + id.padEnd(12) + JSON.stringify(st) + ' ' + JSON.stringify(res)); }
  }
  await page.open(BASE + 'bag-bison');
  await page.eval(`
    [...document.querySelectorAll('input[name=main]')].find(i=>i.value==='green').click();
    [...document.querySelectorAll('input[name=second]')].find(i=>i.value==='caramel').click();`);
  await page.wait(2600);
  await page.shot(OUT + 'colours-bison.jpg');
  console.log('\nИТОГО по цветам: прошло ' + ok + ' из ' + models.length + (bad.length ? ', не прошло: ' + bad.join(', ') : ''));
};
