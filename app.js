(() => {
  const { RATE, ENGRAVE, PALETTE, BAGS, MODELS, CATS, META, FONTS, FONTS_CSS, SPOTS, LEATHERS, HERO } = window.SITE;
  const BBOX = window.BBOX || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const G = window.gsap, ST = window.ScrollTrigger;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (G && ST) G.registerPlugin(ST);

  const byId = Object.fromEntries(MODELS.map(m => [m.id, m]));
  const PAL = Object.fromEntries(PALETTE.map(p => [p.k, p]));
  // Валюта: по региону посетителя (Румыния → леи, остальная Европа → евро), можно переключить в шапке
  const CUR = (() => {
    try { const v = localStorage.getItem('abs-cur'); if (v === 'EUR' || v === 'RON') return v; } catch (e) { /* хранилище недоступно */ }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const langs = (navigator.languages || [navigator.language || '']).join(',');
    return tz === 'Europe/Bucharest' || /(^|,)ro\b/i.test(langs) ? 'RON' : 'EUR';
  })();
  const group = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  const round5 = v => v >= 100 ? Math.round(v / 5) * 5 : Math.round(v);
  const cv = l => CUR === 'RON' ? Math.round(l) : round5(l / RATE); // цена в леях → валюта показа
  const ce = e => CUR === 'RON' ? Math.round(e * RATE) : e;          // цена в евро → валюта показа
  const fmt = v => group(v) + (CUR === 'RON' ? '\u00A0lei' : '\u00A0€');
  const lei = l => fmt(cv(l));
  const eur = e => fmt(ce(e));
  const img = id => `img/${id}.webp`;
  const ss = id => `img/m/${id}.webp 800w, img/${id}.webp 1600w`; // лёгкая версия для телефонов
  const small = () => innerWidth < 760;
  // Шапка: 'menu' — минимальная с полноэкранным меню (новая), 'classic' — разделы в строке (старая). Для A/B-теста.
  const HDR = (() => {
    try { const v = localStorage.getItem('abs-hdr'); if (v === 'menu' || v === 'classic') return v; } catch (e) { /* хранилище недоступно */ }
    return window.SITE.HEADER || 'menu';
  })();
  document.documentElement.dataset.hdr = HDR;
  const colorName = id => { const b = BAGS[id]; return PAL[b.main].n + (b.second ? ' + ' + PAL[b.second].n.toLowerCase() : ''); };
  const altOf = id => `${byId[BAGS[id].model].name} leather bag in ${colorName(id).toLowerCase()}`;
  const fit = (el, maxW, maxH, min = 40) => {
    el.style.fontSize = '100px';
    const w = el.offsetWidth || 1;
    el.style.fontSize = Math.max(min, Math.min(maxH, 100 * maxW / w)) + 'px';
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (!reduce && window.Lenis && !matchMedia('(pointer: coarse)').matches) {
    lenis = new window.Lenis({ lerp: 0.09 });
    if (G && ST) {
      lenis.on('scroll', ST.update);
      G.ticker.add(t => lenis.raf(t * 1000));
      G.ticker.lagSmoothing(0);
    } else {
      const loop = t => { lenis.raf(t); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
  }
  const hdrH = () => $('#hdr').offsetHeight;
  const scrollToEl = (el, smooth = true) => {
    if (lenis) lenis.scrollTo(el, { offset: -(hdrH() + 12), immediate: !smooth });
    else window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - hdrH() - 12, behavior: smooth && !reduce ? 'smooth' : 'auto' });
  };
  const jumpTop = () => { if (lenis) lenis.scrollTo(0, { immediate: true, force: true }); else window.scrollTo(0, 0); };

  /* ---------- header ---------- */
  const hdr = $('#hdr'), hero = $('#top'), menuBtn = $('.hdr__menu'), mnav = $('#mnav');
  let current = null;
  const syncHeader = () => hdr.classList.toggle('is-solid', current !== 'home' || window.scrollY > hero.offsetHeight - 90);
  addEventListener('scroll', syncHeader, { passive: true });
  const setMenu = open => {
    mnav.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    $('.hdr__menu-label', menuBtn).textContent = open ? 'Close' : 'Menu';
    hdr.classList.toggle('is-open', open);
    document.documentElement.classList.toggle('is-locked', open);
    if (lenis) open ? lenis.stop() : lenis.start();
    if (open && G && !reduce) G.fromTo($$('.mnav__list > a, .mnav__sub'), { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.8, ease: 'expo.out', stagger: 0.05 });
  };
  menuBtn.addEventListener('click', () => setMenu(mnav.hidden));
  addEventListener('keydown', e => { if (e.key === 'Escape' && !mnav.hidden) setMenu(false); });
  // полноэкранное меню: при наведении на раздел справа меняется сумка и фон
  const mPic = $('.mnav__pic img'), mBox = $('.mnav__pic');
  $$('.mnav__list > a').forEach(a => a.addEventListener('pointerenter', () => {
    $$('.mnav__list > a').forEach(x => x.classList.toggle('is-hover', x === a));
    mBox.style.setProperty('--mc', a.dataset.c);
    const photo = !!a.dataset.photo, src = photo ? `img/${a.dataset.photo}.webp` : img(a.dataset.pic);
    if (mPic.getAttribute('src') === src) return;
    const swap = () => { mPic.src = src; mBox.classList.toggle('is-photo', photo); };
    if (G && !reduce) G.to(mPic, { opacity: 0, x: -30, duration: 0.18, onComplete: () => { swap(); G.fromTo(mPic, { opacity: 0, x: 40 }, { opacity: 1, x: 0, duration: 0.6, ease: 'expo.out' }); } });
    else swap();
  }));

  /* ---------- cards & grids ---------- */
  function cardHTML(m) {
    const id = m.colors[0], b = BAGS[id];
    const dots = m.colors.map((cid, k) => `<button type="button" class="dot" style="--c:${PAL[BAGS[cid].main].c};background-image:url(${PAL[BAGS[cid].main].img});background-size:cover" aria-label="${colorName(cid)}" aria-pressed="${k === 0}" data-id="${cid}"></button>`).join('');
    return `<article class="card" data-cat="${m.cat}" data-lk="${m.lk.join(' ')}" style="--tint:${b.tint};--deep:${b.dark}">
      <a class="card__link" href="#bag-${m.id}">
        <span class="card__img"><img src="${img(id)}" srcset="${ss(id)}" sizes="(max-width: 760px) 92vw, (max-width: 1100px) 46vw, 31vw" alt="${altOf(id)}" width="1600" height="1067" loading="lazy" decoding="async"><img class="card__alt" src="img/g/${m.id}-1.webp" alt="" loading="lazy" decoding="async"></span>
        <span class="card__row"><span class="card__name">${m.name}</span><span class="card__price">${lei(m.price)}</span></span>
        <span class="card__spec">${m.type} · ${m.leather}<br>${m.sizes[0].dims}</span>
      </a>
      <div class="dots" role="group" aria-label="${m.name} colours">${dots}<span class="card__color">${colorName(id)}</span></div>
    </article>`;
  }
  $$('[data-grid]').forEach(g => {
    const c = g.dataset.grid;
    const list = (c === 'all' || c === 'catalogue') ? MODELS : MODELS.filter(m => m.cat === c);
    g.innerHTML = list.map(cardHTML).join('');
  });
  function swapImg(el, id) {
    const p = new Image();
    p.src = img(id);
    const done = () => {
      el.src = p.src;
      if (el.hasAttribute('srcset')) el.srcset = ss(id);
      el.alt = altOf(id);
      if (G && !reduce) G.fromTo(el, { opacity: 0, scale: 0.95 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'expo.out' });
    };
    (p.decode ? p.decode() : Promise.resolve()).then(done, done);
  }
  document.addEventListener('click', e => {
    const btn = e.target.closest('.card .dot');
    if (!btn) return;
    const card = btn.closest('.card'), id = btn.dataset.id, b = BAGS[id];
    $$('.dot', card).forEach(d => d.setAttribute('aria-pressed', String(d === btn)));
    card.style.setProperty('--tint', b.tint);
    card.style.setProperty('--deep', b.dark);
    $('.card__color', card).textContent = colorName(id);
    swapImg($('.card__img img', card), id);
  });

  // фильтры: категория и (в каталоге) тип кожи
  function applyFilter(grid, upd = {}) {
    const st = Object.assign({ cat: grid.dataset.fcat || 'all', leather: grid.dataset.flk || '' }, upd);
    grid.dataset.fcat = st.cat;
    grid.dataset.flk = st.leather || '';
    const sec = grid.closest('section');
    $$('.chip[data-cat]', sec).forEach(c => c.setAttribute('aria-pressed', String(c.dataset.cat === st.cat)));
    $$('.chip[data-leather]', sec).forEach(c => c.setAttribute('aria-pressed', String(c.dataset.leather === st.leather)));
    const cards = $$('.card', grid);
    cards.forEach(c => { c.hidden = (st.cat !== 'all' && c.dataset.cat !== st.cat) || (st.leather && !c.dataset.lk.split(' ').includes(st.leather)); });
    const vis = cards.filter(c => !c.hidden);
    const cnt = $('.listing__count', sec);
    if (cnt) cnt.textContent = vis.length;
    if (G && !reduce && vis.length) G.fromTo(vis, { y: 40 }, { y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.04 });
    if (ST) ST.refresh();
  }
  document.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    const grid = $('[data-grid]', chip.closest('section'));
    if (chip.dataset.cat) applyFilter(grid, { cat: chip.dataset.cat });
    if (chip.dataset.leather) applyFilter(grid, { leather: grid.dataset.flk === chip.dataset.leather ? '' : chip.dataset.leather });
  });

  /* ---------- category line-ups: bags shown side by side, scaled to real width ---------- */
  function renderLineup(el) {
    const cat = el.dataset.lineup;
    const list = cat === 'catalogue' ? ['bison', 'cambridge', 'jacob', 'rome', 'buffett', 'bronx', 'praktik'].map(id => byId[id]) : MODELS.filter(m => m.cat === cat);
    const cs = getComputedStyle(el);
    const W = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const small = innerWidth < 760, gap = small ? 10 : 34;
    const items = list.map(m => { const id = m.colors[0], bb = BBOX[id] || [0.1, 0.1, 0.9, 0.94]; return { m, id, bb, fw: bb[2] - bb[0], fh: bb[3] - bb[1] }; });
    const sumW = items.reduce((s, i) => s + i.m.w, 0);
    let k = (W - gap * (items.length - 1)) / sumW;
    const maxH = Math.min(innerHeight * 0.42, 440);
    items.forEach(i => { const per = (i.m.w / i.fw) / 1.5 * i.fh; if (per * k > maxH) k = maxH / per; });
    if (small) k = Math.max(k, 3.4);
    el.innerHTML = items.map(i => {
      const iw = i.m.w * k / i.fw, ih = iw / 1.5;
      const ml = -i.bb[0] * iw + gap / 2, mr = -(1 - i.bb[2]) * iw + gap / 2;
      return `<a class="lu" href="#bag-${i.m.id}" style="width:${iw.toFixed(1)}px;margin-left:${ml.toFixed(1)}px;margin-right:${mr.toFixed(1)}px">
        <span class="lu__pic" style="height:${(i.bb[3] * ih).toFixed(1)}px"><img src="${img(i.id)}" srcset="${ss(i.id)}" sizes="${Math.ceil(iw)}px" alt="${altOf(i.id)}" width="${Math.round(iw)}" height="${Math.round(ih)}" style="width:${iw.toFixed(1)}px;height:${ih.toFixed(1)}px" loading="lazy" decoding="async"></span>
        <span class="lu__cap"><b>${i.m.name}</b><span>${i.m.w} cm wide</span><span class="lu__price">${lei(i.m.price)}</span></span></a>`;
    }).join('');
    el.classList.toggle('is-scroll', el.scrollWidth > el.clientWidth + 2);
    if (G && !reduce) G.from($$('.lu__pic img', el), { y: 60, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.06, clearProps: 'transform,opacity' });
  }

  /* ---------- hero "video": bags and colours change fast ---------- */
  const heroLine = $('.hero__name-line');
  const fitHero = () => { if (current === 'home') fit(heroLine, innerWidth * 0.96, hero.clientHeight * 0.62); };
  (function initHero() {
    const imgs = $$('.hero__bag'), cnt = $('.hero__count b'), bar = $('.hero__progress i'), tgl = $('.hero__toggle'), now = $('.hero__now');
    const N = HERO.length, STEP = 950;
    $('.hero__count span').textContent = String(N).padStart(2, '0');
    const pre = HERO.map(id => { const im = new Image(); im.decoding = 'async'; im.src = small() ? `img/m/${id}.webp` : img(id); return im; });
    let i = 0, on = 0, playing = !reduce, inView = true, timer = 0;
    function setName(txt) {
      heroLine.innerHTML = [...txt.toUpperCase()].map(c => `<span>${c}</span>`).join('');
      fitHero();
      if (G && !reduce) G.fromTo(heroLine.children, { yPercent: 108 }, { yPercent: 0, duration: 0.7, ease: 'expo.out', stagger: 0.028 });
    }
    function step(k) {
      i = (k + N) % N;
      const id = HERO[i], b = BAGS[id], m = byId[b.model];
      const next = imgs[1 - on], prev = imgs[on];
      next.src = pre[i].src;
      next.alt = altOf(id);
      next.removeAttribute('aria-hidden');
      prev.setAttribute('aria-hidden', 'true');
      prev.alt = '';
      if (G && !reduce) {
        G.killTweensOf([next, prev]);
        G.fromTo(next, { opacity: 0, scale: 0.92, yPercent: 3 }, { opacity: 1, scale: 1, yPercent: 0, duration: 0.6, ease: 'expo.out' });
        G.to(prev, { opacity: 0, scale: 1.04, duration: 0.25, ease: 'power2.in' });
      } else { next.style.opacity = 1; prev.style.opacity = 0; }
      on = 1 - on;
      hero.style.setProperty('--stage', b.dark);
      setName(m.name);
      now.setAttribute('href', `#bag-${m.id}`);
      $('.hero__now-model', now).textContent = m.name;
      $('.hero__now-sub', now).textContent = `${colorName(id)} · ${lei(m.price)}`;
      cnt.textContent = String(i + 1).padStart(2, '0');
      bar.style.transform = `scaleX(${(i + 1) / N})`;
    }
    function schedule() {
      clearTimeout(timer);
      if (!playing || !inView) return;
      timer = setTimeout(() => {
        const n = (i + 1) % N;
        if (!pre[n].complete) { schedule(); return; }
        step(n);
        schedule();
      }, STEP);
    }
    tgl.addEventListener('click', () => {
      if (reduce) { step(i + 1); return; }
      playing = !playing;
      tgl.textContent = playing ? 'Pause' : 'Play';
      tgl.setAttribute('aria-pressed', String(!playing));
      schedule();
    });
    if (reduce) tgl.textContent = 'Next';
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; schedule(); }).observe(hero);
    document.addEventListener('visibilitychange', () => { inView = !document.hidden; schedule(); });
    schedule();
    if (G && !reduce) {
      G.to('.hero__scroll', { y: () => -hero.offsetHeight * 0.14, scale: 0.88, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
      G.to('.hero__name', { yPercent: 18, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
      if (matchMedia('(pointer: fine)').matches) {
        const tilt = $('.hero__tilt'), nameWrap = $('.hero__name');
        const tx = G.quickTo(tilt, 'x', { duration: 0.9, ease: 'power3' });
        const ry = G.quickTo(tilt, 'rotationY', { duration: 0.9, ease: 'power3' });
        const rx = G.quickTo(tilt, 'rotationX', { duration: 0.9, ease: 'power3' });
        const nx = G.quickTo(nameWrap, 'x', { duration: 1.2, ease: 'power3' });
        hero.addEventListener('pointermove', e => {
          const r = hero.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
          tx(px * 34); ry(px * 12); rx(-py * 7); nx(-px * 70);
        });
        hero.addEventListener('pointerleave', () => { tx(0); ry(0); rx(0); nx(0); });
      }
    }
  })();

  /* ---------- showroom carousel ---------- */
  const show = (function initShow() {
    const sec = $('#collection'), stage = $('.show__stage'), track = $('.show__track'), nameSpan = $('.show__name span');
    const ui = { idx: $('.show__idx b'), type: $('.show__type'), title: $('.show__title'), spec: $('.show__spec'), colors: $('.show__colors'), price: $('.show__price'), color: $('.show__color'), view: $('.show__view') };
    const n = MODELS.length;
    $('.show__total').textContent = String(n).padStart(2, '0');
    const slides = MODELS.map(m => {
      const el = document.createElement('div');
      el.className = 'slide';
      const im = document.createElement('img');
      im.src = img(m.colors[0]); im.srcset = ss(m.colors[0]); im.sizes = '(max-width: 760px) 90vw, 58vw'; im.alt = altOf(m.colors[0]); im.width = 1600; im.height = 1067; im.draggable = false; im.decoding = 'async';
      el.appendChild(im);
      track.appendChild(el);
      return { el, im, c: 0 };
    });
    let cur = 0, target = 0, idx = -1, drag = null, running = false;
    const sp = () => innerWidth < 760 ? innerWidth * 0.92 : Math.min(innerWidth * 0.43, 1000);
    const wrapD = d => { const r = ((d % n) + n) % n; return r > n / 2 ? r - n : r; };
    const fitName = () => { if (current === 'home') fit(nameSpan, innerWidth * 0.98, stage.clientHeight * 0.72); };
    function setInfo() {
      const m = MODELS[idx], s = slides[idx], id = m.colors[s.c], b = BAGS[id];
      sec.style.setProperty('--tint', b.tint);
      sec.style.setProperty('--deep', b.dark);
      nameSpan.textContent = m.name.toUpperCase();
      fitName();
      ui.idx.textContent = String(idx + 1).padStart(2, '0');
      ui.type.textContent = m.type;
      ui.title.textContent = m.name;
      ui.spec.textContent = [m.leather, m.sizes[0].dims, m.lead ? 'Made to order in ' + m.lead.toLowerCase() : 'Made to order'].join(' · ');
      ui.price.textContent = lei(m.price);
      ui.color.textContent = colorName(id);
      ui.view.setAttribute('href', `#bag-${m.id}`);
      ui.colors.innerHTML = m.colors.map((cid, k) => `<button type="button" class="dot" style="--c:${PAL[BAGS[cid].main].c};background-image:url(${PAL[BAGS[cid].main].img});background-size:cover" aria-label="${colorName(cid)}" aria-pressed="${k === s.c}" data-k="${k}"></button>`).join('');
    }
    function layout() {
      const s = sp();
      for (let i = 0; i < n; i++) {
        const d = wrapD(i - cur), a = Math.abs(d);
        const sc = a < 1 ? 1 - a * 0.5 : Math.max(0.3, 0.5 - (a - 1) * 0.12);
        const op = a < 1 ? 1 - a * 0.42 : Math.max(0, 0.58 - (a - 1) * 0.58);
        const st = slides[i].el.style;
        st.transform = `translate3d(${(d * s).toFixed(1)}px,0,0) scale(${sc.toFixed(3)})`;
        st.opacity = op.toFixed(3);
        st.zIndex = String(50 - Math.round(a * 10));
        st.visibility = a > 2.2 ? 'hidden' : 'visible';
      }
      nameSpan.parentElement.style.transform = `translate3d(${(-(cur - Math.round(cur)) * s * 0.5).toFixed(1)}px,0,0)`;
      const i = ((Math.round(cur) % n) + n) % n;
      if (i !== idx) { idx = i; setInfo(); }
    }
    function loop() {
      if (!drag) {
        cur += (target - cur) * (reduce ? 1 : 0.1);
        if (Math.abs(target - cur) < 0.001) cur = target;
      }
      layout();
      if (drag || cur !== target) requestAnimationFrame(loop); else running = false;
    }
    const kick = () => { if (!running) { running = true; requestAnimationFrame(loop); } };
    const go = k => { target = k; kick(); };
    stage.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button')) return;
      drag = { x: e.clientX, start: cur, moved: false };
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('is-drag');
      kick();
    });
    stage.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 5) drag.moved = true;
      cur = drag.start - dx / sp();
    });
    const end = e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, base = Math.round(drag.start);
      let t = Math.round(cur);
      if (t === base && Math.abs(dx) > 40) t = base + (dx < 0 ? 1 : -1);
      if (!drag.moved) {
        const hit = document.elementsFromPoint(e.clientX, e.clientY).find(el => el.classList && el.classList.contains('slide'));
        const i = slides.findIndex(s => s.el === hit);
        if (i >= 0) t = base + wrapD(i - base);
      }
      drag = null;
      stage.classList.remove('is-drag');
      go(t);
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    $('.show__arrow--prev').addEventListener('click', () => go(Math.round(target) - 1));
    $('.show__arrow--next').addEventListener('click', () => go(Math.round(target) + 1));
    stage.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(Math.round(target) + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(Math.round(target) - 1); }
    });
    ui.colors.addEventListener('click', e => {
      const btn = e.target.closest('.dot');
      if (!btn) return;
      const s = slides[idx], k = +btn.dataset.k;
      if (k === s.c) return;
      s.c = k;
      swapImg(s.im, MODELS[idx].colors[k]);
      setInfo();
    });
    layout();
    return { layout, fitName };
  })();

  /* ---------- product page: configurator from the brief ---------- */
  let fontsLoaded = false;
  const loadFonts = () => {
    if (fontsLoaded) return;
    fontsLoaded = true;
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = FONTS_CSS;
    document.head.appendChild(l);
  };
  const ESIZES = [['s', 'Small', 0.75], ['m', 'Medium', 0.95], ['l', 'Large', 1.2]];
  const LIGHT_ON = ['black', 'chocolate', 'navy', 'green', 'wine', 'denim', 'olive'];
  const EXAMPLES = [3, 4, 5, 6, 7, 8];
  let preLeather = null;
  const radio = (name, value, checked, inner, cls = 'row', aria = '') => `<label class="choice"><input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''}${aria ? ` aria-label="${aria}"` : ''}><span class="${cls}">${inner}</span></label>`;
  const swatch = (name, p, sel, lbl) => radio(name, p.k, sel === p.k, '', 'sw', `${lbl}: ${p.n}`).replace('class="sw"', `class="sw" style="--c:${p.c};background-image:url(${p.img})" title="${p.n}"`);

  function renderProduct(mid) {
    const m = byId[mid], first = BAGS[m.colors[0]];
    loadFonts();
    const box = $('#pdp');
    const leatherDefault = preLeather || (first.leather ? first.leather.toLowerCase() : 'crazy-horse');
    const sizeAdd = s => s.add === null ? '<em>Price on request</em>' : s.add ? `<em>+${lei(m.price * s.add)}</em>` : '<em>Included</em>';
    const catModels = MODELS.filter(x => x.cat === m.cat);
    box.innerHTML = `
      <nav class="crumbs" aria-label="Breadcrumb"><a href="#home">Home</a><span aria-hidden="true">/</span><a href="#catalogue">Catalogue</a><span aria-hidden="true">/</span><a href="#${CATS[m.cat].route}">${CATS[m.cat].name}</a><span aria-hidden="true">/</span><span>${m.name}</span></nav>
      <div class="pdp__grid">
        <div class="pdp__media">
          <div class="pdp__stage" id="pdp-stage">
            <img class="is-cut" id="pdp-img" src="${img(m.colors[0])}" srcset="${ss(m.colors[0])}" sizes="(max-width: 1100px) 94vw, 56vw" alt="${altOf(m.colors[0])}" width="1600" height="1067">
            <p class="engr" id="pdp-engr" hidden></p>
            <img class="engr-logo" id="pdp-logo" alt="" hidden>
            <div class="spots" id="pdp-spots" hidden>${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="spot" data-spot="${n}" aria-label="Engraving spot ${n}">${n}</button>`).join('')}</div>
            <i class="laser" id="pdp-laser" aria-hidden="true"></i>
            <p class="pdp__note" id="pdp-note"></p>
          </div>
          <div class="thumbs" role="group" aria-label="Photos">
            <button type="button" class="thumb is-cut" aria-pressed="true" data-src="cut"><img src="img/m/${m.colors[0]}.webp" alt="Product view"></button>
            ${[1, 2, 3].map(k => `<button type="button" class="thumb" aria-pressed="false" data-src="img/g/${m.id}-${k}.webp"><img src="img/g/${m.id}-${k}.webp" alt="Photo ${k}" loading="lazy"></button>`).join('')}
          </div>
        </div>
        <form class="pdp__panel" id="pdp-form" novalidate>
          <div class="pdp__title">
            <p class="lab">${m.type}</p>
            <h1>${m.name}</h1>
            <div class="pdp__price"><p class="price" id="pdp-price">${lei(m.price)}</p><p class="pdp__lead">Made to order${m.lead ? ' · ' + m.lead : ''}</p></div>
          </div>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>1</i>Bag type</span><span class="opt__val">${m.name}</span></span></legend>
            <div class="types">${catModels.map(x => `<a class="type" href="#bag-${x.id}"${x.id === m.id ? ' aria-current="page"' : ''}><img src="img/m/${x.colors[0]}.webp" alt="" loading="lazy">${x.name}</a>`).join('')}</div>
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>2</i>Size</span><span class="opt__val" id="v-size">${m.sizes[0].label}</span></span></legend>
            <div class="rows">${m.sizes.map((s, k) => radio('size', k, k === 0, `<span><b>${s.label}</b><small>${s.dims}</small></span>${sizeAdd(s)}`)).join('')}</div>
            ${m.extra ? `<label class="choice"><input type="checkbox" name="extra" value="1"><span class="row"><span><b>${m.extra.label}</b><small>Optional</small></span><em>+${eur(m.extra.eur)}</em></span></label>` : ''}
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>3</i>Leather</span><span class="opt__val" id="v-leather"></span></span></legend>
            <div class="minirows">${LEATHERS.map(([v, l]) => radio('leather', v, v === leatherDefault, `<b>${l}</b>`)).join('')}</div>
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>4</i>Main colour</span><span class="opt__val" id="v-main">${PAL[first.main].n}</span></span></legend>
            <div class="sws">${PALETTE.map(p => swatch('main', p, first.main, 'Main colour')).join('')}</div>
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>5</i>Secondary colour</span><span class="opt__val" id="v-second">${first.second ? PAL[first.second].n : 'None'}</span></span></legend>
            <div class="sws">${radio('second', '', !first.second, '', 'sw sw--none', 'Secondary colour: none').replace('class="sw sw--none"', 'class="sw sw--none" title="None"')}${PALETTE.map(p => swatch('second', p, first.second, 'Secondary colour')).join('')}</div>
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>6</i>Laser engraving</span><span class="opt__val">from ${eur(ENGRAVE.s)}</span></span></legend>
            <div class="seg seg--3">${radio('engr', 'no', true, '<b>None</b>')}${radio('engr', 'text', false, '<b>Text</b>')}${radio('engr', 'logo', false, '<b>Logo</b>')}</div>
            <div class="sub" id="engr-sub" hidden>
              <div><p class="sub__label">Where <span class="sub__hint">Pick a numbered spot on the photo or below</span></p>
                <div class="minirows">${[1, 2, 3, 4, 5, 6].map(n => radio('place', n, n === 1, `<b>Spot ${n}</b>`)).join('')}${radio('place', 'other', false, '<b>Another place</b>')}</div>
                <p class="sub__hint" id="place-other" hidden>Tell us where in the order comment, and we will agree the exact spot with you before engraving.</p></div>
              <div id="engr-text-opts">
                <div class="field"><label for="engr-text">Text</label><input id="engr-text" name="etext" type="text" maxlength="20" placeholder="Initials or a name" autocomplete="off"><small>Up to 20 characters</small></div>
                <div style="margin-top:18px"><p class="sub__label">Size</p><div class="minirows">${ESIZES.map(([v, l], k) => radio('esize', v, k === 0, `<b>${l}</b><em>${eur(ENGRAVE[v])}</em>`)).join('')}</div></div>
                <div style="margin-top:18px"><p class="sub__label">Font</p><div class="fonts10">${FONTS.map((f, k) => radio('font', k, k === 0, `<b style="font-family:${f.f.replace(/"/g, '')}${f.u ? ';text-transform:uppercase' : ''}">Ab</b><span>Font ${f.n}</span>`, 'fopt', `Font ${f.n}`)).join('')}</div></div>
              </div>
              <div id="engr-logo-opts" hidden>
                <div class="field"><label for="engr-file">Your logo or image</label><input id="engr-file" name="efile" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp"><small>PNG, JPG or SVG. A dark logo on a light background works best. ${eur(ENGRAVE.logo)}</small></div>
              </div>
            </div>
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>7</i>Delivery address</span></span></legend>
            <div class="addr">
              <div class="field full"><label for="a-name">Full name</label><input id="a-name" name="name" autocomplete="name" required></div>
              <div class="field"><label for="a-email">Email</label><input id="a-email" name="email" type="email" autocomplete="email" required></div>
              <div class="field"><label for="a-phone">Phone</label><input id="a-phone" name="phone" type="tel" autocomplete="tel"></div>
              <div class="field full"><label for="a-street">Street and house number</label><input id="a-street" name="street" autocomplete="address-line1" required></div>
              <div class="field"><label for="a-city">City</label><input id="a-city" name="city" autocomplete="address-level2" required></div>
              <div class="field"><label for="a-zip">Postal code</label><input id="a-zip" name="zip" autocomplete="postal-code" required></div>
              <div class="field full"><label for="a-country">Country</label><input id="a-country" name="country" autocomplete="country-name" required></div>
              <div class="field full"><label for="a-note">Order comment</label><input id="a-note" name="note" placeholder="Optional: engraving spot, gift wrap, anything else"></div>
            </div>
          </fieldset>
          <div class="sum" id="pdp-sum"></div>
          <button class="btn btn--block" type="submit">Place order <span class="ar" aria-hidden="true"></span></button>
          <p class="pdp__fine">Every bag is made to order. The colour of the finished bag may differ from the photos.</p>
          <div id="pdp-done" aria-live="polite"></div>
        </form>
      </div>
      <section class="sec tb" aria-labelledby="h-details">
        <h2 id="h-details">Details</h2>
        <ul class="feat">${m.features.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
      </section>
      <section class="pgal" aria-label="More photos">
        ${[1, 2, 3].map(k => `<figure class="frame"><img class="par" src="img/g/${m.id}-${k}.webp" alt="${m.name}, photo ${k}" loading="lazy"></figure>`).join('')}
      </section>
      <section class="sec tb" aria-labelledby="h-eg">
        <h2 id="h-eg">Engravings we have made</h2>
        <div class="eg">${EXAMPLES.map(k => `<figure class="frame"><img src="img/eg/${k}.webp" alt="Laser engraving on a finished leather bag" loading="lazy"></figure>`).join('')}</div>
      </section>
      <section class="sec sec--line" aria-labelledby="h-more">
        <div class="listing__head"><h2 id="h-more" class="listing__title">More ${CATS[m.cat].name.toLowerCase()}</h2><a class="btn btn--line" href="#${CATS[m.cat].route}">All ${CATS[m.cat].name.toLowerCase()} <span class="ar" aria-hidden="true"></span></a></div>
        <div class="grid">${catModels.filter(x => x.id !== m.id).slice(0, 3).map(cardHTML).join('')}</div>
      </section>`;

    const form = $('#pdp-form'), stage = $('#pdp-stage'), pimg = $('#pdp-img'), engr = $('#pdp-engr'), logo = $('#pdp-logo'), spots = $('#pdp-spots'), laser = $('#pdp-laser'), note = $('#pdp-note');
    let view = 'cut', shownCut = m.colors[0], burnT = 0, logoUrl = null;
    const read = () => {
      const fd = new FormData(form);
      return { size: +fd.get('size'), extra: fd.get('extra') === '1', leather: fd.get('leather'), main: fd.get('main'), second: fd.get('second') || null, engr: fd.get('engr'), place: fd.get('place'), esize: fd.get('esize'), text: (fd.get('etext') || '').trim(), font: +fd.get('font') };
    };
    const pickCut = s => m.colors.find(id => BAGS[id].main === s.main && BAGS[id].second === s.second) || m.colors.find(id => BAGS[id].main === s.main) || null;
    // точка гравировки в пикселях сцены: габарит сумки на кадре + доля из схемы
    function spotXY(n) {
      const W = stage.clientWidth, H = stage.clientHeight, bw = W * 0.94, bh = H * 0.94;
      const ih = Math.min(bh, bw / 1.5), iw = ih * 1.5, il = W * 0.03 + (bw - iw) / 2, it = H * 0.03 + (bh - ih) / 2;
      const bb = BBOX[shownCut] || [0.1, 0.1, 0.9, 0.94], f = SPOTS[m.cat][n - 1];
      return [il + (bb[0] + f[0] * (bb[2] - bb[0])) * iw, it + (bb[1] + f[1] * (bb[3] - bb[1])) * ih];
    }
    function placeEngraving(s) {
      const onPhoto = view === 'cut' && s.engr !== 'no';
      spots.hidden = !onPhoto;
      $$('.spot', spots).forEach(b => {
        const [x, y] = spotXY(+b.dataset.spot);
        b.style.left = x + 'px'; b.style.top = y + 'px';
        b.classList.toggle('is-on', String(s.place) === b.dataset.spot);
      });
      const show = onPhoto && s.place !== 'other';
      engr.hidden = !(show && s.engr === 'text');
      logo.hidden = !(show && s.engr === 'logo' && logoUrl);
      if (!show) return false;
      const [x, y] = spotXY(+s.place);
      const fac = ESIZES.find(e => e[0] === s.esize)[2];
      if (s.engr === 'text') {
        const f = FONTS[s.font];
        engr.textContent = s.text || 'A.B.';
        engr.style.fontFamily = f.f;
        engr.style.textTransform = f.u ? 'uppercase' : 'none';
        engr.style.fontSize = `calc(clamp(30px, 3.4vw, 64px) * ${f.k * fac})`;
        engr.style.left = x + 'px'; engr.style.top = y + 'px';
        engr.classList.toggle('engr--light', LIGHT_ON.includes(BAGS[shownCut].main));
      } else if (logoUrl) {
        logo.src = logoUrl;
        logo.style.left = x + 'px'; logo.style.top = y + 'px';
        logo.classList.toggle('engr-logo--light', LIGHT_ON.includes(BAGS[shownCut].main));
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
      const cut = pickCut(s);
      if (view === 'cut') {
        const want = cut || shownCut;
        if (want !== shownCut) { shownCut = want; swapImg(pimg, want); }
        stage.style.setProperty('--tint', cut ? BAGS[cut].tint : `color-mix(in oklab, ${PAL[s.main].c} 24%, #ECEAE4)`);
        const differs = !cut || BAGS[cut].second !== s.second;
        note.textContent = differs ? `Photo shows ${colorName(shownCut).toLowerCase()}. Your bag will be made in ${PAL[s.main].n.toLowerCase()}${s.second ? ' with ' + PAL[s.second].n.toLowerCase() : ''}.` : '';
      }
      const fresh = placeEngraving(s);
      if (fresh && e && /^(engr|place|esize|font)$/.test(e.target.name)) burn();
      $('#engr-sub').hidden = s.engr === 'no';
      $('#engr-text-opts').hidden = s.engr !== 'text';
      $('#engr-logo-opts').hidden = s.engr !== 'logo';
      $('#place-other').hidden = s.place !== 'other';
      $('#v-size').textContent = m.sizes[s.size].label;
      $('#v-leather').textContent = LEATHERS.find(l => l[0] === s.leather)[1];
      $('#v-main').textContent = PAL[s.main].n;
      $('#v-second').textContent = s.second ? PAL[s.second].n : 'None';
      // цена в валюте покупателя
      const sz = m.sizes[s.size];
      const base = cv(m.price), sizeCost = sz.add ? cv(m.price * sz.add) : 0;
      const extraCost = s.extra && m.extra ? ce(m.extra.eur) : 0;
      const engrEur = s.engr === 'text' ? ENGRAVE[s.esize] : s.engr === 'logo' ? ENGRAVE.logo : 0;
      const engrCost = ce(engrEur);
      const total = base + sizeCost + extraCost + engrCost;
      $('#pdp-price').textContent = fmt(total);
      const engrLine = s.engr === 'no' ? 'none' : (s.engr === 'text' ? (s.text ? '“' + esc(s.text) + '”' : 'text to add') + ', font ' + FONTS[s.font].n : 'logo') + ', ' + (s.place === 'other' ? 'another place' : 'spot ' + s.place);
      $('#pdp-sum').innerHTML = `
        <div class="sum__row"><span>${m.name} · ${LEATHERS.find(l => l[0] === s.leather)[1]} · ${PAL[s.main].n}${s.second ? ' + ' + PAL[s.second].n.toLowerCase() : ''}</span><span>${fmt(base)}</span></div>
        <div class="sum__row"><span>Size: ${sz.label}</span><span>${sz.add === null ? 'on request' : sizeCost ? '+' + fmt(sizeCost) : 'included'}</span></div>
        ${m.extra && s.extra ? `<div class="sum__row"><span>${m.extra.label}</span><span>+${fmt(extraCost)}</span></div>` : ''}
        <div class="sum__row"><span>Engraving: ${engrLine}</span><span>${engrCost ? '+' + fmt(engrCost) : ''}</span></div>
        <div class="sum__total"><span>Total</span><b>${fmt(total)}</b></div>`;
    }
    form.addEventListener('change', update);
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
    $$('.thumb', box).forEach(t => t.addEventListener('click', () => {
      $$('.thumb', box).forEach(x => x.setAttribute('aria-pressed', String(x === t)));
      view = t.dataset.src === 'cut' ? 'cut' : 'photo';
      if (view === 'cut') { pimg.classList.add('is-cut'); pimg.srcset = ss(shownCut); pimg.src = img(shownCut); pimg.alt = altOf(shownCut); }
      else { pimg.classList.remove('is-cut'); pimg.removeAttribute('srcset'); pimg.src = t.dataset.src; pimg.alt = `${m.name}, ${$('img', t).alt.toLowerCase()}`; note.textContent = ''; }
      update();
    }));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const out = $('#pdp-done');
      if (!form.checkValidity()) {
        const bad = $$('[required]', form).find(x => !x.checkValidity());
        out.innerHTML = `<div class="ordered"><b>Fill in the delivery address</b><span>${bad ? 'Missing: ' + esc($(`label[for="${bad.id}"]`).textContent.toLowerCase()) + '.' : ''}</span></div>`;
        if (bad) bad.focus();
        return;
      }
      const s = read();
      out.innerHTML = `<div class="ordered"><b>Order summary is ready</b><span>${m.name}, ${PAL[s.main].n.toLowerCase()}${s.second ? ' + ' + PAL[s.second].n.toLowerCase() : ''}, ${m.sizes[s.size].label}${s.engr !== 'no' ? ', engraving' : ''}. Total ${$('#pdp-price').textContent}.</span><span>Concept page: orders are not sent anywhere yet.</span></div>`;
    });
    const country = $('#a-country');
    if (!country.value) country.value = CUR === 'RON' ? 'Romania' : '';
    update();
    addEventListener('resize', () => { if (current === 'product') placeEngraving(read()); });
    if (G && !reduce) {
      G.from('#pdp-stage', { scale: 0.97, duration: 1, ease: 'expo.out' });
      G.from($$('.pdp__title, .opt', box), { y: 34, duration: 1, ease: 'expo.out', stagger: 0.05 });
    }
    if (G && ST && !reduce) $$('.par', box).forEach(el => G.fromTo(el, { yPercent: -5 }, { yPercent: 5, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } }));
    document.title = `${m.name} ${m.type} | A.B. & Sons`;
  }

  /* ---------- router: pages per the brief ---------- */
  const views = Object.fromEntries($$('.view').map(v => [v.dataset.view, v]));
  const rendered = new Set();
  const metaDesc = document.querySelector('meta[name="description"]');
  function parse(hash) {
    const h = decodeURIComponent((hash || '').replace(/^#/, ''));
    if (!h || h === 'home' || h === 'top') return { view: 'home' };
    if (views[h] && h !== 'product') return { view: h };
    if (h.startsWith('bag-') && byId[h.slice(4)]) return { view: 'product', id: h.slice(4) };
    if (h.startsWith('leather-')) return { view: 'catalogue', leather: h.slice(8), scroll: '#cat-listing' };
    const el = document.getElementById(h);
    if (el) { const v = el.closest('.view'); return { view: v ? v.dataset.view : (current || 'home'), scroll: '#' + h, keep: !v }; }
    return { view: 'home' };
  }
  let lastProduct = null;
  function go(route, smooth = true) {
    const change = route.view !== current || (route.view === 'product' && route.id !== lastProduct);
    if (change) {
      if (!mnav.hidden) setMenu(false);
      Object.entries(views).forEach(([k, v]) => { v.hidden = k !== route.view; });
      current = route.view;
      if (route.view === 'product') { renderProduct(route.id); lastProduct = route.id; }
      else {
        const meta = META[route.view];
        if (meta) { document.title = meta[0]; metaDesc.setAttribute('content', meta[1]); }
        if (!rendered.has(route.view)) { $$('[data-lineup]', views[route.view]).forEach(renderLineup); rendered.add(route.view); }
      }
      $$('.mnav__list > a').forEach(a => a.toggleAttribute('aria-current', a.dataset.nav === route.view || (route.view === 'product' && CATS[byId[route.id].cat].route === a.dataset.nav)));
      $$('.mnav__list > a[aria-current]').forEach(a => a.setAttribute('aria-current', 'page'));
      if (!route.keep) jumpTop();
      if (route.view === 'home') { fitHero(); show.fitName(); show.layout(); }
      syncHeader();
      if (ST) requestAnimationFrame(() => ST.refresh());
    }
    if (route.view === 'catalogue') {
      preLeather = route.leather || null;
      const ln = $('#leather-note');
      ln.hidden = !route.leather;
      if (route.leather) ln.textContent = `Every bag below can be made in ${LEATHERS.find(l => l[0] === route.leather)[1]} leather: it is preselected on each bag's page.`;
    }
    if (route.scroll) {
      const t = document.querySelector(route.scroll);
      if (t) requestAnimationFrame(() => requestAnimationFrame(() => scrollToEl(t, smooth && !change)));
    }
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    const href = a.getAttribute('href');
    if (href.length < 2) return;
    if (!mnav.hidden) setMenu(false);
    const route = parse(href);
    if (a.dataset.scroll) route.scroll = a.dataset.scroll;
    if (location.hash !== href) history.pushState(null, '', href);
    go(route);
  });
  addEventListener('popstate', () => go(parse(location.hash), false));

  /* ---------- scroll motion ---------- */
  if (G && ST && !reduce) {
    $$('main .par').forEach(el => { if (!el.closest('#pdp')) G.fromTo(el, { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } }); });
    $$('.rise').forEach(el => G.from(el, { y: 44, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } }));
    $$('.tile__img').forEach((el, k) => G.fromTo(el, { yPercent: -44 + k * 3 }, { yPercent: -56 - k * 3, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } }));
  }
  $$('.lp').forEach(p => p.addEventListener('pointermove', e => {
    const r = p.getBoundingClientRect();
    p.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    p.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }));

  /* ---------- newsletter ---------- */
  $('#news-form').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#news-email').value.trim();
    $('#news-note').textContent = /.+@.+\..+/.test(v) ? 'Concept page: subscriptions are not connected yet.' : 'Enter an email address, for example name@example.com.';
  });

  /* ---------- pop-up: name, email, phone → free engraving ---------- */
  (function initPop() {
    const pop = $('#pop'), form = $('#pop-form'), note = $('#pop-note');
    let seen = false, last = null;
    try { seen = !!localStorage.getItem('abs-pop'); } catch (e) { /* без хранилища покажем один раз за визит */ }
    const open = () => {
      if (seen || !mnav.hidden || !pop.hidden) return;
      seen = true;
      try { localStorage.setItem('abs-pop', 'shown'); } catch (e) { /* ok */ }
      last = document.activeElement;
      pop.hidden = false;
      document.documentElement.classList.add('is-locked');
      if (lenis) lenis.stop();
      if (G && !reduce) G.fromTo('.pop__box', { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: 'expo.out' });
      setTimeout(() => $('#pop-name').focus(), 50);
    };
    const close = () => {
      pop.hidden = true;
      document.documentElement.classList.remove('is-locked');
      if (lenis) lenis.start();
      if (last && last.focus) last.focus();
    };
    $$('[data-pop-close]', pop).forEach(b => b.addEventListener('click', close));
    addEventListener('keydown', e => {
      if (pop.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { // фокус не уходит за пределы окна
        const f = $$('input, button', pop).filter(x => !x.disabled && x.offsetParent);
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!form.checkValidity()) {
        const bad = $$('input', form).find(x => !x.checkValidity());
        note.textContent = bad.type === 'checkbox' ? 'Please accept the privacy policy to subscribe.' : `Check the field: ${$(`label[for="${bad.id}"]`).textContent.toLowerCase()}.`;
        bad.focus();
        return;
      }
      try { localStorage.setItem('abs-pop', 'subscribed'); } catch (e2) { /* ok */ }
      note.textContent = 'Concept page: subscriptions are not connected yet. On the live site the engraving code is sent by email.';
    });
    // показываем через 25 секунд или после половины страницы, один раз
    setTimeout(open, 25000);
    addEventListener('scroll', () => { if (!seen && current !== 'product' && scrollY > document.body.scrollHeight * 0.5) open(); }, { passive: true });
    window.__openPop = () => { seen = false; open(); };
  })();
  $$('[data-hdr-set]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.hdrSet === HDR));
    b.addEventListener('click', () => {
      try { localStorage.setItem('abs-hdr', b.dataset.hdrSet); } catch (e) { /* ok */ }
      document.documentElement.dataset.hdr = b.dataset.hdrSet;
      $$('[data-hdr-set]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    });
  });
  $$('[data-open-pop]').forEach(b => b.addEventListener('click', () => window.__openPop()));

  /* ---------- sizing ---------- */
  const fitMark = () => {
    const f = $('.foot'), cs = getComputedStyle(f);
    fit($('.foot__mark span'), f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), 9999);
  };
  // цены в статичной разметке и переключатель валюты
  $$('[data-from]').forEach(el => { el.textContent = `${el.dataset.n} models · from ${lei(+el.dataset.from)}`; });
  $$('[data-eur]').forEach(el => { el.textContent = (el.dataset.pre || '') + eur(+el.dataset.eur); });
  $('.hero__now-sub').textContent = `${colorName('bison-green')} · ${lei(1200)}`;
  const curBtn = $('.hdr__cur');
  curBtn.textContent = CUR === 'RON' ? 'Lei' : '€ EUR';
  curBtn.setAttribute('aria-label', `Currency: ${CUR === 'RON' ? 'Romanian lei' : 'euro'}. Switch to ${CUR === 'RON' ? 'euro' : 'lei'}`);
  curBtn.addEventListener('click', () => {
    try { localStorage.setItem('abs-cur', CUR === 'RON' ? 'EUR' : 'RON'); } catch (e) { /* без хранилища выбор не запомнится */ }
    location.reload();
  });
  go(parse(location.hash), false);
  const refit = () => {
    fitHero(); show.fitName(); show.layout(); fitMark();
    if (current && views[current]) $$('[data-lineup]', views[current]).forEach(renderLineup);
  };
  refit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { refit(); if (ST) ST.refresh(); });
  let rt = 0, lastW = innerWidth;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { if (Math.abs(innerWidth - lastW) < 2) { if (ST) ST.refresh(); return; } lastW = innerWidth; refit(); if (ST) ST.refresh(); }, 160);
  });
})();
