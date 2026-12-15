// Проверка задачи 7: основной и дополнительный цвет должны работать на каждой сумке.
const BASE = 'http://localhost:8765/index.html';
const OUT = 'C:/Users/alexbashevnik/AppData/Local/Temp/claude/3cbd6531112fd0df/5f41baa2-5e05-4145-86ba-2ac348c6759d/scratchpad/shots/';
require('fs').mkdirSync(OUT, { recursive: true });

module.exports = async page => {
  await page.size(1440, 900);
  await page.goto(BASE + '#home', 2200);
  const models = await page.eval(`return window.SITE.MODELS.map(m => m.id);`);
  let ok = 0, bad = [];
  for (const id of models) {
    await page.goto(BASE + '#bag-' + id, 2600);
    // берём цвета, которых точно нет у фото: корпус тёмно-зелёный, отделка карамель
    const res = await page.eval(`
      const pick = (name, val) => { const el=[...document.querySelectorAll('input[name='+name+']')].find(i=>i.value===val); if(el){el.click(); return true;} return false; };
      const a = pick('main','green'), b = pick('second','caramel');
      return {a,b};`);
    await page.wait(2600);
    const st = await page.eval(`
      const cv=document.querySelector('#pdp-cv');
      return {shown: !!cv && !cv.hidden, w: cv?cv.width:0,
              main: (document.querySelector('#v-main')||{}).textContent,
              second: (document.querySelector('#v-second')||{}).textContent};`);
    if (res.a && res.b && st.second === 'Caramel') { ok++; console.log('  OK  ' + id.padEnd(12) + st.main + ' + ' + st.second + ', холст ' + (st.shown ? st.w : "нет (родное фото)")); }
    else { bad.push(id); console.log(' БЕДА ' + id.padEnd(12) + JSON.stringify(st) + ' ' + JSON.stringify(res)); }
  }
  await page.goto(BASE + '#bag-bison', 2600);
  await page.eval(`
    [...document.querySelectorAll('input[name=main]')].find(i=>i.value==='green').click();
    [...document.querySelectorAll('input[name=second]')].find(i=>i.value==='caramel').click();`);
  await page.wait(2600);
  await page.shot(OUT + 'colours-bison.jpg');
  console.log('\nИТОГО по цветам: прошло ' + ok + ' из ' + models.length + (bad.length ? ', не прошло: ' + bad.join(', ') : ''));
};
