// Собирает сайт: src/ (шаблоны и тексты) + concept/data.js → HTML в concept/. Запуск: node tools/build-index.js
//   src/layout.html      — шапка, подвал, окна: общее для всех страниц
//   src/pages/*.html     — содержимое страниц, только своё у каждой
//   src/i18n/<язык>.txt  — все тексты: «ключ = текст». en.txt — дословно из ТЗ, остальные — перевод тех же ключей
//   tools/render.js      — карточки и страницы сумок из data.js
// На выходе: английский в корне (/backpacks), остальные языки в папках (/it/backpacks), hreflang в каждой странице
// и в sitemap.xml, concept/lang/<язык>.js — перевод строк для скриптов. Всё это руками не править.
//
// В шаблонах: {{ключ}} — текст; {{ключ|href="…"}} — текст, где [скобки] становятся ссылкой; {{@root}} — путь к корню сайта.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), SRC = path.join(root, 'src');
const dir = process.env.CONCEPT_DIR ? path.resolve(process.env.CONCEPT_DIR) : path.join(root, 'concept'); // CONCEPT_DIR — проверочная копия сайта (tools/serve-pay.js)
const SITE = (process.env.SITE_URL || 'https://ab-and-sons.com/').replace(/\/?$/, '/');
const read = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const fail = m => { throw new Error(m); };

// Новый язык: добавить строку сюда, положить src/i18n/<код>.txt и дописать страны в LANG_OF в concept/geo.js
const LANGS = {
  en: ['English', 'en_GB'], de: ['Deutsch', 'de_DE'], fr: ['Français', 'fr_FR'], nl: ['Nederlands', 'nl_NL'], it: ['Italiano', 'it_IT'], el: ['Ελληνικά', 'el_GR'],
  es: ['Español', 'es_ES'], pt: ['Português', 'pt_PT'], fi: ['Suomi', 'fi_FI'], et: ['Eesti', 'et_EE'], lv: ['Latviešu', 'lv_LV'], lt: ['Lietuvių', 'lt_LT'],
  sk: ['Slovenčina', 'sk_SK'], sl: ['Slovenščina', 'sl_SI'], hr: ['Hrvatski', 'hr_HR'], bg: ['Български', 'bg_BG'], pl: ['Polski', 'pl_PL'], cs: ['Čeština', 'cs_CZ'],
  hu: ['Magyar', 'hu_HU'], ro: ['Română', 'ro_RO'], sv: ['Svenska', 'sv_SE'], da: ['Dansk', 'da_DK'], nb: ['Norsk', 'nb_NO'], is: ['Íslenska', 'is_IS'],
};
// в Hanken Grotesk нет греческих и русских букв: этим языкам — Manrope (см. site.css)
const FONT = l => l === 'el' || l === 'bg' ? 'Manrope' : 'Hanken+Grotesk';

// ---- данные каталога: data.js написан для браузера, исполняем его с подставным window ----
const win = {};
new Function('window', read(path.join(dir, 'data.js')))(win);
const S = win.SITE, { MODELS, HIDDEN, CATS, PALETTE } = S;
if (!S.CHECKOUT_URL) fail('в data.js пуст CHECKOUT_URL: без сервера оплаты корзина не работает');

// ---- тексты ----
const load = l => Object.fromEntries(read(path.join(SRC, 'i18n', l + '.txt')).split('\n').filter(x => x.trim() && x[0] !== '#').map(x => { const i = x.indexOf(' = '); return i > 0 ? [x.slice(0, i), x.slice(i + 3).trim()] : fail(`${l}.txt: строка без « = »: ${x.slice(0, 60)}`); }));
const TXT = Object.fromEntries(Object.keys(LANGS).map(l => [l, load(l)]));
const EN = TXT.en, KEY = {};
for (const [k, v] of Object.entries(EN)) if (!(v in KEY)) KEY[v] = k; // английская строка → ключ
const vars = s => (s.match(/\{\w+\}/g) || []).sort().join(), brackets = s => (s.match(/\[[^\]]+\]/g) || []).length;
for (const l of Object.keys(LANGS)) {
  const miss = Object.keys(EN).filter(k => !TXT[l][k]), extra = Object.keys(TXT[l]).filter(k => !EN[k]);
  if (miss.length || extra.length) fail(`${l}.txt: нет ключей ${miss.slice(0, 20).join(', ') || '—'} (${miss.length}); лишние ${extra.slice(0, 20).join(', ') || '—'}`);
  for (const k of Object.keys(EN)) {
    if (vars(EN[k]) !== vars(TXT[l][k]) && !k.startsWith('meta.bag.')) fail(`${l}.txt: ${k}: не совпадают подстановки {…}`);
    if (brackets(EN[k]) !== brackets(TXT[l][k])) fail(`${l}.txt: ${k}: не совпадает число [ссылок]`);
  }
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const put = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v && k in v ? v[k] : m);
const slug = s => s.toLowerCase().replace(/\W+/g, '-');

// Строки, которые нужны скриптам: t('…') в коде и названия из data.js
const CLIENT = ['core', 'home', 'product', 'cart', 'checkout'];
const inCode = new Set(CLIENT.flatMap(f => [...read(path.join(dir, f + '.js')).matchAll(/\bt\((['"])((?:\\.|(?!\1).)*)\1/g)].map(m => m[2].replace(/\\(['"])/g, '$1'))).filter(s => s !== 'All ')); // «All » + раздел — ниже
for (const c of Object.values(CATS)) inCode.add('All ' + c.name.toLowerCase());
for (const m of MODELS.concat(HIDDEN)) [m.type, m.leather, m.lead, m.extra && m.extra.label, ...m.sizes.flatMap(s => [s.label, s.dims])].forEach(s => s && inCode.add(s));
PALETTE.forEach(p => inCode.add(p.n));
const plain = s => !/[A-Za-z]{3}/.test(s.replace(/\{\w+\}/g, '')); // «48 × 27 × 27 cm · 3 kg» одинаково на всех языках
for (const s of inCode) if (!plain(s) && !KEY[s]) fail(`нет в en.txt строки из скриптов: «${s}»`);

// ---- страницы ----
const PAY_PAGES = ['cart', 'thank-you', 'payment-cancelled'];
const LEGAL = ['privacy', 'terms', 'cookies', 'impressum'];
const HERO = 'img/bison-chocolate.webp';
const pages = ['home', 'catalogue', 'travel-bags', 'backpacks', 'messenger-bags', 'about', ...LEGAL, ...PAY_PAGES]
  .map(id => ({ id, path: id === 'home' ? '' : id, image: HERO, hidden: PAY_PAGES.includes(id) }))
  .concat(MODELS.concat(HIDDEN).map(m => ({ id: 'bag-' + m.id, path: 'bag-' + m.id, model: m, image: `img/${m.colors[0]}.webp`, hidden: !!m.test })));
const known = new Set(pages.map(p => p.path || './'));
const layout = read(path.join(SRC, 'layout.html')), body = {};
for (const p of pages) if (!p.model) body[p.id] = read(path.join(SRC, 'pages', p.id + '.html'));

const ver = {};
const v = f => f + '?v=' + (ver[f] = ver[f] || crypto.createHash('md5').update(fs.readFileSync(path.join(dir, f))).digest('hex').slice(0, 8)); // версия в адресе: новый HTML не возьмёт старый скрипт из кэша
const urlOf = (l, p) => SITE + (l === 'en' ? '' : l + '/') + p.path;

function jsonLd(l, p, title, desc, T) {
  const org = { '@type': 'Organization', name: 'A.B. & Sons Leather', url: SITE, logo: SITE + 'img/brand/patch.webp' };
  if (p.id === 'home') return [{ '@context': 'https://schema.org', ...org }, { '@context': 'https://schema.org', '@type': 'WebSite', name: 'A.B. & Sons Leather', url: urlOf(l, p), inLanguage: l }];
  if (p.model && !p.hidden) return [{
    '@context': 'https://schema.org', '@type': 'Product', name: `${p.model.name} ${T(p.model.type)}`, description: desc,
    image: SITE + p.image, brand: { '@type': 'Brand', name: 'A.B. & Sons' }, material: T(p.model.leather),
    offers: { '@type': 'Offer', url: urlOf(l, p), priceCurrency: 'EUR', price: String(R.eurOf(p.model.price)) },
  }];
  return [];
}

// служебные подписи в подвале: переключатель двух шапок и пометка «Site concept», только на английской версии
const DEV = '<span class="foot__test">Header for A/B test: <button type="button" data-hdr-set="menu">A · Menu</button> <button type="button" data-hdr-set="classic">B · Classic</button></span><span>Site concept · working brand name</span>';
let R; // разметка карточек на текущем языке
const report = [];
for (const l of Object.keys(LANGS)) {
  const D = TXT[l], up = l === 'en' ? '' : '../', out = path.join(dir, l === 'en' ? '' : l);
  if (up) { fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out); }
  const low = s => l === 'de' ? s : s.toLowerCase(), soft = s => l === 'en' ? s.toLowerCase() : l === 'de' ? s : s[0].toLowerCase() + s.slice(1);
  const raw = (s, x) => put(plain(s) && !KEY[s] ? s : D[KEY[s] || fail(`нет в en.txt: «${s}»`)], x);
  const T = (s, x) => esc(raw(s, x));
  const text = (html, extra) => html.replace(/\{\{([^}|]+)((?:\|[^}]*)?)\}\}/g, (m, k, a) => {
    if (k[0] === '@') return k.slice(1) in extra ? extra[k.slice(1)] : fail('неизвестная вставка ' + m);
    if (!(k in D)) fail('нет текста ' + k);
    const links = a ? a.slice(1).split('|') : []; let i = 0;
    const s = esc(D[k]);
    return links.length ? s.replace(/\[([^\]]+)\]/g, (_, x) => `<a ${links[i++]}>${x}</a>`) : s;
  });
  R = require('./render.js')(S, { T, low, soft, root: up });
  // перевод для скриптов
  if (l !== 'en') {
    fs.mkdirSync(path.join(dir, 'lang'), { recursive: true });
    const dict = Object.fromEntries([...inCode].filter(s => KEY[s]).map(s => [s, D[KEY[s]]]).filter(([a, b]) => a !== b));
    fs.writeFileSync(path.join(dir, 'lang', l + '.js'), `window.L10N = ${JSON.stringify(dict, null, 1)};\n`);
    delete ver[`lang/${l}.js`];
  }
  const wa = 'https://wa.me/380961476875?text=' + encodeURIComponent(raw('Hello! I would like to ask about your leather bags.'));

  for (const p of pages) {
    const m = p.model, cat = m && CATS[m.cat];
    const x = m && { name: m.name, type: soft(raw(m.type)), made: D['made.' + slug(m.type)], leather: raw(m.leather), lead: raw(m.lead) };
    const title = m ? put(D['meta.bag.title'], x) : D[`meta.${p.id}.title`], desc = m ? put(D['meta.bag.desc'], x) : D[`meta.${p.id}.desc`];
    const extra = { root: up, wa };
    for (const c of ['all', 'travel', 'backpack', 'messenger']) { extra['grid:' + c] = () => R.grid(c); extra['tiles:' + c] = () => R.tiles(c); }
    const ins = new Proxy(extra, { get: (o, k) => typeof o[k] === 'function' ? o[k]() : o[k] });
    let main;
    if (m) {
      const faq = (text(body[cat.route], ins).match(/<details[\s\S]*?<\/details>/g) || []).slice(0, 3).map(d => d.replace('<details open>', '<details>')).join('\n          ');
      main = R.product(m, faq);
    } else main = text(body[p.id], ins);
    main = main.replace(/<span data-lei="(\d+)"><\/span>/g, (_, n) => `<span data-lei="${n}">${R.eurOf(+n)}\u00A0€</span>`);

    // языковые версии: hreflang в голове страницы, ссылки — в меню и подвале
    const alt = Object.keys(LANGS).map(k => [k, up + (k === 'en' ? '' : k + '/') + p.path || './']);
    ins.langs = alt.map(([k, h]) => `<a href="${h}" lang="${k}" hreflang="${k}" data-lang="${k}"${k === l ? ' aria-current="true"' : ''}>${LANGS[k][0]}</a>`).join('');
    ins.lang = l.toUpperCase(); ins.font = FONT(l);
    ins.trap = '<input name="trap" tabindex="-1" autocomplete="off" aria-hidden="true" hidden>'; // приманка для роботов
    ins.dev = l === 'en' ? DEV : '';
    const url = urlOf(l, p);
    ins.head = [
      `<title>${esc(title)}</title>`,
      `<meta name="description" content="${esc(desc)}">`,
      ...(p.hidden ? ['<meta name="robots" content="noindex">', '<meta name="referrer" content="no-referrer">'] : [
        `<link rel="canonical" href="${url}">`,
        ...Object.keys(LANGS).map(k => `<link rel="alternate" hreflang="${k}" href="${urlOf(k, p)}">`),
        `<link rel="alternate" hreflang="x-default" href="${urlOf('en', p)}">`,
      ]),
      `<meta property="og:site_name" content="A.B. &amp; Sons Leather">`,
      `<meta property="og:type" content="${m ? 'product' : 'website'}">`,
      `<meta property="og:locale" content="${LANGS[l][1]}">`,
      `<meta property="og:title" content="${esc(title)}">`,
      `<meta property="og:description" content="${esc(desc)}">`,
      `<meta property="og:url" content="${url}">`,
      `<meta property="og:image" content="${SITE + p.image}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      ...(p.id === 'home' ? [`<link rel="preload" as="image" href="${up}${HERO}" imagesrcset="${up}img/m/bison-chocolate.webp 800w, ${up}${HERO} 1600w" imagesizes="(max-width: 760px) 100vw, 60vw" fetchpriority="high">`] : []),
      ...jsonLd(l, p, title, desc, raw).map(o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`),
    ].join('\n');
    const js = ['data', 'rates', 'pricing', ...(l === 'en' ? [] : ['lang/' + l]), 'core', 'cart', ...(p.id === 'home' ? ['home'] : []), ...(m ? ['bbox', 'spots', 'recolor', 'product'] : []), ...(p.id === 'cart' || p.id === 'thank-you' ? ['checkout'] : [])];
    ins.scripts = js.map(f => `<script src="${up}${v(f + '.js')}"></script>`).join('\n');
    ins.geo = up + v('geo.js'); ins.css = up + v('site.css'); ins.main = main.trim();
    ins.solid = p.id === 'home' ? '' : ' is-solid';
    const nav = m ? cat.route : p.id;
    const html = `<!doctype html>\n<html lang="${l}" data-hdr="classic" data-root="${up}" data-page="${p.path}" data-langs="${Object.keys(LANGS).join(' ')}">\n`
      + text(layout, ins).trim().replace(new RegExp(`<a [^>]*data-nav="${nav}"`, 'g'), '$& aria-current="page"') + '\n</html>\n';

    const name = p.path ? p.path + '.html' : 'index.html', where = (up ? l + '/' : '') + name;
    if (/\{\{|undefined|\[object/.test(html)) fail(`${where}: в странице остался мусор: ${html.match(/.{40}(\{\{|undefined|\[object).{40}/)}`);
    if ((html.match(/<h1[\s>]/g) || []).length !== 1) fail(`${where}: должен быть ровно один h1`);
    if ((html.match(/<main[\s>]/g) || []).length !== 1) fail(`${where}: должен быть ровно один main`);
    if (/<!--/.test(html)) fail(`${where}: служебный комментарий в готовой странице`);
    if (/href="#/.test(html)) fail(`${where}: ссылка с решёткой`);
    for (const [, u] of html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)) if (!/^(https?:|mailto:|tel:)/.test(u) && !known.has(u.split('?')[0]) && !alt.some(a => a[1] === u)) fail(`${where}: ссылка в никуда ${u}`);
    for (const [, u] of html.matchAll(/(?:src|data-src|data-video)="([^"]+)"/g)) if (!/^https?:/.test(u) && u !== 'cut' && process.env.CONCEPT_DIR === undefined && !fs.existsSync(path.join(out, u.split('?')[0]))) fail(`${where}: нет файла ${u}`);
    fs.writeFileSync(path.join(out, name), html);
    if (!p.hidden) report.push([where, title.length, desc.length, html.length]);
  }
}

const today = new Date().toISOString().slice(0, 10), open = pages.filter(p => !p.hidden);
fs.writeFileSync(path.join(dir, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
  + Object.keys(LANGS).flatMap(l => open.map(p => `  <url><loc>${urlOf(l, p)}</loc><lastmod>${today}</lastmod>${[...Object.keys(LANGS), 'x-default'].map(k => `<xhtml:link rel="alternate" hreflang="${k}" href="${urlOf(k === 'x-default' ? 'en' : k, p)}"/>`).join('')}</url>`)).join('\n') + '\n</urlset>\n');
fs.writeFileSync(path.join(dir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
console.log(`страниц: ${pages.length} × ${Object.keys(LANGS).length} языков, в поиск идут ${report.length}; средний размер ${Math.round(report.reduce((a, r) => a + r[3], 0) / report.length / 1024)} КБ; адрес ${SITE}`);
if (process.argv.includes('--long')) for (const r of report) if (r[1] > 65 || r[2] > 165) console.log(`  длина: ${r[0]} title ${r[1]}, description ${r[2]}`);
