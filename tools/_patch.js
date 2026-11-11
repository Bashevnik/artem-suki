// Разовая правка: новый блок товара, мультивалютность, правки разметки
const fs = require('fs'), path = require('path');
const C = path.join(__dirname, '..', 'concept');
let s = fs.readFileSync(path.join(C, 'app.js'), 'utf8');
const pdp = fs.readFileSync(path.join(__dirname, '_pdp.js'), 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('miss: ' + a.slice(0, 70)); s = s.split(a).join(b); };

rep("const { RATE, ENGRAVE_EUR, PALETTE, BAGS, MODELS, CATS, META, FONTS, FONTS_CSS, HERO } = window.SITE;",
  "const { RATE, ENGRAVE, PALETTE, BAGS, MODELS, CATS, META, FONTS, FONTS_CSS, SPOTS, LEATHERS, HERO } = window.SITE;");

const a0 = s.indexOf('  const ENGRAVE_LEI'), a1 = s.indexOf('\n', s.indexOf('  const lei = n =>')) + 1;
if (a0 < 0 || a1 <= 0) throw new Error('currency markers');
s = s.slice(0, a0) + `  // Валюта: по региону посетителя (Румыния → леи, остальная Европа → евро), можно переключить в шапке
  const CUR = (() => {
    try { const v = localStorage.getItem('abs-cur'); if (v === 'EUR' || v === 'RON') return v; } catch (e) { /* хранилище недоступно */ }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const langs = (navigator.languages || [navigator.language || '']).join(',');
    return tz === 'Europe/Bucharest' || /(^|,)ro\\b/i.test(langs) ? 'RON' : 'EUR';
  })();
  const group = v => String(Math.round(v)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, '\\u202F');
  const round5 = v => v >= 100 ? Math.round(v / 5) * 5 : Math.round(v);
  const cv = l => CUR === 'RON' ? Math.round(l) : round5(l / RATE); // цена в леях → валюта показа
  const ce = e => CUR === 'RON' ? Math.round(e * RATE) : e;          // цена в евро → валюта показа
  const fmt = v => group(v) + (CUR === 'RON' ? '\\u00A0lei' : '\\u00A0€');
  const lei = l => fmt(cv(l));
  const eur = e => fmt(ce(e));
` + s.slice(a1);

const b0 = s.indexOf('  /* ---------- product page'), b1 = s.indexOf('  /* ---------- router');
if (b0 < 0 || b1 < 0) throw new Error('pdp markers');
s = s.slice(0, b0) + pdp + s.slice(b1);

s = s.split('style="--c:${PAL[BAGS[cid].main].c}"').join('style="--c:${PAL[BAGS[cid].main].c};background-image:url(${PAL[BAGS[cid].main].img});background-size:cover"');

rep(`    if (route.leather) applyFilter($('[data-grid="catalogue"]'), { cat: 'all', leather: route.leather });`,
`    if (route.view === 'catalogue') {
      preLeather = route.leather || null;
      const ln = $('#leather-note');
      ln.hidden = !route.leather;
      if (route.leather) ln.textContent = \`Every bag below can be made in \${LEATHERS.find(l => l[0] === route.leather)[1]} leather: it is preselected on each bag's page.\`;
    }`);

rep(`  go(parse(location.hash), false);`,
`  // цены в статичной разметке и переключатель валюты
  $$('[data-from]').forEach(el => { el.textContent = \`\${el.dataset.n} models · from \${lei(+el.dataset.from)}\`; });
  $$('[data-eur]').forEach(el => { el.textContent = (el.dataset.pre || '') + eur(+el.dataset.eur); });
  $('.hero__now-sub').textContent = \`\${colorName('bison-green')} · \${lei(1200)}\`;
  const curBtn = $('.hdr__cur');
  curBtn.textContent = CUR === 'RON' ? 'Lei' : '€ EUR';
  curBtn.setAttribute('aria-label', \`Currency: \${CUR === 'RON' ? 'Romanian lei' : 'euro'}. Switch to \${CUR === 'RON' ? 'euro' : 'lei'}\`);
  curBtn.addEventListener('click', () => {
    try { localStorage.setItem('abs-cur', CUR === 'RON' ? 'EUR' : 'RON'); } catch (e) { /* без хранилища выбор не запомнится */ }
    location.reload();
  });
  go(parse(location.hash), false);`);
fs.writeFileSync(path.join(C, 'app.js'), s);

let h = fs.readFileSync(path.join(C, 'page.html'), 'utf8');
const hr = (a, b) => { if (!h.includes(a)) throw new Error('html miss: ' + a.slice(0, 70)); h = h.split(a).join(b); };
hr('<span>5 models · from 900 lei</span>', '<span data-from="900" data-n="5">5 models · from 900 lei</span>');
hr('<span>4 models · from 750 lei</span>', '<span data-from="750" data-n="4">4 models · from 750 lei</span>');
hr('<span>6 models · from 500 lei</span>', '<span data-from="500" data-n="6">6 models · from 500 lei</span>');
hr('Handmade to order<br>Laser engraving +10 €', 'Handmade to order<br>Laser engraving <span data-eur="10" data-pre="from ">from 10 €</span>');
hr('Laser engraving +10 €.</p>', 'Laser engraving <span data-eur="10" data-pre="from ">from 10 €</span>.</p>');
hr('<button class="hide-sm" type="button">Search</button>', '<button class="hdr__cur" type="button">€ EUR</button>\n      <button class="hide-sm" type="button">Search</button>');
const lg = h.indexOf('<div class="chips__group" role="group" aria-label="Leather">');
if (lg < 0) throw new Error('leather chips');
h = h.slice(0, lg) + h.slice(h.indexOf('</div>', lg) + 6);
hr('<div class="grid" data-grid="catalogue"></div>', '<p class="note" id="leather-note" hidden></p>\n    <div class="grid" data-grid="catalogue"></div>');
fs.writeFileSync(path.join(C, 'page.html'), h);
console.log('patched');
