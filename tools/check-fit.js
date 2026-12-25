// Помещаются ли переводы: шапка не налезает на логотип, текст не вылезает из кнопок и полей. Все языки, пять ширин.
const BASE = process.env.BASE || 'http://localhost:8765/', path = require('path');
const [part, parts] = (process.env.PART || '0/1').split('/').map(Number);
module.exports = async page => {
  let bad = 0, n = 0;
  for (const l of ' de fr nl it el es pt fi et lv lt sk sl hr bg pl cs hu ro sv da nb is'.split(' ').map(x => x && x + '/').filter((_, i) => i % parts === part)) for (const p of ['', 'bag-sheffield', 'cart', 'catalogue']) {
    await page.size(1440, 900); await page.open(BASE + l + p, '!!window.ABS');
    for (const w of [1440, 1280, 1100, 768, 390]) {
      await page.size(w, 850); await page.wait(250); n++;
      const r = await page.eval(`const R=e=>e.getBoundingClientRect(),v=e=>{const b=R(e);return b.width>0&&getComputedStyle(e).visibility!=='hidden'};
        const out=[],nav=document.querySelector('.hdr__nav'),logo=R(document.querySelector('.hdr__logo')),tools=document.querySelector('.hdr__tools');
        const last=nav&&v(nav)?[...nav.children].filter(v).pop():null;if(last&&R(last).right>logo.left+1)out.push('меню на логотипе '+Math.round(R(last).right-logo.left));
        const first=[...tools.children].filter(v)[0];if(first&&R(first).left<logo.right-1)out.push('кнопки на логотипе '+Math.round(logo.right-R(first).left));
        const mid=logo.left+logo.width/2-document.documentElement.clientWidth/2;if(Math.abs(mid)>6)out.push('логотип не по центру '+Math.round(mid));
        if(document.documentElement.scrollWidth>innerWidth+1)out.push('вылет '+(document.documentElement.scrollWidth-innerWidth));
        document.querySelectorAll('a.btn,button,.chip,.hdr__nav>*,label').forEach(e=>{if(v(e)&&e.textContent.trim()&&!e.closest('[hidden]')&&e.scrollWidth>e.clientWidth+2&&e.clientWidth>0&&getComputedStyle(e).display!=='inline')out.push('тесно: '+(e.className||e.tagName)+' «'+e.textContent.trim().slice(0,30)+'» '+e.scrollWidth+'>'+e.clientWidth)});
        return [...new Set(out)].slice(0,6)`);
      if (r.length) { bad++; console.log(` БЕДА /${l}${p} ${w}px: ${r.join('; ')}`); }
    }
  }
  console.log(`ИТОГО вёрстка переводов (часть ${part + 1}): проверено ${n}, с замечаниями ${bad}`);
};
