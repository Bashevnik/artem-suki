// Разметка карточек и страницы сумки. Работает при сборке: в HTML сразу лежат настоящие ссылки, тексты и цены в евро,
// а core.js в браузере только переводит цены в валюту посетителя (data-lei — цена модели из прайса, data-eur — сумма в евро).
const PHOTOS = require('./photos.json'); // галереи по расцветкам, пишет tools/photos.js

module.exports = (SITE, { T, low, soft, root }) => {
  const { RATE, ENGRAVE, SHIP, PALETTE, BAGS, MODELS, CATS, FONTS, LEATHERS, VIDEOS, EXAMPLES } = SITE;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const PAL = Object.fromEntries(PALETTE.map(p => [p.k, p]));
  const round5 = v => v >= 100 ? Math.round(v / 5) * 5 : Math.round(v);
  const eurOf = lei => round5(lei / RATE) + SHIP.eu; // цена для Европы: доставка уже внутри
  const priceTag = m => m.test ? eur(1) : `<span data-lei="${m.price}">${eurOf(m.price)}\u00A0€</span>`;
  const eur = e => `<span data-eur="${e}">${e}\u00A0€</span>`;
  const img = id => `${root}img/${id}.webp`, ss = id => `${root}img/m/${id}.webp 800w, ${root}img/${id}.webp 1600w`;
  const colorName = id => { const b = BAGS[id]; return T(PAL[b.main].n) + (b.second ? ' + ' + low(T(PAL[b.second].n)) : ''); };
  const altOf = id => T('{name} leather bag in {colour}', { name: MODELS.find(m => m.id === BAGS[id].model).name, colour: low(colorName(id)) });
  const AR = '<span class="ar" aria-hidden="true"></span>';

  function card(m) {
    const id = m.colors[0], b = BAGS[id];
    const dots = m.colors.map((c, k) => `<button type="button" class="dot" style="--c:${PAL[BAGS[c].main].c};background-image:url(${root}${PAL[BAGS[c].main].img});background-size:cover" aria-label="${colorName(c)}" aria-pressed="${k === 0}" data-id="${c}"></button>`).join('');
    const shot = PHOTOS[m.id] && PHOTOS[m.id][b.main][0]; // фото при наведении: лучший кадр расцветки карточки
    const hover = shot ? `${m.id}-${b.main}-1` : `${m.id}-1`;
    return `<article class="card" data-cat="${m.cat}" style="--tint:${b.tint};--deep:${b.dark}">
      <a class="card__link" href="bag-${m.id}">
        <span class="card__img"><img src="${img(id)}" srcset="${ss(id)}" sizes="(max-width: 760px) 92vw, (max-width: 1100px) 46vw, 31vw" alt="${altOf(id)}" width="1600" height="1067" loading="lazy" decoding="async"><img class="card__alt${shot && shot.h > shot.w ? ' card__alt--tall' : ''}" data-src="${root}img/g/${hover}.webp" alt="" decoding="async"></span>
        <span class="card__row"><span class="card__name">${m.name}</span><span class="card__price">${priceTag(m)}</span></span>
        <span class="card__spec">${T(m.type)} · ${T(m.leather)}<br>${T(m.sizes[0].dims)}</span>
      </a>
      <div class="dots" role="group" aria-label="${m.name}: ${T('colours')}">${dots}<span class="card__color">${colorName(id)}</span></div>
    </article>`;
  }
  const grid = cat => MODELS.filter(m => cat === 'all' || m.cat === cat).map(card).join('\n');
  // при наведении на плитку раздела раскрываются все её модели
  const tiles = cat => MODELS.filter(m => m.cat === cat).map((m, i) => `<span class="tall" style="--d:${(i * 0.04).toFixed(2)}s"><span class="tall__pic"><img src="${root}img/m/${m.colors[0]}.webp" alt="" loading="lazy" decoding="async"></span><span class="tall__n">${m.name}</span></span>`).join('');

  const radio = (name, value, checked, inner, cls = 'row', aria = '') => `<label class="choice"><input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''}${aria ? ` aria-label="${aria}"` : ''}><span class="${cls}">${inner}</span></label>`;
  const swatch = (name, p, sel, lbl) => radio(name, p.k, sel === p.k, '', 'sw', `${lbl}: ${T(p.n)}`).replace('class="sw"', `class="sw" style="--c:${p.c};--img:url(${root}${p.img})" title="${T(p.n)}"`);
  // Мишка с шариком: подсказка и «курсор» при выборе места гравировки. Низ мишки — точка гравировки.
  const BEAR = `<svg class="bear" viewBox="0 0 72 92" aria-hidden="true" focusable="false"><path d="M50 38c-2 9 1 14-5 22" fill="none" stroke="#16140F" stroke-width="1.3" stroke-linecap="round"/><ellipse cx="51" cy="21" rx="13" ry="16.5" fill="#B88A3C"/><path d="M43 15c1.2-5 5-8 9.5-8.6" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.4" stroke-linecap="round"/><path d="M48 37.5l3 3.6 3-3.6z" fill="#B88A3C"/><circle cx="17" cy="60" r="7" fill="#8F6038"/><circle cx="45" cy="60" r="7" fill="#8F6038"/><circle cx="17" cy="60" r="3.2" fill="#D9B98C"/><circle cx="45" cy="60" r="3.2" fill="#D9B98C"/><circle cx="31" cy="72" r="19" fill="#9A6A3F"/><ellipse cx="31" cy="78" rx="8.5" ry="6.5" fill="#E2C79C"/><circle cx="24.5" cy="69" r="2.1" fill="#16140F"/><circle cx="37.5" cy="69" r="2.1" fill="#16140F"/><ellipse cx="31" cy="75" rx="3.2" ry="2.3" fill="#16140F"/><path d="M31 77.2v2.2M27.6 80c1.6 1.5 5.2 1.5 6.8 0" fill="none" stroke="#16140F" stroke-width="1.2" stroke-linecap="round"/><circle cx="46.5" cy="59" r="4.4" fill="#9A6A3F"/></svg>`;

  // faq — вопросы раздела: тот же текст из ТЗ, что и на странице категории
  // later — миниатюра скрытой расцветки: браузер качает и скрытые lazy-картинки, поэтому адрес ставит product.js при выборе цвета
  const thumb = (attrs, src, n, later) => `<button type="button" class="thumb" aria-pressed="false"${attrs}><img ${later ? 'data-src' : 'src'}="${root}img/t/${src}.webp" alt="${T('Photo {n}', { n })}" width="240" height="240" loading="lazy" decoding="async"></button>`;
  // лента миниатюр после вырезки: фото и видео. У моделей из photos.json — свой набор на каждую расцветку (виден набор
  // выбранного основного цвета, остальные скрыты), порядок «лучшие слева», ролик стоит сразу после первого кадра
  function media(m, vids) {
    const video = vids.map((v, k) => `<button type="button" class="thumb thumb--vid" aria-pressed="false" data-video="${root}${v}" aria-label="${T('Video {n}', { n: k + 1 })}"><img src="${root}${v.replace('video/', 'img/v/').replace('.mp4', '-t.webp')}" alt="" width="240" height="240" loading="lazy" decoding="async"></button>`).join('');
    const shots = PHOTOS[m.id];
    if (!shots) return [1, 2, 3].map(k => thumb(` data-src="${root}img/g/${m.gal || m.id}-${k}.webp"`, `${m.gal || m.id}-${k}`, k)).join('') + video;
    const main = BAGS[m.colors[0]].main;
    return Object.entries(shots).map(([colour, list]) => list.map((s, k) => {
      const id = `${m.id}-${colour}-${k + 1}`, hid = colour === main ? '' : ' hidden';
      const set = s.sw ? ` data-srcset="${root}img/g/m/${id}.webp ${s.sw}w, ${root}img/g/${id}.webp ${s.w}w"` : '';
      const alt = `${T('{name} leather bag in {colour}', { name: m.name, colour: low(T(PAL[colour].n)) })}, ${low(T('Photo {n}', { n: k + 1 }))}`;
      const html = thumb(` data-colour="${colour}" data-src="${root}img/g/${id}.webp"${set}${s.h > s.w ? ' data-tall' : ''} data-alt="${esc(alt)}"${hid}`, id, k + 1, !!hid);
      return (colour === main && !k ? html.replace('aria-pressed="false"', 'aria-pressed="true"') : html) + (colour === main && !k ? video : '');
    }).join('')).join('');
  }

  function product(m, faq) {
    // где есть фото из папок производителя, на странице только они (просьба Артёма 30.12):
    // вырезка появляется, лишь когда покупатель настраивает то, чего на фото нет (цвет без кадров, гравировку)
    const lead = PHOTOS[m.id] && PHOTOS[m.id][BAGS[m.colors[0]].main][0];
    const leadId = lead && `${m.id}-${BAGS[m.colors[0]].main}-1`;
    const stageImg = lead
      ? `src="${root}img/g/${leadId}.webp"${lead.sw ? ` srcset="${root}img/g/m/${leadId}.webp ${lead.sw}w, ${root}img/g/${leadId}.webp ${lead.w}w"` : ''}${lead.h > lead.w ? ' class="is-tall"' : ''}`
      : `class="is-cut" src="${img(m.colors[0])}" srcset="${ss(m.colors[0])}"`;
    const prevSrc = lead ? `src="${root}img/g/${lead.sw ? 'm/' : ''}${leadId}.webp"` : `src="${img(m.colors[0])}" srcset="${ss(m.colors[0])}"`;
    const first = BAGS[m.colors[0]], cat = CATS[m.cat], vids = VIDEOS[m.id] || [], catModels = MODELS.filter(x => x.cat === m.cat);
    const leatherDefault = first.leather ? first.leather.toLowerCase() : 'crazy-horse';
    const defSize = Math.max(0, m.sizes.findIndex(x => x.base)), ESIZES = [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']];
    return `<main class="view" data-view="product">
  <div class="pdp wrap" id="pdp">
      <nav class="crumbs" aria-label="${T('Breadcrumb')}"><a href="./">${T('Home')}</a><span aria-hidden="true">/</span><a href="catalogue">${T('Catalogue')}</a><span aria-hidden="true">/</span><a href="${cat.route}">${T(cat.name)}</a><span aria-hidden="true">/</span><span>${m.name}</span></nav>
      <div class="pdp__grid">
        <div class="pdp__media">
          <div class="pdp__stage" id="pdp-stage" tabindex="0" role="region" aria-roledescription="carousel" aria-label="${T('Product photos. Arrow keys browse, right-click opens full screen')}">
            <img ${stageImg} id="pdp-img" fetchpriority="high" sizes="(max-width: 1100px) 94vw, 56vw" alt="${altOf(m.colors[0])}" width="1600" height="1067" draggable="false">
            <canvas class="pdp__cv" id="pdp-cv" role="img" hidden></canvas>
            <video class="pdp__vid${PHOTOS[m.id] ? ' is-whole' : ''}" id="pdp-vid" playsinline muted loop controls preload="none" hidden></video>
            <p class="engr" id="pdp-engr" hidden></p>
            <img class="engr-logo" id="pdp-logo" alt="" hidden>
            <div class="spots" id="pdp-spots" hidden>${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="spot" data-spot="${n}" aria-label="${T('Engraving spot {n}', { n })}">${n}</button>`).join('')}</div>
            <button type="button" class="spot spot--free" id="pdp-free" aria-label="${T('Your engraving spot. Drag to move it')}" hidden></button>
            <div class="pick" id="pdp-pick" hidden>${BEAR}<p><b>${T('Click on the bag')}</b> ${T('where you want your engraving')}<small>${T('Tap on a phone. You can drag the mark afterwards.')}</small></p></div>
            <span class="ghost" id="pdp-ghost" hidden>${BEAR}</span>
            <i class="laser" id="pdp-laser" aria-hidden="true"></i>
            <button type="button" class="pdp__arrow pdp__arrow--prev" id="pdp-prev" aria-label="${T('Previous photo')}">${AR}</button>
            <button type="button" class="pdp__arrow pdp__arrow--next" id="pdp-next" aria-label="${T('Next photo')}">${AR}</button>
            <button type="button" class="pdp__zoom" id="pdp-zoom" aria-label="${T('View photo full screen')}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 7V2h5M13 2h5v5M18 13v5h-5M7 18H2v-5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
            <span class="pdp__count" id="pdp-count" aria-live="polite"></span>
            <p class="pdp__note" id="pdp-note"></p>
          </div>
          <div class="thumbs" role="group" aria-label="${T('Photos')}">
            <button type="button" class="thumb is-cut" aria-pressed="${!lead}" data-src="cut"${lead ? ' hidden' : ''}><img src="${root}img/m/${m.colors[0]}.webp" alt="${T('Product view')}"><canvas class="thumb__cv" aria-hidden="true" hidden></canvas></button>
            ${media(m, vids)}
          </div>
        </div>
        <form class="pdp__panel" id="pdp-form" novalidate>
          <div class="pdp__title">
            <p class="lab">${T(m.type)}</p>
            <h1>${m.name}</h1>
            <div class="pdp__price"><p class="price" id="pdp-price">${priceTag(m)}</p><p class="pdp__lead">${T('Made to order in {lead} · Free delivery', { lead: T(m.lead) })}</p></div>
          </div>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>1</i>${T('Size')}</span><span class="opt__val" id="v-size">${T(m.sizes[defSize].label)}</span></span></legend>
            <div class="rows">${m.sizes.map((s, k) => radio('size', k, k === defSize, `<span><b>${T(s.label)}</b><small>${T(s.dims)}</small></span><em>${T('Included')}</em>`)).join('')}${m.noCustom ? '' : radio('size', 'custom', false, `<span><b>${T('Custom size')}</b><small>${T('Tell us the dimensions you need')}</small></span><em>${T('Ask us')}</em>`)}</div>
            ${m.noCustom ? '' : `<button class="btn btn--line sizebtn" type="button" id="size-btn">${T('Custom size')} ${AR}</button>`}
            <div class="talk" id="size-custom" hidden><p>${T('Send us the size you need, and we will reply with the price and timing before you order.')}</p><button class="btn btn--line" type="button" data-contact="size">${T('Discuss a custom size')} ${AR}</button></div>
            ${m.extra ? `<label class="choice"><input type="checkbox" name="extra" value="1"><span class="row"><span><b>${T(m.extra.label)}</b><small>${T('Optional')}</small></span><em>+${eur(m.extra.eur)}</em></span></label>` : ''}
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>2</i>${T('Leather')}</span><span class="opt__val" id="v-leather"></span></span></legend>
            <div class="lts">${LEATHERS.map(([v, l]) => radio('leather', v, v === leatherDefault, `<img src="${root}img/lt/${v}.webp" alt="" width="360" height="240" loading="lazy" decoding="async"><b>${l}</b>`, 'lt')).join('')}</div>
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>3</i>${T('Main colour')}</span><span class="opt__val" id="v-main">${T(PAL[first.main].n)}</span></span></legend>
            <div class="opt__prev" id="pdp-cpv" aria-hidden="true"><img id="pdp-cpv-img" ${prevSrc} sizes="92vw" alt="" width="1600" height="1067" draggable="false"><canvas id="pdp-cpv-cv" hidden></canvas></div>
            <div class="sws">${PALETTE.map(p => swatch('main', p, first.main, T('Main colour'))).join('')}</div>
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>4</i>${T('Secondary colour')}</span><span class="opt__val" id="v-second">${first.second ? T(PAL[first.second].n) : T('None')}</span></span></legend>
            <p class="opt__hint">${T('Handles, straps and trims. It goes into your order and is not shown on the photo.')}</p>
            <div class="sws">${radio('second', '', !first.second, '', 'sw sw--none', `${T('Secondary colour')}: ${T('none')}`).replace('class="sw sw--none"', `class="sw sw--none" title="${T('None')}"`)}${PALETTE.map(p => swatch('second', p, first.second, T('Secondary colour'))).join('')}</div>
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>5</i>${T('Laser engraving')}</span><span class="opt__val">${T('from')} ${eur(ENGRAVE.s)}</span></span></legend>
            <div class="seg seg--3">${radio('engr', 'no', true, `<b>${T('None')}</b>`)}${radio('engr', 'text', false, `<b>${T('Text')}</b>`)}${radio('engr', 'logo', false, `<b>${T('Logo or drawing')}</b>`)}</div>
            <div class="talk talk--engr"><p>${T('Any spot, any size, your own drawing: we agree every engraving with you before the laser starts.')}</p><button class="btn" type="button" data-contact="engraving">${T('Talk to us about engraving')} ${AR}</button></div>
            <div class="sub" id="engr-sub" hidden>
              <div><p class="sub__label">${T('Where')} <span class="sub__hint">${T('Pick a numbered spot on the photo or below')}</span></p>
                <div class="minirows">${[1, 2, 3, 4, 5, 6].map(n => radio('place', n, n === 1, `<b>${T('Spot {n}', { n })}</b>`)).join('')}${radio('place', 'other', false, `<b>${T('Another place')}</b>`)}</div>
                <p class="sub__hint" id="place-other" hidden>${T('Click on the bag in the photo to mark the exact spot, then drag the ring to fine-tune it. Your spot goes to our sales team with the order.')}</p></div>
              <div id="engr-text-opts">
                <div class="field"><label for="engr-text">${T('Text')}</label><input id="engr-text" name="etext" type="text" maxlength="20" placeholder="${T('Initials or a name')}" autocomplete="off"><small>${T('Up to 20 characters')}</small></div>
                <div style="margin-top:18px"><p class="sub__label">${T('Size')}</p><div class="minirows">${ESIZES.map(([v, l], k) => radio('esize', v, k === 0, `<b>${T(l)}</b><em>${eur(ENGRAVE[v])}</em>`)).join('')}</div></div>
                <div style="margin-top:18px"><p class="sub__label">${T('Font')}</p><div class="fonts10">${FONTS.map((f, k) => radio('font', k, k === 0, `<b style="font-family:${f.f.replace(/"/g, '')}${f.u ? ';text-transform:uppercase' : ''}">Ab</b><span>${T('Font {n}', { n: f.n })}</span>`, 'fopt', T('Font {n}', { n: f.n }))).join('')}</div></div>
              </div>
              <div id="engr-logo-opts" hidden>
                <div class="field"><label for="engr-file">${T('Your logo or image')}</label><input id="engr-file" name="efile" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp"><small>${T('Logo, coat of arms, a drawing or a photo to engrave. PNG, JPG or SVG; a dark image on a light background works best.')} ${eur(ENGRAVE.logo)}</small></div>
                <div class="field" style="margin-top:18px"><label for="engr-ltext">${T('Text with your logo or image')} <span class="sub__hint">${T('optional')}</span></label><input id="engr-ltext" name="eltext" type="text" maxlength="40" placeholder="${T('A name, a date or a short line to add')}" autocomplete="off"><small>${T('Up to 40 characters. We will agree the placement with you before the laser starts.')}</small></div>
              </div>
            </div>
          </fieldset>
          <div class="sum" id="pdp-sum"></div>
          <button class="btn btn--block" type="submit">${T('Add to bag')} ${AR}</button>
          <p class="pdp__fine">${T('Every bag is made to order. The colour of the finished bag may differ from the photos.')}</p>
          <div id="pdp-done" aria-live="polite"></div>
        </form>
      </div>
      <section class="sec tb" aria-labelledby="h-details">
        <h2 id="h-details">${T('Details')}</h2>
        <ul class="feat">${m.features.map(f => `<li>${T(f)}</li>`).join('')}</ul>
      </section>
      <section class="sec tb" aria-labelledby="h-eg">
        <h2 id="h-eg">${T('Engravings we have made')}</h2>
        <div class="eg" id="eg">${EXAMPLES.map((x, i) => `<figure class="frame${i > 2 ? ' eg__more' : ''}"${i > 2 ? ' hidden' : ''}><img src="${root}img/eg/${x.f}.webp" alt="${T(x.alt)}" loading="lazy"></figure>`).join('')}</div>
        ${EXAMPLES.length > 3 ? `<button class="btn btn--line" type="button" id="eg-btn" aria-expanded="false">${T('Show more engravings')} ${AR}</button>` : ''}
      </section>
      <section class="sec tb" aria-labelledby="h-faq-pdp">
        <h2 id="h-faq-pdp">${T('Frequently Asked Questions')}</h2>
        <div class="faq" id="pdp-faq">
          <details open><summary>${T('How long does it take to make this {name}?', { name: m.name })}</summary><p>${T('Every bag is made to order in {lead}. Delivery across the EU is free and included in the price.', { lead: T(m.lead) })}</p></details>
          ${m.noCustom ? '' : `<details><summary>${T('Can I order it in a different size?')}</summary><p>${T('Yes. Besides the standard size we make custom sizes: tell us the dimensions you need and we will reply with the price and timing before you order.')}</p></details>`}
          <details><summary>${T('Which leather and colours can I choose?')}</summary><p>${T('This model is made in {leather}. In the configurator above you pick the leather, the main colour of the body and a secondary colour for the handles, straps and trims, so the bag is assembled exactly as you want it.', { leather: soft(T(m.leather)) })}</p></details>
          ${faq}
        </div>
      </section>
      <section class="sec sec--line" aria-labelledby="h-more">
        <div class="listing__head"><h2 id="h-more" class="listing__title">${T('More ' + cat.name.toLowerCase())}</h2><a class="btn btn--line" href="${cat.route}">${T('All ' + cat.name.toLowerCase())} ${AR}</a></div>
        <div class="grid">${catModels.filter(x => x.id !== m.id).slice(0, 3).map(card).join('')}</div>
      </section>
  </div>
</main>
`;
  }
  return { card, grid, tiles, product, eurOf, esc };
};
