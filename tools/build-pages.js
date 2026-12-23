// Собирает из concept/page.html настоящие страницы сайта: у каждой свой файл, <title>, description,
// canonical, Open Graph и ровно один <h1> прямо в HTML (не после работы скриптов).
//   index.html, catalogue.html, travel-bags.html, backpacks.html, messenger-bags.html, about.html,
//   privacy.html, terms.html, cookies.html, impressum.html, bag-<id>.html (по странице на модель),
//   sitemap.xml, robots.txt.
// Остальные виды страницы кладутся пустыми заготовками, а их разметка лежит в <script type="text/html">
// и подставляется до запуска app.js: роутер и вёрстка работают как раньше.
// Домен: SITE_URL=https://example.com/ node tools/build-index.js  (по умолчанию — адрес на GitHub Pages)
const fs = require('fs'), path = require('path');

const SITE = (process.env.SITE_URL || 'https://ab-and-sons.com/').replace(/\/?$/, '/');
const dir = process.env.CONCEPT_DIR ? path.resolve(process.env.CONCEPT_DIR) : path.join(__dirname, '..', 'concept'); // CONCEPT_DIR — проверочная копия сайта (tools/serve-pay.js)

// ---- данные сайта: data.js написан для браузера, исполняем его с подставным window ----
const win = {};
new Function('window', 'document', fs.readFileSync(path.join(dir, 'data.js'), 'utf8'))(win, {});
const { META, MODELS, HIDDEN, CATS, RATE, productMeta, CHECKOUT_URL } = win.SITE;
// Корзина и оплата лежат в page.html между <!--pay--> и <!--/pay-->. Пока CHECKOUT_URL пуст, в сборку они не попадают.
const src = fs.readFileSync(path.join(dir, 'page.html'), 'utf8').replace(/\r\n/g, '\n').replace(/<!--pay-->([\s\S]*?)<!--\/pay-->/g, (_, x) => CHECKOUT_URL ? x : '');
const PAY_PAGES = ['cart', 'thank-you', 'payment-cancelled'];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const round5 = n => Math.round(n / 5) * 5;

// ---- разбор исходника: голова, тело, виды ----
const CUT = '<link rel="stylesheet" href="site.css">';
const cut = src.indexOf(CUT) + CUT.length;
if (cut < CUT.length) throw new Error('не найден site.css в page.html');
const headSrc = src.slice(0, cut).replace(/^<meta charset="utf-8">\n/, ''), bodySrc = src.slice(cut);

const VIEW_RE = /<main class="view[^"]*" data-view="([^"]+)"[^>]*>[\s\S]*?<\/main>/g;
const views = [];
for (let m; (m = VIEW_RE.exec(bodySrc));) views.push({ name: m[1], html: m[0], at: m.index, end: m.index + m[0].length });
if (!views.length) throw new Error('виды не найдены');

// ---- описание страниц ----
const HERO = 'img/bison-chocolate.webp';
const pages = [];
for (const route of ['home', 'catalogue', 'travel-bags', 'backpacks', 'messenger-bags', 'about', 'privacy', 'terms', 'cookies', 'impressum', ...(CHECKOUT_URL ? PAY_PAGES : [])]) {
  const [title, desc] = META[route];
  pages.push({ route, view: route, file: route === 'home' ? 'index.html' : route + '.html', url: route === 'home' ? SITE : SITE + route, title, desc, image: HERO });
}
for (const m of MODELS.concat(HIDDEN)) {
  const [title, desc] = productMeta(m);
  const img = fs.existsSync(path.join(dir, 'img', m.colors[0] + '.webp')) ? 'img/' + m.colors[0] + '.webp' : HERO;
  pages.push({ hidden: !!m.test, route: 'bag-' + m.id, view: 'product', model: m, file: 'bag-' + m.id + '.html', url: SITE + 'bag-' + m.id, title, desc, image: img });
}

// ---- JSON-LD ----
function jsonLd(p) {
  if (p.route === 'home') return [
    { '@context': 'https://schema.org', '@type': 'Organization', name: 'A.B. & Sons Leather', url: SITE, logo: SITE + 'img/brand/patch.webp' },
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'A.B. & Sons Leather', url: SITE },
  ];
  if (p.model) {
    const m = p.model;
    return [{
      '@context': 'https://schema.org', '@type': 'Product', name: `${m.name} ${m.type}`, description: p.desc,
      image: SITE + p.image, brand: { '@type': 'Brand', name: 'A.B. & Sons' }, material: m.leather,
      offers: { '@type': 'Offer', url: p.url, priceCurrency: 'EUR', price: String(round5(m.price / RATE)) },
    }];
  }
  return [];
}

function headFor(p) {
  let h = headSrc;
  h = h.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(p.title)}</title>`);
  h = h.replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(p.desc)}">`);
  // картинку первого экрана главной предзагружаем только на главной
  if (p.route !== 'home') h = h.replace(/<link rel="preload" as="image"[^>]*>\n?/, '');
  const tags = [
    ...(PAY_PAGES.includes(p.route) || p.hidden ? ['<meta name="robots" content="noindex">', '<meta name="referrer" content="no-referrer">'] : []),
    `<link rel="canonical" href="${p.url}">`,
    `<meta property="og:site_name" content="A.B. &amp; Sons Leather">`,
    `<meta property="og:type" content="${p.model ? 'product' : 'website'}">`,
    `<meta property="og:title" content="${esc(p.title)}">`,
    `<meta property="og:description" content="${esc(p.desc)}">`,
    `<meta property="og:url" content="${p.url}">`,
    `<meta property="og:image" content="${SITE + p.image}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(p.title)}">`,
    `<meta name="twitter:description" content="${esc(p.desc)}">`,
    `<meta name="twitter:image" content="${SITE + p.image}">`,
    ...jsonLd(p).map(o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`),
  ].join('\n');
  return h.replace(/(<meta name="description"[^>]*>)/, '$1\n' + tags);
}

// ---- что делает страница в браузере до запуска app.js ----
function bootScript(p) {
  return `(function(){
  window.__PAGE=${JSON.stringify(p.route === 'home' ? '' : p.route)};
  var SITE=${JSON.stringify(SITE)},tpl=document.getElementById('abs-views');
  if(tpl){var t=document.createElement('template');t.innerHTML=tpl.textContent;
    t.content.querySelectorAll('.view').forEach(function(v){v.hidden=true;var s=document.querySelector('.view[data-shell="'+v.getAttribute('data-view')+'"]');if(s)s.replaceWith(v);});
    tpl.remove();}
  // один заголовок первого уровня на страницу: у скрытых видов заголовок становится обычным блоком и возвращается, когда вид открыт
  function fix(v){var on=!v.hidden,list=v.querySelectorAll(on?'[data-h1]':'h1');
    for(var i=0;i<list.length;i++){var h=list[i],n=document.createElement(on?'h1':'div'),a=h.attributes;
      for(var k=0;k<a.length;k++)n.setAttribute(a[k].name,a[k].value);
      if(on){n.removeAttribute('role');n.removeAttribute('aria-level');n.removeAttribute('data-h1');}
      else{n.setAttribute('role','heading');n.setAttribute('aria-level','2');n.setAttribute('data-h1','');}
      while(h.firstChild)n.appendChild(h.firstChild);h.replaceWith(n);}}
  var vs=document.querySelectorAll('.view');
  vs.forEach(fix);
  var mo=new MutationObserver(function(ms){ms.forEach(function(m){fix(m.target);});});
  vs.forEach(function(v){mo.observe(v,{attributes:true,attributeFilter:['hidden']});});
  // canonical и Open Graph следуют за страницей, когда посетитель переходит по сайту без перезагрузки
  function set(sel,val){var e=document.querySelector(sel);if(e)e.setAttribute(sel.indexOf('link')===0?'href':'content',val);}
  function sync(){var v=document.querySelector('.view:not([hidden])');if(!v)return;var n=v.getAttribute('data-view'),r=n==='home'?'':n;
    if(n==='product'){var h=decodeURIComponent(location.pathname.split('/').pop()).replace('.html','')||window.__PAGE;r=h.indexOf('bag-')===0?h:'';}
    var d=document.querySelector('meta[name="description"]'),u=SITE+r;
    set('link[rel="canonical"]',u);set('meta[property="og:url"]',u);
    set('meta[property="og:title"]',document.title);set('meta[name="twitter:title"]',document.title);
    if(d){set('meta[property="og:description"]',d.content);set('meta[name="twitter:description"]',d.content);}}
  new MutationObserver(function(){setTimeout(sync,0);}).observe(document.querySelector('title'),{childList:true,characterData:true,subtree:true});
})();`;
}

// ---- тело страницы: свой вид целиком, остальные — заготовки ----
function bodyFor(p) {
  const active = p.view;
  let out = '', last = 0;
  const stash = [];
  for (const v of views) {
    out += bodySrc.slice(last, v.at);
    last = v.end;
    if (v.name === active) {
      let html = v.html.replace(/^(<main[^>]*?)\s+hidden(?=[\s>])/, '$1');
      if (p.model) {
        const m = p.model;
        html = html.replace(/<div class="pdp wrap" id="pdp"><\/div>/,
          `<div class="pdp wrap" id="pdp"><h1>${esc(m.name)}</h1><p>${esc(p.desc)}</p><ul>${m.features.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>`);
      }
      out += html;
    } else {
      // в заготовке заголовок — div[data-h1]: простой краулер не должен видеть второй <h1> в тексте скрипта
      stash.push(v.html.replace(/<h1(?=[\s>])/g, '<div data-h1 role="heading" aria-level="2"').replace(/<\/h1>/g, '</div>'));
      const open = v.html.match(/^<main[^>]*>/)[0].replace(/\s+hidden(?=[\s>])/, '');
      out += open.replace(/>$/, ` hidden data-shell="${v.name}"></main>`);
    }
  }
  out += bodySrc.slice(last);
  const all = stash.join('\n');
  if (/<\/script/i.test(all)) throw new Error('в видах есть </script — их нельзя положить в script-контейнер');
  const marker = out.indexOf('<script src="https://cdnjs');
  if (marker < 0) throw new Error('не найдено место для загрузчика');
  return out.slice(0, marker) + `<script type="text/html" id="abs-views">${all}</script>\n<script>${bootScript(p)}</script>\n` + out.slice(marker);
}

// ---- запись ----
const ver = f => require('crypto').createHash('md5').update(fs.readFileSync(path.join(dir, f))).digest('hex').slice(0, 8);
const report = [];
const known = new Set(pages.map(p => p.route === 'home' ? './' : p.route));
for (const p of pages) {
  const html = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
    + headFor(p) + '\n</head>\n<body>' + bodyFor(p) + '</body>\n</html>\n')
    .replace(/(<(?:script|link)\b[^>]*?(?:src|href)=")([\w-]+\.(?:js|css))"/g, (_, a, f) => `${a}${f}?v=${ver(f)}"`); // версия в адресе: новый HTML не возьмёт старый скрипт из кэша
  fs.writeFileSync(path.join(dir, p.file), html);
  const h1 = (html.match(/<h1[\s>]/g) || []).length; // по всему тексту файла, скрипты не вычёркиваем
  if (h1 !== 1) throw new Error(`${p.file}: h1 = ${h1}, должен быть ровно один`);
  // внутренние ссылки — только настоящие адреса: без решёток и без ведущих в никуда
  if (/href="#/.test(html)) throw new Error(`${p.file}: ссылка с решёткой`);
  for (const [, u] of html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)) if (!/^(https?:|mailto:|tel:)/.test(u) && !known.has(u.split('?')[0])) throw new Error(`${p.file}: ссылка в никуда ${u}`);
  report.push({ file: p.file, title: p.title.length, desc: p.desc.length });
}

const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(dir, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + pages.filter(p => !PAY_PAGES.includes(p.route) && !p.hidden).map(p => `  <url><loc>${p.url}</loc><lastmod>${today}</lastmod></url>`).join('\n') + '\n</urlset>\n');
fs.writeFileSync(path.join(dir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);

console.log(`страниц: ${pages.length}, у каждой один <h1>; sitemap.xml и robots.txt записаны; адрес сайта ${SITE}`);
const long = report.filter(r => r.title > 65 || r.desc > 165);
for (const r of long) console.log(`  длина: ${r.file} title ${r.title}, description ${r.desc}`);
