// Страница сумки: фото, перекраска, конструктор, место гравировки, добавление в корзину. Разметку собирает tools/render.js.
(() => {
  const ABS = window.ABS, { $, $$, G, reduce, lenis, t, low, esc, sess, PAL, model: m, colour, colorName, pic, img, small, idle, swapImg, scrollToEl, repaint, ce, cv: lei, bp, fmt } = ABS;
  const { SHIP, ENGRAVE, BAGS, FONTS, FONTS_CSS, SPOTS, LEATHERS } = window.SITE;
  const BBOX = window.BBOX || {};
  const fontsLink = document.createElement('link'); // шрифты гравировки не задерживают первый экран
  fontsLink.rel = 'stylesheet'; fontsLink.href = FONTS_CSS;
  document.head.appendChild(fontsLink);
  const ESIZES = { s: 0.75, m: 0.95, l: 1.2 }; // размер надписи на фото
  const LIGHT_ON = ['black', 'chocolate', 'navy', 'green', 'wine', 'denim', 'olive'];

  // перекраска сумки на фото под выбранные цвета (recolor.js), результаты кэшируются
  const RC = { prep: new Map(), out: new Map() };
  const loadPixels = src => new Promise((res, rej) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = im.naturalWidth; c.height = im.naturalHeight;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0);
        res({ w: c.width, h: c.height, data: x.getImageData(0, 0, c.width, c.height).data });
      } catch (e) { rej(e); }
    };
    im.onerror = rej;
    im.src = src;
  });
  // заранее посчитанная маска отделки: какие части красятся дополнительным цветом
  const loadMask = (cut, w, h) => new Promise((res, rej) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) m[i] = d[i * 4] > 127 ? 1 : d[i * 4 + 1] > 127 ? 2 : 0; // 2 — не красить
        res(m);
      } catch (e) { rej(e); }
    };
    im.onerror = rej;
    im.src = pic(`img/k/${cut}.webp`);
  });
  // кадр-обложка видео (сохранён заранее): превью не качает сам ролик
  const poster = v => v.replace('video/', 'img/v/').replace(/\.mp4$/, '.webp');
  const cutSrc = cut => small() ? pic(`img/m/${cut}.webp`) : img(cut);
  function prep(cut) {
    const b = BAGS[cut], src = cutSrc(cut), R = window.Recolor;
    if (!RC.prep.has(src)) {
      const job = loadPixels(src).then(o => loadMask(cut, o.w, o.h).catch(() => null)
        .then(mk => Object.assign(o, R.prepare(o.data, b.split ? [PAL[b.main].lab, PAL[b.second].lab] : null, o.w, o.h, mk))));
      job.catch(() => RC.prep.delete(src));
      RC.prep.set(src, job);
    }
    return RC.prep.get(src);
  }
  // null — подходит исходное фото; иначе ссылка на перекрашенную картинку
  function painted(cut, main) {
    const b = BAGS[cut], R = window.Recolor;
    const tm = main !== b.main ? PAL[main].lab : null;
    // дополнительный цвет фото не красит: на двухцветном снимке отделка остаётся как есть,
    // на однотонном идёт в тон корпусу (ручки и ремень по геометрии)
    const want2 = b.split ? b.second : main;
    const base2 = b.split ? b.second : b.main;
    const ts = want2 !== base2 ? PAL[want2].lab : null;
    if (!tm && !ts) return Promise.resolve(null);
    if (!R) return Promise.reject(new Error('no recolor'));
    const src = cutSrc(cut);
    const key = `${src}|${main}`;
    if (RC.out.has(key)) return RC.out.get(key);
    const job = prep(cut).then(o => {
      const c = document.createElement('canvas');
      c.width = o.w; c.height = o.h;
      c.getContext('2d').putImageData(new ImageData(R.paint(o.data, o.lab, o.mask, o.src, [tm, ts]), o.w, o.h), 0, 0);
      return c;
    });
    job.catch(() => RC.out.delete(key));
    RC.out.set(key, job);
    if (RC.out.size > 12) RC.out.delete(RC.out.keys().next().value); // держим в памяти только последние варианты
    return job;
  }
  // ---- Фото на весь экран: ПКМ по фото, кнопка в углу, клик по фото галереи. Стрелки, свайп, зум по клику ----
  const LB = { el: null, items: [], i: 0, from: null, show: null };
  function lightbox(items, i) {
    let el = LB.el;
    if (!el) {
      el = LB.el = document.createElement('div');
      el.className = 'lb'; el.hidden = true;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', t('Photo viewer'));
      el.innerHTML = `<button type="button" class="lb__x" aria-label="${t('Close')}"><i></i><i></i></button>
        <button type="button" class="lb__nav lb__nav--prev" aria-label="${t('Previous photo')}"><span class="ar" aria-hidden="true"></span></button>
        <img class="lb__img" alt="" draggable="false">
        <button type="button" class="lb__nav lb__nav--next" aria-label="${t('Next photo')}"><span class="ar" aria-hidden="true"></span></button>
        <p class="lb__count" aria-live="polite"></p>`;
      document.body.appendChild(el);
      const im = $('.lb__img', el);
      const origin = e => { const r = im.getBoundingClientRect(); im.style.transformOrigin = `${Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100))}% ${Math.min(100, Math.max(0, (e.clientY - r.top) / r.height * 100))}%`; };
      const show = k => {
        const n = LB.items.length; LB.i = (k % n + n) % n;
        const it = LB.items[LB.i];
        el.classList.remove('is-zoom'); im.style.transformOrigin = '';
        im.style.background = it.tint || 'none';
        im.src = it.src; im.alt = it.alt || '';
        $('.lb__count', el).textContent = `${LB.i + 1} / ${n}`;
        el.classList.toggle('lb--one', n < 2);
      };
      LB.show = show;
      const close = () => { el.hidden = true; document.documentElement.classList.remove('lb-open'); if (lenis) lenis.start(); if (LB.from && LB.from.focus) LB.from.focus({ preventScroll: true }); };
      $('.lb__x', el).addEventListener('click', close);
      $('.lb__nav--prev', el).addEventListener('click', () => show(LB.i - 1));
      $('.lb__nav--next', el).addEventListener('click', () => show(LB.i + 1));
      el.addEventListener('click', e => { if (e.target === el) close(); });
      el.addEventListener('contextmenu', e => e.preventDefault());
      addEventListener('keydown', e => { if (el.hidden) return; if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') show(LB.i - 1); else if (e.key === 'ArrowRight') show(LB.i + 1); });
      let sx = 0, sy = 0, down = false, moved = false;
      el.addEventListener('pointerdown', e => { if (e.target.closest('button') || e.button > 0) return; down = true; moved = false; sx = e.clientX; sy = e.clientY; });
      el.addEventListener('pointermove', e => {
        if (el.classList.contains('is-zoom') && e.pointerType === 'mouse') origin(e);
        if (down && Math.abs(e.clientX - sx) > 12) moved = true;
      });
      el.addEventListener('pointerup', e => {
        if (!down) return; down = false;
        const dx = e.clientX - sx, dy = e.clientY - sy, pinched = window.visualViewport && visualViewport.scale > 1.05;
        if (moved && !pinched && !el.classList.contains('is-zoom') && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.2) show(LB.i + (dx < 0 ? 1 : -1));
        else if (!moved && e.target === im) { origin(e); el.classList.toggle('is-zoom'); }
      });
      el.addEventListener('pointercancel', () => { down = false; });
    }
    LB.items = items; LB.from = document.activeElement;
    el.hidden = false; document.documentElement.classList.add('lb-open'); if (lenis) lenis.stop();
    LB.show(i); $('.lb__x', el).focus({ preventScroll: true });
  }
  const box = $('#pdp');
  // кожа, выбранная в каталоге
  const pre = sess.get('abs-leather'), preIn = pre && $(`input[name="leather"][value="${pre}"]`, box);
  if (preIn) preIn.checked = true;

  const form = $('#pdp-form'), stage = $('#pdp-stage'), pimg = $('#pdp-img'), cv = $('#pdp-cv'), prevCv = $('#pdp-cpv-cv'), prevImg = $('#pdp-cpv-img'), tcv = $('.thumb[data-src="cut"] canvas', box), timg = $('.thumb[data-src="cut"] img', box), vid = $('#pdp-vid'), engr = $('#pdp-engr'), logo = $('#pdp-logo'), spots = $('#pdp-spots'), laser = $('#pdp-laser'), note = $('#pdp-note'),
    free = $('#pdp-free'), pick = $('#pdp-pick'), ghost = $('#pdp-ghost');
  // есть фото из папок производителя: на странице только они, вырезка — лишь для настроек, которых на фото нет
  const shotBtns = $$('.thumb[data-colour]', box), cutBtn = $('.thumb[data-src="cut"]', box);
  const hasShots = colour => shotBtns.some(b => b.dataset.colour === colour);
  let view = shotBtns.length ? 'photo' : 'cut', lookKey = shotBtns.length ? `${BAGS[m.colors[0]].main}|false` : '', shownCut = m.colors[0], burnT = 0, logoUrl = null, paintSeq = 0, lastLook = '', cutUrl = false, freeUV = null, curS = null;
  const read = () => {
    const fd = new FormData(form), sz = fd.get('size');
    return { size: sz === 'custom' ? 'custom' : +sz, extra: fd.get('extra') === '1', leather: fd.get('leather'), main: fd.get('main'), second: fd.get('second') || null, engr: fd.get('engr'), place: fd.get('place'), esize: fd.get('esize'), text: (fd.get('etext') || '').trim(), font: +fd.get('font') };
  };
  // какое фото взять за основу: тот же основной цвет на снимке, иначе кадр, который проще перекрасить.
  // Дополнительный цвет фото не меняет: он только записывается в заказ.
  const pickSrc = s => {
    const same = m.colors.filter(id => BAGS[id].main === s.main);
    if (same.length) return same.find(id => BAGS[id].second === s.second) || same[0];
    const L = PAL[s.main].lab[0];
    return [...m.colors].sort((a, b) => Math.abs(PAL[BAGS[a].main].lab[0] - L) - Math.abs(PAL[BAGS[b].main].lab[0] - L))[0];
  };
  // пока покупатель смотрит страницу, заранее готовим перекраску — первый клик по цвету без ожидания
  if (window.Recolor) idle(() => { const sp = m.colors.find(id => BAGS[id].split); prep(m.colors[0]).then(() => sp && sp !== m.colors[0] && idle(() => prep(sp))).catch(() => {}); });
  function showLook(s) {
    const src = pickSrc(s), look = `${src}|${s.main}`;
    if (look === lastLook) return;
    lastLook = look;
    const token = ++paintSeq;
    const exact = BAGS[src].main === s.main;
    getMask(src);
    painted(src, s.main).then(url => {
      if (token !== paintSeq || view !== 'cut') return;
      shownCut = src; cutUrl = !!url;
      const label = t('{name} in {colour}', { name: m.name, colour: low(colour(s.main)) });
      if (url) {
        // перекрашенная сумка рисуется прямо на холсте сцены и в превью
        cv.width = url.width; cv.height = url.height;
        cv.getContext('2d').drawImage(url, 0, 0);
        cv.setAttribute('aria-label', label);
        cv.hidden = false; pimg.hidden = true;
        tcv.width = 240; tcv.height = 160;
        tcv.getContext('2d').drawImage(url, 0, 0, 240, 160);
        tcv.hidden = false; timg.hidden = true;
        if (prevCv) {
          prevCv.width = 640; prevCv.height = Math.round(640 * url.height / url.width);
          prevCv.getContext('2d').drawImage(url, 0, 0, prevCv.width, prevCv.height);
          prevCv.hidden = false; prevImg.hidden = true;
          if (G && !reduce) G.fromTo(prevCv, { opacity: 0.55 }, { opacity: 1, duration: 0.45, ease: 'power2.out' });
        }
        if (G && !reduce) G.fromTo(cv, { opacity: 0.55 }, { opacity: 1, duration: 0.45, ease: 'power2.out' });
      } else {
        cv.hidden = true; pimg.hidden = false; tcv.hidden = true; timg.hidden = false;
        if (pimg.getAttribute('src') !== img(src) || pimg.srcset.indexOf(src) < 0) swapImg(pimg, src);
        timg.src = pic(`img/m/${src}.webp`);
        if (prevCv) { prevCv.hidden = true; prevImg.hidden = false; swapImg(prevImg, src); }
      }
      pimg.alt = label;
      note.textContent = exact && !url ? '' : t('Colour preview. The finished bag may look slightly different: every hide is unique.');
      placeEngraving(read());
    }, () => {
      if (token !== paintSeq) return;
      // перекраска недоступна — показываем ближайшее фото и подпись, как раньше
      cv.hidden = true; pimg.hidden = false; tcv.hidden = true; timg.hidden = false; cutUrl = false;
      if (prevCv) { prevCv.hidden = true; prevImg.hidden = false; swapImg(prevImg, src); }
      if (src !== shownCut) { shownCut = src; swapImg(pimg, src); }
      note.textContent = exact ? '' : t('Photo shows {a}. Your bag will be made in {b}.', { a: low(colorName(src)), b: low(colour(s.main)) });
      placeEngraving(read());
    });
  }

  // ---- геометрия сцены: кадр 3:2 вписан в рамку с отступом 3 % ----
  const frame = () => {
    const W = stage.clientWidth, H = stage.clientHeight, bw = W * 0.94, bh = H * 0.94;
    const ih = Math.min(bh, bw / 1.5), iw = ih * 1.5;
    return { il: W * 0.03 + (bw - iw) / 2, it: H * 0.03 + (bh - ih) / 2, iw, ih };
  };
  const px = ([fx, fy]) => { const g = frame(); return [g.il + fx * g.iw, g.it + fy * g.ih]; };
  const bbox = () => BBOX[shownCut] || [0.1, 0.1, 0.9, 0.94];
  // номерные места лежат внутри силуэта этой сумки (tools/spots-xy.js → spots.js)
  const spotFrac = n => {
    const p = window.SPOTXY && SPOTXY[shownCut];
    if (p) return p[n - 1];
    const b = bbox(), f = SPOTS[m.cat][n - 1];
    return [b[0] + f[0] * (b[2] - b[0]), b[1] + f[1] * (b[3] - b[1])];
  };
  const toUV = ([fx, fy]) => { const b = bbox(); return [(fx - b[0]) / (b[2] - b[0]), (fy - b[1]) / (b[3] - b[1])]; };
  const fromUV = ([u, v]) => { const b = bbox(); return [b[0] + u * (b[2] - b[0]), b[1] + v * (b[3] - b[1])]; };
  // силуэт сумки (альфа лёгкой версии кадра): по нему проверяем, что точка гравировки лежит на самой сумке
  const MASKS = new Map();
  function getMask(id) {
    if (MASKS.has(id)) return MASKS.get(id);
    MASKS.set(id, null);
    const im = new Image();
    im.onload = () => {
      try {
        const w = im.naturalWidth, h = im.naturalHeight, c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0);
        const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3] > 120 ? 1 : 0;
        MASKS.set(id, { w, h, a });
        if (shownCut === id && curS) placeEngraving(curS);
      } catch (e) { /* маски нет — точку принимаем где угодно */ }
    };
    im.src = pic(`img/m/${id}.webp`);
    return null;
  }
  const insideAt = ([fx, fy], r = 0.012) => {
    const k = MASKS.get(shownCut); if (!k) return true;
    return [[0, 0], [r, 0], [-r, 0], [0, r * 1.5], [0, -r * 1.5]].every(([dx, dy]) => {
      const x = Math.round((fx + dx) * k.w), y = Math.round((fy + dy) * k.h);
      return x >= 0 && y >= 0 && x < k.w && y < k.h && k.a[y * k.w + x];
    });
  };
  const snapIn = p => {
    if (insideAt(p)) return p;
    for (let rad = 0.006; rad < 0.5; rad += 0.006) for (let a = 0; a < 24; a++) { const q = [p[0] + Math.cos(a / 24 * 6.2832) * rad, p[1] + Math.sin(a / 24 * 6.2832) * rad]; if (insideAt(q)) return q; }
    return p;
  };
  const evFrac = e => { const r = stage.getBoundingClientRect(), g = frame(); return [(e.clientX - r.left - g.il) / g.iw, (e.clientY - r.top - g.it) / g.ih]; };
  const picking = () => view === 'cut' && curS && curS.engr !== 'no' && curS.place === 'other';

  function placeEngraving(s) {
    curS = s;
    const onPhoto = view === 'cut' && s.engr !== 'no', other = s.place === 'other';
    spots.hidden = !onPhoto || other;
    $$('.spot', spots).forEach(b => {
      const [x, y] = px(spotFrac(+b.dataset.spot));
      b.style.left = x + 'px'; b.style.top = y + 'px';
      b.classList.toggle('is-on', String(s.place) === b.dataset.spot);
    });
    let pt = null;
    if (onPhoto) pt = other ? (freeUV ? px(snapIn(fromUV(freeUV))) : null) : px(spotFrac(+s.place));
    free.hidden = !(onPhoto && other && pt);
    if (!free.hidden) { free.style.left = pt[0] + 'px'; free.style.top = pt[1] + 'px'; }
    pick.hidden = !(onPhoto && other && !freeUV);
    if (pick.hidden) ghost.hidden = ghost.hidden || !(onPhoto && other);
    stage.classList.toggle('is-picking', onPhoto && other);
    engr.hidden = !(pt && s.engr === 'text');
    logo.hidden = !(pt && s.engr === 'logo' && logoUrl);
    if (!pt) { if (G) G.killTweensOf(laser); laser.style.opacity = 0; return false; }
    const [x, y] = pt;
    const fac = ESIZES[s.esize];
    if (s.engr === 'text') {
      const f = FONTS[s.font];
      engr.textContent = s.text || 'A.B.';
      engr.style.fontFamily = f.f;
      engr.style.textTransform = f.u ? 'uppercase' : 'none';
      engr.style.fontSize = `calc(clamp(30px, 3.4vw, 64px) * ${f.k * fac})`;
      engr.style.left = x + 'px'; engr.style.top = y + 'px';
      engr.classList.toggle('engr--light', LIGHT_ON.includes(s.main));
    } else if (logoUrl) {
      logo.src = logoUrl;
      logo.style.left = x + 'px'; logo.style.top = y + 'px';
      logo.classList.toggle('engr-logo--light', LIGHT_ON.includes(s.main));
    }
    return true;
  }
  function burn() {
    const el = engr.hidden ? (logo.hidden ? null : logo) : engr;
    if (!G || reduce || !el) return;
    const br = stage.getBoundingClientRect(), tr = el.getBoundingClientRect();
    const x0 = tr.left - br.left, x1 = tr.right - br.left, yc = tr.top - br.top + tr.height * 0.55, amp = tr.height * 0.3;
    G.killTweensOf([el, laser]);
    G.set(laser, { left: x0, top: yc, opacity: 1 });
    G.fromTo(el, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 1.1, ease: 'none' });
    G.to(laser, { left: x1, duration: 1.1, ease: 'none', onComplete: () => G.to(laser, { opacity: 0, duration: 0.3 }) });
    G.fromTo(laser, { top: yc - amp }, { top: yc + amp, duration: 0.07, repeat: 15, yoyo: true, ease: 'sine.inOut' });
  }
  function update(e) {
    const s = read();
    curS = s;
    if (shotBtns.length) syncView(s);
    if (view === 'cut') showLook(read());
    const fresh = placeEngraving(s);
    if (fresh && e && /^(engr|place|esize|font)$/.test(e.target.name)) burn();
    $('#engr-sub').hidden = s.engr === 'no';
    $('#engr-text-opts').hidden = s.engr !== 'text';
    $('#engr-logo-opts').hidden = s.engr !== 'logo';
    $('#place-other').hidden = s.place !== 'other';
    const sz = s.size === 'custom' ? { label: t('Custom size'), add: null } : m.sizes[s.size];
    $('#size-custom').hidden = s.size !== 'custom';
    $('#v-size').textContent = t(sz.label);
    $('#v-leather').textContent = LEATHERS.find(l => l[0] === s.leather)[1];
    $('#v-main').textContent = colour(s.main);
    $('#v-second').textContent = s.second ? colour(s.second) : t('None');
    // цена в валюте покупателя; доставка уже в базовой цене
    const base = m.test ? ce(1) : bp(m.price), sizeCost = sz.add ? lei(m.price * sz.add) : 0; // test: ровно 1 €
    const extraCost = s.extra && m.extra ? ce(m.extra.eur) : 0;
    const engrEur = s.engr === 'text' ? ENGRAVE[s.esize] : s.engr === 'logo' ? ENGRAVE.logo : 0;
    const engrCost = ce(engrEur);
    const total = m.test ? base : base + sizeCost + extraCost + engrCost;
    $('#pdp-price').textContent = fmt(total);
    const engrLine = s.engr === 'no' ? t('none') : [
      s.engr === 'text' ? (s.text ? '“' + esc(s.text) + '”' : t('text to add')) + ', ' + t('font {n}', { n: FONTS[s.font].n }) : t('logo or drawing'),
      s.place === 'other' ? (freeUV ? t('a spot you marked on the bag') : t('spot to mark on the bag')) : t('spot {n}', { n: s.place }),
    ].join(', ');
    // не в евро: показываем, сколько спишется на самом деле
    const inEur = window.PRICING.bag({ model: m.id, size: s.size === 'custom' ? 0 : s.size, extra: s.extra, engraving: s.engr === 'no' ? null : { type: s.engr, size: s.esize } }, ABS.EU ? SHIP.eu : SHIP.world).total;
    $('#pdp-sum').innerHTML = `
      <div class="sum__row"><span>${m.name} · ${LEATHERS.find(l => l[0] === s.leather)[1]} · ${colour(s.main)}${s.second ? ' + ' + low(colour(s.second)) : ''}</span><span>${fmt(base)}</span></div>
      <div class="sum__row"><span>${t('Size')}: ${t(sz.label)}</span><span>${sz.add === null ? t('on request') : sizeCost ? '+' + fmt(sizeCost) : t('included')}</span></div>
      ${m.extra && s.extra ? `<div class="sum__row"><span>${t(m.extra.label)}</span><span>+${fmt(extraCost)}</span></div>` : ''}
      <div class="sum__row"><span>${t('Engraving')}: ${engrLine}</span><span>${engrCost ? '+' + fmt(engrCost) : ''}</span></div>
      <div class="sum__row"><span>${t('Delivery')}</span><span>${t('Free')}</span></div>
      <div class="sum__total"><span>${t('Total')}${sz.add === null ? ` <small>${t('+ size price on request')}</small>` : ''}</span><b>${fmt(total)}</b></div>${ABS.CUR === 'EUR' ? '' : `
      <div class="sum__row sum__eur"><span>${t('You pay in euro')}</span><span>${inEur}\u00A0€</span></div>`}`;
  }
  form.addEventListener('change', update);
  const egBtn = $('#eg-btn');
  if (egBtn) egBtn.addEventListener('click', () => {
    const open = egBtn.getAttribute('aria-expanded') !== 'true';
    document.querySelectorAll('#eg .eg__more').forEach(el => { el.hidden = !open; });
    egBtn.setAttribute('aria-expanded', String(open));
    egBtn.firstChild.textContent = (open ? t('Show fewer engravings') : t('Show more engravings')) + ' ';
  });
  const sizeBtn = $('#size-btn');
  if (sizeBtn) sizeBtn.addEventListener('click', () => { const r = form.querySelector('input[name=size][value=custom]'); if (r && !r.checked) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); } });
  $('#engr-text').addEventListener('input', () => { clearTimeout(burnT); burnT = setTimeout(() => { update(); burn(); }, 350); });
  $('#engr-file').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    logoUrl = URL.createObjectURL(f);
    update(); setTimeout(burn, 60);
  });
  spots.addEventListener('click', e => {
    const b = e.target.closest('.spot');
    if (!b) return;
    const r = $(`input[name="place"][value="${b.dataset.spot}"]`, form);
    r.checked = true;
    r.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const thumbAlt = th => th.dataset.alt || `${m.name}, ${low($('img', th).alt)}`;
  // набор фото следует за основным цветом; если фото этого цвета нет — остаётся набор цвета по умолчанию
  let shotColour = shotBtns.length ? BAGS[m.colors[0]].main : null;
  function syncShots(main) {
    if (!shotBtns.length) return;
    const want = hasShots(main) ? main : BAGS[m.colors[0]].main;
    if (want === shotColour) return;
    shotColour = want;
    shotBtns.forEach(b => {
      b.hidden = b.dataset.colour !== want;
      const i = $('img', b);
      if (!b.hidden && i.dataset.src) { i.src = i.dataset.src; delete i.dataset.src; }
    });
    const lead = shotBtns.find(b => !b.hidden);
    lead.after(...$$('.thumb--vid', box)); // ролик всегда сразу после первого фото
    if (view === 'photo') lead.click(); else syncCount();
  }
  // цвет без своих кадров или гравировка показываются на вырезке, в остальном — фото из папок
  function syncView(s) {
    const key = `${s.main}|${s.engr !== 'no'}`, changed = key !== lookKey;
    lookKey = key;
    const needCut = s.engr !== 'no' || !hasShots(s.main);
    if (changed && needCut && view !== 'cut') cutBtn.click();
    syncShots(s.main);
    if (changed && !needCut && view === 'cut') shotBtns.find(b => !b.hidden).click();
    cutBtn.hidden = !needCut && view !== 'cut';
    // превью цвета в конструкторе на телефоне: фото этой расцветки, если оно есть
    if (!needCut && prevImg) {
      const lead = shotBtns.find(b => !b.hidden);
      prevCv.hidden = true; prevImg.hidden = false; prevImg.removeAttribute('srcset'); prevImg.src = lead.dataset.src;
    }
  }
  $$('.thumb', box).forEach(th => th.addEventListener('click', () => {
    $$('.thumb', box).forEach(x => x.setAttribute('aria-pressed', String(x === th)));
    view = th.dataset.video ? 'video' : th.dataset.src === 'cut' ? 'cut' : 'photo';
    pimg.hidden = view === 'video';
    cv.hidden = true;
    vid.hidden = view !== 'video';
    if (view === 'video') {
      if (vid.getAttribute('src') !== th.dataset.video) { vid.poster = poster(th.dataset.video); vid.src = th.dataset.video; }
      note.textContent = '';
      const p = vid.play(); if (p && p.catch) p.catch(() => { /* автоплей заблокирован — есть кнопки управления */ });
    } else vid.pause();
    if (view === 'cut') { pimg.classList.add('is-cut'); lastLook = ''; }
    else if (view === 'photo') {
      pimg._swap = (pimg._swap || 0) + 1; // ещё не догрузившаяся вырезка не должна перекрыть выбранное фото
      pimg.classList.remove('is-cut'); pimg.removeAttribute('srcset');
      if (th.dataset.srcset) pimg.srcset = th.dataset.srcset;
      pimg.src = th.dataset.src; pimg.alt = thumbAlt(th); note.textContent = '';
    }
    pimg.classList.toggle('is-tall', view === 'photo' && 'tall' in th.dataset); // вертикальный кадр — целиком, без обрезки
    update(); syncCount();
  }));
  // ---- листание: стрелки, клавиши, свайп (зажатие ЛКМ или палец), ПКМ — на весь экран ----
  const cnt = $('#pdp-count');
  const vis = () => $$('.thumb', box).filter(x => !x.hidden); // у расцветок свои наборы: считаем только видимые
  const idxNow = () => Math.max(0, vis().findIndex(x => x.getAttribute('aria-pressed') === 'true'));
  const syncCount = () => { cnt.textContent = `${idxNow() + 1} / ${vis().length}`; };
  function go(d) {
    const thumbs = vis(), th = thumbs[(idxNow() + d + thumbs.length) % thumbs.length], bar = th.parentElement;
    stage.dataset.dir = d > 0 ? 'l' : 'r';
    th.click();
    bar.scrollTo({ left: th.offsetLeft - (bar.clientWidth - th.clientWidth) / 2, behavior: 'smooth' });
    stage.classList.remove('is-slide'); void stage.offsetWidth; stage.classList.add('is-slide');
  }
  $('#pdp-prev').addEventListener('click', () => go(-1));
  $('#pdp-next').addEventListener('click', () => go(1));
  stage.addEventListener('keydown', e => { if (e.target !== stage) return; if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } });
  const openLB = () => {
    const list = vis().filter(x => !x.dataset.video), tint = getComputedStyle(stage).backgroundColor;
    lightbox(list.map(th => th.dataset.src === 'cut'
      ? { src: cutUrl ? cv.toDataURL('image/png') : img(shownCut), alt: pimg.alt || m.name, tint }
      : { src: th.dataset.src, alt: thumbAlt(th) }), Math.max(0, list.findIndex(x => x.getAttribute('aria-pressed') === 'true')));
  };
  $('#pdp-zoom').addEventListener('click', () => { if (view !== 'video') openLB(); });
  stage.addEventListener('contextmenu', e => { if (view === 'video' || e.target.closest('video')) return; e.preventDefault(); openLB(); });
  let sx = 0, sy = 0, sid = null, dragged = false, swallow = false;
  const dragEls = [pimg, cv];
  stage.addEventListener('pointerdown', e => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('.spot,.pdp__arrow,.pdp__zoom,video')) return;
    sx = e.clientX; sy = e.clientY; sid = e.pointerId; dragged = false;
  });
  stage.addEventListener('pointermove', e => {
    if (sid !== e.pointerId) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!dragged && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) { dragged = true; stage.classList.add('is-drag'); try { stage.setPointerCapture(sid); } catch (err) { /* ok */ } }
    if (dragged) dragEls.forEach(el => { el.style.transform = `translateX(${dx * 0.55}px)`; });
  });
  const dragEnd = e => {
    if (sid !== e.pointerId) return;
    const dx = e.clientX - sx;
    sid = null; stage.classList.remove('is-drag');
    dragEls.forEach(el => { el.style.transform = ''; });
    if (dragged) { swallow = true; setTimeout(() => { swallow = false; }, 60); if (e.type === 'pointerup' && Math.abs(dx) > 55) go(dx < 0 ? 1 : -1); }
    dragged = false;
  };
  stage.addEventListener('pointerup', dragEnd);
  stage.addEventListener('pointercancel', dragEnd);

  // ---- «Another place»: покупатель сам ставит точку гравировки на сумке ----
  stage.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !picking() || free.dataset.drag || e.target.closest('button,.pick')) { ghost.hidden = true; return; }
    const ok = insideAt(evFrac(e), 0.004), r = stage.getBoundingClientRect();
    ghost.hidden = false; ghost.classList.toggle('is-no', !ok);
    ghost.style.left = e.clientX - r.left + 'px'; ghost.style.top = e.clientY - r.top + 'px';
  });
  stage.addEventListener('pointerleave', () => { ghost.hidden = true; });
  stage.addEventListener('click', e => {
    if (swallow) { e.stopPropagation(); return; }
    if (!picking() || e.target.closest('button,video')) return;
    const f = evFrac(e);
    if (!insideAt(f, 0.004)) { pick.classList.remove('is-nope'); void pick.offsetWidth; pick.classList.add('is-nope'); return; }
    freeUV = toUV(f);
    ghost.hidden = true;
    update(); burn();
  });
  free.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); free.dataset.drag = '1'; try { free.setPointerCapture(e.pointerId); } catch (err) { /* ok */ } });
  free.addEventListener('pointermove', e => {
    if (!free.dataset.drag) return;
    const f = evFrac(e);
    if (insideAt(f, 0.004)) { freeUV = toUV(f); placeEngraving(curS); }
  });
  const dropFree = () => { delete free.dataset.drag; };
  free.addEventListener('pointerup', dropFree); free.addEventListener('pointercancel', dropFree);
  syncCount();

  // место гравировки для менеджера: номер места или своя точка; координаты в долях габарита сумки (0–1 от левого верхнего угла)
  function placeOf(s) {
    if (s.engr === 'no') return null;
    const custom = s.place === 'other', f = custom ? (freeUV ? snapIn(fromUV(freeUV)) : null) : spotFrac(+s.place);
    if (!f) return { mode: 'custom', set: false };
    const uv = toUV(f), r = v => Math.round(v * 1000) / 1000;
    return { mode: custom ? 'custom' : 'spot', spot: custom ? null : +s.place, set: true, onBag: { x: r(uv[0]), y: r(uv[1]) }, onPhoto: { x: r(f[0]), y: r(f[1]), image: shownCut }, hint: 'onBag x,y: 0–1 from the top-left corner of the bag; 0.5, 0.5 is the centre' };
  }
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  // картинка для менеджера: сумка в выбранном цвете и метка гравировки на нужном месте
  async function snapshot(s, pl) {
    try {
      const W = 1200, H = 900, c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d');
      x.fillStyle = getComputedStyle(stage).backgroundColor; x.fillRect(0, 0, W, H);
      const bw = W * 0.94, bh = H * 0.94, ih = Math.min(bh, bw / 1.5), iw = ih * 1.5, il = W * 0.03 + (bw - iw) / 2, it = H * 0.03 + (bh - ih) / 2;
      // картинка заказа всегда в выбранном цвете, даже если на сцене сейчас фото
      const src = view === 'cut' ? shownCut : pickSrc(s), recoloured = view === 'cut' ? (cutUrl ? cv : null) : await painted(src, s.main).catch(() => null);
      x.drawImage(recoloured || await loadImg(img(src)), il, it, iw, ih);
      if (pl && pl.set) {
        const X = il + pl.onPhoto.x * iw, Y = it + pl.onPhoto.y * ih, light = LIGHT_ON.includes(s.main), fac = ESIZES[s.esize];
        x.textAlign = 'center'; x.textBaseline = 'middle';
        if (s.engr === 'text') {
          const f = FONTS[s.font], txt = s.text || 'A.B.';
          x.font = `${Math.round(iw * 0.045 * f.k * fac)}px ${f.f}`;
          x.fillStyle = light ? 'rgba(236,214,182,.9)' : 'rgba(40,18,6,.88)';
          x.fillText(f.u ? txt.toUpperCase() : txt, X, Y);
        } else if (logoUrl) {
          const li = await loadImg(logoUrl), lw = iw * 0.16, lh = lw * li.naturalHeight / li.naturalWidth;
          x.globalAlpha = 0.85; x.drawImage(li, X - lw / 2, Y - lh / 2, lw, lh); x.globalAlpha = 1;
        }
        x.lineWidth = 4; x.strokeStyle = '#C9822B';
        x.beginPath(); x.arc(X, Y, 34, 0, 6.2832); x.stroke();
        x.beginPath(); x.moveTo(X - 46, Y); x.lineTo(X - 24, Y); x.moveTo(X + 24, Y); x.lineTo(X + 46, Y); x.moveTo(X, Y - 46); x.lineTo(X, Y - 24); x.moveTo(X, Y + 24); x.lineTo(X, Y + 46); x.stroke();
      }
      return c.toDataURL('image/jpeg', 0.82);
    } catch (e) { return null; }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const out = $('#pdp-done'), s = read(), btn = $('button[type="submit"]', form);
    const stop = (h, x, el) => { out.innerHTML = `<div class="ordered"><b>${h}</b><span>${x}</span></div>`; if (el) el.focus(); };
    if (s.engr !== 'no' && s.place === 'other' && !freeUV) {
      stop(t('Mark the engraving spot'), t('Click on the bag in the photo where you want the engraving.'));
      if (view !== 'cut') cutBtn.click();
      stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const file = s.engr === 'logo' ? $('#engr-file').files[0] : null;
    if (s.size === 'custom') return stop(t('Custom size'), t('Send us the size you need first. We will reply with the price and timing.'), $('#size-custom button'));
    if (s.engr === 'text' && !s.text) return stop(t('Add the engraving text'), t('Type the text to engrave, or choose None.'), $('#engr-text'));
    if (s.engr === 'logo' && !file) return stop(t('Add your logo'), t('Choose an image file to engrave, or choose None.'), $('#engr-file'));
    if (file && file.size > window.CART.MAX_FILE) return stop(t('The file is too large'), t('Please choose an image up to 5 MB.'), $('#engr-file'));
    btn.disabled = true;
    try {
      const pl = placeOf(s), shot = await snapshot(s, pl), pv = shot ? await (await fetch(shot)).blob() : null;
      await window.CART.add({
        model: m.id, size: s.size, extra: s.extra, leather: s.leather, main: s.main, second: s.second,
        engraving: s.engr === 'no' ? null : { type: s.engr, text: s.text, size: s.esize, font: FONTS[s.font].n, logoText: $('#engr-ltext').value, place: { spot: pl.spot, onBag: pl.onBag } },
      }, pv, file);
      out.innerHTML = `<div class="ordered"><b>${t('Added to your bag')}</b><span>${t('You can add another bag or pay now.')}</span><a class="btn btn--block" href="cart">${t('Go to your bag')} <span class="ar" aria-hidden="true"></span></a></div>`;
    } catch (err) { stop(t('The bag was not added'), esc(err.message)); }
    btn.disabled = false;
  });
  update();
  addEventListener('resize', () => { placeEngraving(read()); });
  if (G && !reduce) {
    G.from('#pdp-stage', { scale: 0.97, duration: 1, ease: 'expo.out' });
    G.from($$('.pdp__title, .opt', box), { y: 34, duration: 1, ease: 'expo.out', stagger: 0.05 });
  }

  repaint.push(() => update());
  /* телефон: липкая полоса заказа — цена всегда видна, кнопка ведёт к форме */
  const bar = document.createElement('div');
  bar.className = 'pdpbar';
  bar.innerHTML = `<span class="pdpbar__txt"><b class="pdpbar__name">${m.name}</b><i class="pdpbar__sum"></i></span><button type="button" class="pdpbar__btn">${t('Order')}</button>`;
  document.body.appendChild(bar);
  document.documentElement.classList.add('has-pdpbar');
  const barSum = () => { $('.pdpbar__sum', bar).textContent = $('#pdp-price').textContent.trim(); };
  barSum();
  new MutationObserver(barSum).observe($('#pdp-price'), { childList: true, characterData: true, subtree: true });
  $('.pdpbar__btn', bar).addEventListener('click', () => scrollToEl($('#pdp-form button[type=submit]')));
})();
