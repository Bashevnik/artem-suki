(() => {
  const { ORDER_URL, CHECKOUT_URL, RATE, ENGRAVE, SHIP, PALETTE, BAGS, MODELS, HIDDEN, CATS, META, productMeta, FONTS, FONTS_CSS, SPOTS, LEATHERS, HERO, VIDEOS, EXAMPLES } = window.SITE;
  const BBOX = window.BBOX || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const G = window.gsap, ST = window.ScrollTrigger;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (G && ST) G.registerPlugin(ST);

  const byId = Object.fromEntries(MODELS.concat(HIDDEN).map(m => [m.id, m]));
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
  // Доставка «бесплатная», но заложена в цену: +20 € для Европы, +40 € для остальных стран (регион — по часовому поясу)
  const EU = (() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    return /^Europe\//.test(tz) || /^Atlantic\/(Canary|Madeira|Azores|Faroe|Reykjavik)$/.test(tz) || /^Asia\/(Nicosia|Famagusta)$/.test(tz);
  })();
  window.ABS_EU = EU; // корзина показывает ту же цену, пока страна не выбрана
  const bp = l => cv(l) + ce(EU ? SHIP.eu : SHIP.world); // цена модели с доставкой в валюте показа
  const price = l => fmt(bp(l));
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
  const PAY = !!(CHECKOUT_URL && window.CART); // оплата включена: корзиной занимается cart.js
  if (!PAY) try { $('#bag-count').textContent = JSON.parse(localStorage.getItem('abs-bag') || '[]').length; } catch (e) { /* ok */ }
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
  const dialogs = []; // открытые модальные окна (подписка, контакт)
  const hdr = $('#hdr'), hero = $('#top'), menuBtn = $('.hdr__menu'), mnav = $('#mnav');
  let current = null;
  const syncHeader = () => hdr.classList.toggle('is-solid', current !== 'home' || window.scrollY > hero.offsetHeight - 90);
  addEventListener('scroll', syncHeader, { passive: true });
  /* шапка прячется при прокрутке вниз и выезжает при прокрутке вверх */
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY, d = y - lastY;
    if (y < 120 || (mnav && !mnav.hidden)) { hdr.classList.remove('is-away'); document.documentElement.classList.remove('is-scrolldown'); lastY = y; return; }
    if (Math.abs(d) < 8) return;
    hdr.classList.toggle('is-away', d > 0);
    document.documentElement.classList.toggle('is-scrolldown', d > 0);
    lastY = y;
  }, { passive: true });
  const setMenu = open => {
    if (open) { const mi = $('.mnav__pic img'); if (mi && !mi.getAttribute('src')) mi.src = mi.dataset.src; } // картинка меню — только при первом открытии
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

  /* ---------- выпадающая витрина раздела (обычное меню на десктопе) ---------- */
  const dd = $('#dd'), ddBox = dd && $('.dd__in', dd), ddLinks = $$('.hdr__nav > a[data-dd]');
  let ddKey = null, ddT = 0;
  const ddList = key => key === 'catalogue'
    ? ['bison', 'cambridge', 'jacob', 'california', 'buffett', 'bronx'].map(id => byId[id])
    : MODELS.filter(m => m.cat === key);
  const ddFill = key => {
    const list = ddList(key), cat = CATS[key];
    const cards = list.map(m => {
      const id = m.colors[0];
      return `<a class="dd__card" href="bag-${m.id}">
        <span class="dd__pic"><img src="img/m/${id}.webp" alt="${altOf(id)}" loading="lazy" decoding="async"></span>
        <span class="dd__n"><span>${m.name}</span><span>${price(m.price)}</span></span>
        <span class="dd__s">${m.type}</span></a>`;
    }).join('');
    ddBox.innerHTML = `<div class="dd__row" style="--n:${Math.min(list.length, 6)}">${cards}</div>
      <div class="dd__side">
        <p class="dd__lab">Leather</p>
        <a href="catalogue?leather=crazy-horse">Crazy Horse</a>
        <a href="catalogue?leather=saffiano">Saffiano</a>
        <a href="catalogue?leather=kentucky">Kentucky</a>
        <a class="dd__all" href="${cat ? cat.route : 'catalogue'}">${cat ? 'All ' + cat.name.toLowerCase() : 'Whole catalogue'} &rarr;</a>
      </div>`;
  };
  const ddShow = key => {
    if (!dd || ddKey === key) return;
    ddKey = key;
    dd._y = scrollY;
    ddFill(key);
    dd.hidden = false;
    hdr.classList.add('is-solid');
    ddLinks.forEach(a => { const on = a.dataset.dd === key; a.classList.toggle('is-dd', on); a.setAttribute('aria-expanded', String(on)); });
    if (G && !reduce) G.fromTo($$('.dd__card, .dd__side', dd), { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'expo.out', stagger: 0.03 });
  };
  const ddHide = () => {
    if (!dd || ddKey === null) return;
    ddKey = null;
    dd.hidden = true;
    syncHeader();
    ddLinks.forEach(a => { a.classList.remove('is-dd'); a.setAttribute('aria-expanded', 'false'); });
  };
  if (dd) {
    const later = fn => { clearTimeout(ddT); ddT = setTimeout(fn, 120); };
    const now = fn => { clearTimeout(ddT); fn(); };
    ddLinks.forEach(a => {
      a.addEventListener('pointerenter', e => { if (e.pointerType === 'touch') return; now(() => ddShow(a.dataset.dd)); });
      a.addEventListener('focus', () => now(() => ddShow(a.dataset.dd)));
      a.addEventListener('click', ddHide);
    });
    $('.hdr__nav').addEventListener('pointerleave', () => later(ddHide));
    dd.addEventListener('pointerenter', () => clearTimeout(ddT));
    dd.addEventListener('pointerleave', () => later(ddHide));
    dd.addEventListener('click', e => { if (e.target.closest('a')) ddHide(); });
    addEventListener('keydown', e => { if (e.key === 'Escape') ddHide(); });
    addEventListener('scroll', () => { if (ddKey !== null && Math.abs(scrollY - (dd._y || 0)) > 160) ddHide(); }, { passive: true });
    addEventListener('popstate', ddHide);
  }

  /* ---------- cards & grids ---------- */
  // наведение или касание ссылки на сумку — заранее подтягиваем её фото, страница товара открывается сразу
  const warmed = new Set();
  const warmBag = id => {
    const m = byId[id];
    if (!m || warmed.has(id)) return;
    warmed.add(id);
    const list = [...m.colors.map(c => small() ? `img/m/${c}.webp` : img(c)), ...[1, 2, 3].map(k => `img/g/${m.gal || m.id}-${k}.webp`)];
    list.forEach((src, k) => setTimeout(() => { const im = new Image(); im.decoding = 'async'; im.src = src; }, k * 60));
  };
  const warmFrom = e => {
    const a = e.target.closest && e.target.closest('a[href^="bag-"]');
    if (!a) return;
    warmBag(a.getAttribute('href').slice(4));
    const alt = e.type === 'pointerover' && e.pointerType === 'mouse' && a.querySelector('.card__alt[data-src]'); // фото при наведении — только если наводят мышью
    if (alt) { alt.src = alt.dataset.src; alt.removeAttribute('data-src'); }
  };
  document.addEventListener('pointerover', warmFrom, { passive: true });
  document.addEventListener('touchstart', warmFrom, { passive: true });
  document.addEventListener('focusin', warmFrom);
  function cardHTML(m) {
    const id = m.colors[0], b = BAGS[id];
    const dots = m.colors.map((cid, k) => `<button type="button" class="dot" style="--c:${PAL[BAGS[cid].main].c};background-image:url(${PAL[BAGS[cid].main].img});background-size:cover" aria-label="${colorName(cid)}" aria-pressed="${k === 0}" data-id="${cid}"></button>`).join('');
    return `<article class="card" data-cat="${m.cat}" data-lk="${m.lk.join(' ')}" style="--tint:${b.tint};--deep:${b.dark}">
      <a class="card__link" href="bag-${m.id}">
        <span class="card__img"><img src="${img(id)}" srcset="${ss(id)}" sizes="(max-width: 760px) 92vw, (max-width: 1100px) 46vw, 31vw" alt="${altOf(id)}" width="1600" height="1067" loading="lazy" decoding="async"><img class="card__alt" data-src="img/g/${m.id}-1.webp" alt="" decoding="async"></span>
        <span class="card__row"><span class="card__name">${m.name}</span><span class="card__price">${price(m.price)}</span></span>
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

  // при наведении на плитку категории раскрываются все её модели (таска 3)
  function fillTiles() {
    $$('[data-all]').forEach(box => {
      if (box.dataset.ready) return;
      const list = MODELS.filter(m => m.cat === box.dataset.all);
      box.innerHTML = list.map((m, i) => {
        const id = m.colors[0];
        return '<span class="tall" style="--d:' + (i * 0.04).toFixed(2) + 's">'
          + '<span class="tall__pic"><img src="img/m/' + id + '.webp" alt="" loading="lazy" decoding="async"></span>'
          + '<span class="tall__n">' + m.name + '</span></span>';
      }).join('');
      box.dataset.ready = '1';
    });
  }

  fillTiles();

  /* ---------- category line-ups: bags shown side by side, scaled to real width ---------- */
  // ширина блока меняется после появления полосы прокрутки страницы — пересчитываем раскладку
  const lineupRO = 'ResizeObserver' in window ? new ResizeObserver(es => es.forEach(e => {
    const el = e.target, w = Math.round(e.contentRect.width);
    if (el._w && Math.abs(el._w - w) > 1 && !el.closest('.view').hidden) renderLineup(el, true);
  })) : null;
  function renderLineup(el, quiet) {
    const cat = el.dataset.lineup;
    const list = cat === 'catalogue' ? ['bison', 'cambridge', 'jacob', 'rome', 'buffett', 'bronx', 'praktik'].map(id => byId[id]) : MODELS.filter(m => m.cat === cat);
    const cs = getComputedStyle(el);
    const W = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const small = innerWidth < 760, gap = small ? 10 : 34;
    const items = list.map(m => { const id = m.colors[0], bb = BBOX[id] || [0.1, 0.1, 0.9, 0.94]; return { m, id, bb, fw: bb[2] - bb[0], fh: bb[3] - bb[1] }; });
    const sumW = items.reduce((s, i) => s + i.m.w, 0);
    let k = (W - gap * items.length) / sumW; // по краям каждой сумки — половина зазора
    const maxH = Math.min(innerHeight * 0.42, 440);
    items.forEach(i => { const per = (i.m.w / i.fw) / 1.5 * i.fh; if (per * k > maxH) k = maxH / per; });
    if (small) k = Math.max(k, 3.4);
    el.innerHTML = items.map(i => {
      const iw = i.m.w * k / i.fw, ih = iw / 1.5;
      const ml = -i.bb[0] * iw + gap / 2, mr = -(1 - i.bb[2]) * iw + gap / 2;
      return `<a class="lu" href="bag-${i.m.id}" style="width:${iw.toFixed(1)}px;margin-left:${ml.toFixed(1)}px;margin-right:${mr.toFixed(1)}px">
        <span class="lu__pic" style="height:${(i.bb[3] * ih).toFixed(1)}px"><img src="${img(i.id)}" srcset="${ss(i.id)}" sizes="${Math.ceil(iw)}px" alt="${altOf(i.id)}" width="${Math.round(iw)}" height="${Math.round(ih)}" style="width:${iw.toFixed(1)}px;height:${ih.toFixed(1)}px" loading="lazy" decoding="async"></span>
        <span class="lu__cap"><b>${i.m.name}</b><span>${i.m.w} cm wide</span><span class="lu__price">${price(i.m.price)}</span></span></a>`;
    }).join('');
    el._w = Math.round(W);
    if (lineupRO && !el._ro) { el._ro = true; lineupRO.observe(el); }
    // прокрутка нужна, только если сами сумки (без прозрачных полей картинок) не помещаются
    el.classList.toggle('is-scroll', k * sumW + gap * items.length > W + 2);
    if (G && !reduce && !quiet) G.from($('.lu__pic img', el), { y: 60, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.06, clearProps: 'transform,opacity' });
  }

  /* ---------- hero "video": bags and colours change fast ---------- */
  const heroLine = $('.hero__name-line');
  const fitHero = () => { if (current === 'home') fit(heroLine, innerWidth * 0.96, hero.clientHeight * 0.62); };
  (function initHero() {
    const imgs = $$('.hero__bag'), cnt = $('.hero__count b'), bar = $('.hero__progress i'), tgl = $('.hero__toggle'), now = $('.hero__now');
    const N = HERO.length, STEP = 1000;
    $('.hero__count span').textContent = String(N).padStart(2, '0');
    // кадры грузятся очередями: следующий — после предыдущего, чтобы не мешать первому экрану
    const pre = HERO.map((id, k) => ({ src: k === 0 ? $('.hero__bag').currentSrc || $('.hero__bag').src : small() ? `img/m/${id}.webp` : img(id), ok: k === 0 }));
    let fed = 0;
    const LANES = 3;   // три кадра за раз: лента идёт раз в секунду и с одной очередью не успевает
    const feed = () => {
      if (fed >= N - 1) return;
      const it = pre[++fed], im = new Image();
      im.decoding = 'async';
      im.onload = () => { (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { it.ok = true; feed(); }); };
      im.onerror = () => { it.ok = true; feed(); };
      im.src = it.src;
    };
    // очередь стартует, только когда открыта главная: на других страницах эти кадры не нужны
    let fedStarted = false;
    const startFeed = () => { if (fedStarted || current !== 'home') return; fedStarted = true; for (let k = 0; k < LANES; k++) feed(); };
    window.__heroFeed = startFeed;
    if (document.readyState === 'complete') setTimeout(startFeed); else addEventListener('load', () => startFeed(), { once: true });
    let i = 0, on = 0, playing = !reduce, inView = true, timer = 0, nameT = 0;
    function setName(txt) {
      heroLine.innerHTML = [...txt.toUpperCase()].map(c => `<span>${c}</span>`).join('');
      fitHero();
      // имя должно успеть выехать до следующего кадра: 0.4 с + разбег не длиннее 0.12 с на слово
      if (G && !reduce) G.fromTo(heroLine.children, { yPercent: 108 }, { yPercent: 0, duration: 0.4, ease: 'power3.out', stagger: Math.min(0.016, 0.12 / Math.max(1, txt.length)) });
    }
    let seq = 0;
    function step(k) {
      i = (k + N) % N;
      const id = HERO[i], b = BAGS[id], m = byId[b.model];
      const next = imgs[1 - on], prev = imgs[on];
      const my = ++seq;
      next.removeAttribute('srcset');   // иначе srcset первого кадра перебивает src и слайд не меняется
      // кадр гасим ДО смены src: иначе в этом же <img> на миг виден прежний снимок,
      // и только потом появляется новый — Артём видел это как «рвёт картинки»
      if (G && !reduce) G.set(next, { opacity: 0 }); else next.style.opacity = 0;
      next.src = pre[i].src;
      next.alt = altOf(id);
      // показываем только раскодированный кадр: пока браузер не разобрал файл,
      // <img> рисует то, что в нём лежало раньше
      const ready = next.decode ? next.decode().catch(() => {}) : Promise.resolve();
      ready.then(() => { if (my === seq) paint(); });
      function paint() {
        next.removeAttribute('aria-hidden');
        prev.setAttribute('aria-hidden', 'true');
        prev.alt = '';
        if (G && !reduce) {
          // шаг ленты — секунда, поэтому переход укладываем в 0.42 с и гасим прежний кадр
          // ровно с той же скоростью: иначе один кадр ещё виден, а второй уже всплыл — рябит
          G.killTweensOf([next, prev]);
          G.fromTo(next, { opacity: 0, scale: 0.975 }, { opacity: 1, scale: 1, duration: 0.42, ease: 'power2.out' });
          G.to(prev, { opacity: 0, scale: 1.012, duration: 0.42, ease: 'power2.out' });
        } else { next.style.opacity = 1; prev.style.opacity = 0; }
        on = 1 - on;
        hero.style.setProperty('--stage', b.dark);
        // подпись и счётчик — чуть позже начала перехода: иначе на долю секунды имя уже новое,
        // а в кадре ещё полностью виден прежний кадр
        clearTimeout(nameT);
        const label = () => {
          setName(m.name);
          now.setAttribute('href', `bag-${m.id}`);
          $('.hero__now-model', now).textContent = m.name;
          $('.hero__now-sub', now).textContent = `${colorName(id)} · ${price(m.price)}`;
          cnt.textContent = String(i + 1).padStart(2, '0');
          bar.style.transform = `scaleX(${(i + 1) / N})`;
        };
        if (G && !reduce) nameT = setTimeout(label, 170); else label();
      }
    }
    function schedule() {
      clearTimeout(timer);
      if (!playing || !inView) return;
      timer = setTimeout(() => {
        const n = (i + 1) % N;
        if (!pre[n].ok) { schedule(); return; }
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
      im.sizes = '(max-width: 760px) 90vw, 58vw'; im.alt = altOf(m.colors[0]); im.width = 1600; im.height = 1067; im.draggable = false; im.decoding = 'async';
      el.appendChild(im);
      track.appendChild(el);
      return { el, im, c: 0 };
    });
    const showLoad = () => {
      const order = slides.map((s, k) => k).sort((x, y) => Math.min(x, n - x) - Math.min(y, n - y));
      order.forEach((k, j) => setTimeout(() => {
        const s = slides[k], id = MODELS[k].colors[s.c];
        if (!s.im.getAttribute('src')) { s.im.srcset = ss(id); s.im.src = img(id); }
      }, j < 3 ? 0 : 120 * (j - 2)));
    };
    const showIO = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { showIO.disconnect(); showLoad(); } }, { rootMargin: '900px 0px' });
    showIO.observe(sec);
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
      ui.price.textContent = price(m.price);
      ui.color.textContent = colorName(id);
      ui.view.setAttribute('href', `bag-${m.id}`);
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
  let preLeather = null;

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
        for (let i = 0; i < w * h; i++) m[i] = d[i * 4] > 127 ? 1 : 0;
        res(m);
      } catch (e) { rej(e); }
    };
    im.onerror = rej;
    im.src = `img/k/${cut}.webp`;
  });
  // кадр-обложка видео (сохранён заранее): превью не качает сам ролик
  const poster = (v, thumb) => v.replace(/^video\//, 'img/v/').replace(/\.mp4$/, thumb ? '-t.webp' : '.webp');
  const cutSrc = cut => small() ? `img/m/${cut}.webp` : img(cut);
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
  const idle = fn => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 1200));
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
  const radio = (name, value, checked, inner, cls = 'row', aria = '') => `<label class="choice"><input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''}${aria ? ` aria-label="${aria}"` : ''}><span class="${cls}">${inner}</span></label>`;
  const swatch = (name, p, sel, lbl) => radio(name, p.k, sel === p.k, '', 'sw', `${lbl}: ${p.n}`).replace('class="sw"', `class="sw" style="--c:${p.c};--img:url(${p.img})" title="${p.n}"`);

  // Мишка с шариком: подсказка и «курсор» при выборе места гравировки. Низ мишки — точка гравировки.
  const BEAR = `<svg class="bear" viewBox="0 0 72 92" aria-hidden="true" focusable="false"><path d="M50 38c-2 9 1 14-5 22" fill="none" stroke="#16140F" stroke-width="1.3" stroke-linecap="round"/><ellipse cx="51" cy="21" rx="13" ry="16.5" fill="#B88A3C"/><path d="M43 15c1.2-5 5-8 9.5-8.6" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.4" stroke-linecap="round"/><path d="M48 37.5l3 3.6 3-3.6z" fill="#B88A3C"/><circle cx="17" cy="60" r="7" fill="#8F6038"/><circle cx="45" cy="60" r="7" fill="#8F6038"/><circle cx="17" cy="60" r="3.2" fill="#D9B98C"/><circle cx="45" cy="60" r="3.2" fill="#D9B98C"/><circle cx="31" cy="72" r="19" fill="#9A6A3F"/><ellipse cx="31" cy="78" rx="8.5" ry="6.5" fill="#E2C79C"/><circle cx="24.5" cy="69" r="2.1" fill="#16140F"/><circle cx="37.5" cy="69" r="2.1" fill="#16140F"/><ellipse cx="31" cy="75" rx="3.2" ry="2.3" fill="#16140F"/><path d="M31 77.2v2.2M27.6 80c1.6 1.5 5.2 1.5 6.8 0" fill="none" stroke="#16140F" stroke-width="1.2" stroke-linecap="round"/><circle cx="46.5" cy="59" r="4.4" fill="#9A6A3F"/></svg>`;
  // ---- Фото на весь экран: ПКМ по фото, кнопка в углу, клик по фото галереи. Стрелки, свайп, зум по клику ----
  const LB = { el: null, items: [], i: 0, from: null, show: null };
  function lightbox(items, i) {
    let el = LB.el;
    if (!el) {
      el = LB.el = document.createElement('div');
      el.className = 'lb'; el.hidden = true;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Photo viewer');
      el.innerHTML = `<button type="button" class="lb__x" aria-label="Close"><i></i><i></i></button>
        <button type="button" class="lb__nav lb__nav--prev" aria-label="Previous photo"><span class="ar" aria-hidden="true"></span></button>
        <img class="lb__img" alt="" draggable="false">
        <button type="button" class="lb__nav lb__nav--next" aria-label="Next photo"><span class="ar" aria-hidden="true"></span></button>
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

  function renderProduct(mid) {
    const m = byId[mid], first = BAGS[m.colors[0]];
    loadFonts();
    const box = $('#pdp');
    const leatherDefault = preLeather || (first.leather ? first.leather.toLowerCase() : 'crazy-horse');
    const sizeAdd = s => s.add === null ? '<em>Ask us</em>' : s.add ? `<em>+${lei(m.price * s.add)}</em>` : '<em>Included</em>';
    const defSize = Math.max(0, m.sizes.findIndex(x => x.base));
    const vids = VIDEOS[m.id] || [];
    const catModels = MODELS.filter(x => x.cat === m.cat);
    box.innerHTML = `
      <nav class="crumbs" aria-label="Breadcrumb"><a href="./">Home</a><span aria-hidden="true">/</span><a href="catalogue">Catalogue</a><span aria-hidden="true">/</span><a href="${CATS[m.cat].route}">${CATS[m.cat].name}</a><span aria-hidden="true">/</span><span>${m.name}</span></nav>
      <div class="pdp__grid">
        <div class="pdp__media">
          <div class="pdp__stage" id="pdp-stage" tabindex="0" role="region" aria-roledescription="carousel" aria-label="Product photos. Arrow keys browse, right-click opens full screen">
            <img class="is-cut" id="pdp-img" fetchpriority="high" src="${img(m.colors[0])}" srcset="${ss(m.colors[0])}" sizes="(max-width: 1100px) 94vw, 56vw" alt="${altOf(m.colors[0])}" width="1600" height="1067" draggable="false">
            <canvas class="pdp__cv" id="pdp-cv" role="img" hidden></canvas>
            <video class="pdp__vid" id="pdp-vid" playsinline muted loop controls preload="none" hidden></video>
            <p class="engr" id="pdp-engr" hidden></p>
            <img class="engr-logo" id="pdp-logo" alt="" hidden>
            <div class="spots" id="pdp-spots" hidden>${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="spot" data-spot="${n}" aria-label="Engraving spot ${n}">${n}</button>`).join('')}</div>
            <button type="button" class="spot spot--free" id="pdp-free" aria-label="Your engraving spot. Drag to move it" hidden></button>
            <div class="pick" id="pdp-pick" hidden>${BEAR}<p><b>Click on the bag</b>where you want your engraving<small>Tap on a phone. You can drag the mark afterwards.</small></p></div>
            <span class="ghost" id="pdp-ghost" hidden>${BEAR}</span>
            <i class="laser" id="pdp-laser" aria-hidden="true"></i>
            <button type="button" class="pdp__arrow pdp__arrow--prev" id="pdp-prev" aria-label="Previous photo"><span class="ar" aria-hidden="true"></span></button>
            <button type="button" class="pdp__arrow pdp__arrow--next" id="pdp-next" aria-label="Next photo"><span class="ar" aria-hidden="true"></span></button>
            <button type="button" class="pdp__zoom" id="pdp-zoom" aria-label="View photo full screen"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 7V2h5M13 2h5v5M18 13v5h-5M7 18H2v-5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
            <span class="pdp__count" id="pdp-count" aria-live="polite"></span>
            <p class="pdp__note" id="pdp-note"></p>
          </div>
          <div class="thumbs" role="group" aria-label="Photos">
            <button type="button" class="thumb is-cut" aria-pressed="true" data-src="cut"><img src="img/m/${m.colors[0]}.webp" alt="Product view"><canvas class="thumb__cv" aria-hidden="true" hidden></canvas></button>
            ${[1, 2, 3].map(k => `<button type="button" class="thumb" aria-pressed="false" data-src="img/g/${m.gal || m.id}-${k}.webp"><img src="img/t/${m.gal || m.id}-${k}.webp" alt="Photo ${k}" width="240" height="240" loading="lazy" decoding="async"></button>`).join('')}
            ${vids.map((v, k) => `<button type="button" class="thumb thumb--vid" aria-pressed="false" data-video="${v}" aria-label="Video ${k + 1}"><img src="${poster(v, true)}" alt="" width="240" height="240" loading="lazy" decoding="async"></button>`).join('')}
          </div>
        </div>
        <form class="pdp__panel" id="pdp-form" novalidate>
          <div class="pdp__title">
            <p class="lab">${m.type}</p>
            <h1>${m.name}</h1>
            <div class="pdp__price"><p class="price" id="pdp-price">${price(m.price)}</p><p class="pdp__lead">Made to order in ${m.lead} · Free delivery</p></div>
          </div>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>1</i>Size</span><span class="opt__val" id="v-size">${m.sizes[defSize].label}</span></span></legend>
            <div class="rows">${m.sizes.map((s, k) => radio('size', k, k === defSize, `<span><b>${s.label}</b><small>${s.dims}</small></span>${sizeAdd(s)}`)).join('')}${m.noCustom ? '' : radio('size', 'custom', false, '<span><b>Custom size</b><small>Tell us the dimensions you need</small></span><em>Ask us</em>')}</div>
            ${m.noCustom ? '' : '<button class="btn btn--line sizebtn" type="button" id="size-btn">Custom size <span class="ar" aria-hidden="true"></span></button>'}
            <div class="talk" id="size-custom" hidden><p>Send us the size you need, and we will reply with the price and timing before you order.</p><button class="btn btn--line" type="button" data-contact="size">Discuss a custom size <span class="ar" aria-hidden="true"></span></button></div>
            ${m.extra ? `<label class="choice"><input type="checkbox" name="extra" value="1"><span class="row"><span><b>${m.extra.label}</b><small>Optional</small></span><em>+${eur(m.extra.eur)}</em></span></label>` : ''}
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>2</i>Leather</span><span class="opt__val" id="v-leather"></span></span></legend>
            <div class="lts">${LEATHERS.map(([v, l]) => radio('leather', v, v === leatherDefault, `<img src="img/lt/${v}.webp" alt="" width="360" height="240" loading="lazy" decoding="async"><b>${l}</b>`, 'lt')).join('')}</div>
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>3</i>Main colour</span><span class="opt__val" id="v-main">${PAL[first.main].n}</span></span></legend>
            <div class="opt__prev" id="pdp-cpv" aria-hidden="true"><img id="pdp-cpv-img" src="${img(m.colors[0])}" srcset="${ss(m.colors[0])}" sizes="92vw" alt="" width="1600" height="1067" draggable="false"><canvas id="pdp-cpv-cv" hidden></canvas></div>
            <div class="sws">${PALETTE.map(p => swatch('main', p, first.main, 'Main colour')).join('')}</div>
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>4</i>Secondary colour</span><span class="opt__val" id="v-second">${first.second ? PAL[first.second].n : 'None'}</span></span></legend>
            <p class="opt__hint">Handles, straps and trims. It goes into your order and is not shown on the photo.</p>
            <div class="sws">${radio('second', '', !first.second, '', 'sw sw--none', 'Secondary colour: none').replace('class="sw sw--none"', 'class="sw sw--none" title="None"')}${PALETTE.map(p => swatch('second', p, first.second, 'Secondary colour')).join('')}</div>
          </fieldset>
          <fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>5</i>Laser engraving</span><span class="opt__val">from ${eur(ENGRAVE.s)}</span></span></legend>
            <div class="seg seg--3">${radio('engr', 'no', true, '<b>None</b>')}${radio('engr', 'text', false, '<b>Text</b>')}${radio('engr', 'logo', false, '<b>Logo or drawing</b>')}</div>
            <div class="talk talk--engr"><p>Any spot, any size, your own drawing: we agree every engraving with you before the laser starts.</p><button class="btn" type="button" data-contact="engraving">Talk to us about engraving <span class="ar" aria-hidden="true"></span></button></div>
            <div class="sub" id="engr-sub" hidden>
              <div><p class="sub__label">Where <span class="sub__hint">Pick a numbered spot on the photo or below</span></p>
                <div class="minirows">${[1, 2, 3, 4, 5, 6].map(n => radio('place', n, n === 1, `<b>Spot ${n}</b>`)).join('')}${radio('place', 'other', false, '<b>Another place</b>')}</div>
                <p class="sub__hint" id="place-other" hidden>Click on the bag in the photo to mark the exact spot, then drag the ring to fine-tune it. Your spot goes to our sales team with the order.</p></div>
              <div id="engr-text-opts">
                <div class="field"><label for="engr-text">Text</label><input id="engr-text" name="etext" type="text" maxlength="20" placeholder="Initials or a name" autocomplete="off"><small>Up to 20 characters</small></div>
                <div style="margin-top:18px"><p class="sub__label">Size</p><div class="minirows">${ESIZES.map(([v, l], k) => radio('esize', v, k === 0, `<b>${l}</b><em>${eur(ENGRAVE[v])}</em>`)).join('')}</div></div>
                <div style="margin-top:18px"><p class="sub__label">Font</p><div class="fonts10">${FONTS.map((f, k) => radio('font', k, k === 0, `<b style="font-family:${f.f.replace(/"/g, '')}${f.u ? ';text-transform:uppercase' : ''}">Ab</b><span>Font ${f.n}</span>`, 'fopt', `Font ${f.n}`)).join('')}</div></div>
              </div>
              <div id="engr-logo-opts" hidden>
                <div class="field"><label for="engr-file">Your logo or image</label><input id="engr-file" name="efile" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp"><small>Logo, coat of arms, a drawing or a photo to engrave. PNG, JPG or SVG; a dark image on a light background works best. ${eur(ENGRAVE.logo)}</small></div>
                <div class="field" style="margin-top:18px"><label for="engr-ltext">Text with your logo or image <span class="sub__hint">optional</span></label><input id="engr-ltext" name="eltext" type="text" maxlength="40" placeholder="A name, a date or a short line to add" autocomplete="off"><small>Up to 40 characters. We will agree the placement with you before the laser starts.</small></div>
              </div>
            </div>
          </fieldset>
          ${PAY ? '' : `<fieldset class="opt"><legend><span class="opt__head"><span class="opt__title"><i>6</i>Delivery address</span></span></legend>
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
          </fieldset>`}
          <div class="sum" id="pdp-sum"></div>
          <button class="btn btn--block" type="submit">${PAY ? 'Add to bag' : 'Place order'} <span class="ar" aria-hidden="true"></span></button>
          <p class="pdp__fine">Every bag is made to order. The colour of the finished bag may differ from the photos.</p>
          <div id="pdp-done" aria-live="polite"></div>
        </form>
      </div>
      <section class="sec tb" aria-labelledby="h-details">
        <h2 id="h-details">Details</h2>
        <ul class="feat">${m.features.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
      </section>
      <section class="sec tb" aria-labelledby="h-eg">
        <h2 id="h-eg">Engravings we have made</h2>
        <div class="eg" id="eg">${EXAMPLES.map((x, i) => `<figure class="frame${i > 2 ? ' eg__more' : ''}"${i > 2 ? ' hidden' : ''}><img src="img/eg/${x.f}.webp" alt="${esc(x.alt)}" loading="lazy"></figure>`).join('')}</div>
        ${EXAMPLES.length > 3 ? '<button class="btn btn--line" type="button" id="eg-btn" aria-expanded="false">Show more engravings <span class="ar" aria-hidden="true"></span></button>' : ''}
      </section>
      <section class="sec tb" aria-labelledby="h-faq-pdp">
        <h2 id="h-faq-pdp">Frequently Asked Questions</h2>
        <div class="faq" id="pdp-faq">
          <details open><summary>How long does it take to make this ${m.name}?</summary><p>Every bag is made to order in ${m.lead}. Delivery across the EU is free and included in the price.</p></details>
          ${m.noCustom ? '' : '<details><summary>Can I order it in a different size?</summary><p>Yes. Besides the standard size we make custom sizes: tell us the dimensions you need and we will reply with the price and timing before you order.</p></details>'}
          <details><summary>Which leather and colours can I choose?</summary><p>This model is made in ${m.leather.toLowerCase()}. In the configurator above you pick the leather, the main colour of the body and a secondary colour for the handles, straps and trims, so the bag is assembled exactly as you want it.</p></details>
        </div>
      </section>
      <section class="sec sec--line" aria-labelledby="h-more">
        <div class="listing__head"><h2 id="h-more" class="listing__title">More ${CATS[m.cat].name.toLowerCase()}</h2><a class="btn btn--line" href="${CATS[m.cat].route}">All ${CATS[m.cat].name.toLowerCase()} <span class="ar" aria-hidden="true"></span></a></div>
        <div class="grid">${catModels.filter(x => x.id !== m.id).slice(0, 3).map(cardHTML).join('')}</div>
      </section>`;

    // вопросы категории — тот же текст из ТЗ, что и на странице раздела
    const faqBox = $('#pdp-faq'), catFaq = $$('.view[data-view="' + CATS[m.cat].route + '"] .faq details');
    if (faqBox) catFaq.slice(0, 3).forEach(d => { const c = d.cloneNode(true); c.removeAttribute('open'); faqBox.appendChild(c); });
    const form = $('#pdp-form'), stage = $('#pdp-stage'), pimg = $('#pdp-img'), cv = $('#pdp-cv'), prevCv = $('#pdp-cpv-cv'), prevImg = $('#pdp-cpv-img'), tcv = $('.thumb[data-src="cut"] canvas', box), timg = $('.thumb[data-src="cut"] img', box), vid = $('#pdp-vid'), engr = $('#pdp-engr'), logo = $('#pdp-logo'), spots = $('#pdp-spots'), laser = $('#pdp-laser'), note = $('#pdp-note'),
      free = $('#pdp-free'), pick = $('#pdp-pick'), ghost = $('#pdp-ghost');
    let view = 'cut', shownCut = m.colors[0], burnT = 0, logoUrl = null, logoData = null, paintSeq = 0, lastLook = '', cutUrl = false, freeUV = null, curS = null;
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
    if (window.Recolor) idle(() => { if (current !== 'product') return; const sp = m.colors.find(id => BAGS[id].split); prep(m.colors[0]).then(() => sp && sp !== m.colors[0] && idle(() => prep(sp))).catch(() => {}); });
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
        const label = `${m.name} in ${PAL[s.main].n.toLowerCase()}`;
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
          timg.src = `img/m/${src}.webp`;
          if (prevCv) { prevCv.hidden = true; prevImg.hidden = false; swapImg(prevImg, src); }
        }
        pimg.alt = label;
        note.textContent = exact && !url ? '' : 'Colour preview. The finished bag may look slightly different: every hide is unique.';
        placeEngraving(read());
      }, () => {
        if (token !== paintSeq) return;
        // перекраска недоступна — показываем ближайшее фото и подпись, как раньше
        cv.hidden = true; pimg.hidden = false; tcv.hidden = true; timg.hidden = false; cutUrl = false;
        if (prevCv) { prevCv.hidden = true; prevImg.hidden = false; swapImg(prevImg, src); }
        if (src !== shownCut) { shownCut = src; swapImg(pimg, src); }
        note.textContent = exact ? '' : `Photo shows ${colorName(src).toLowerCase()}. Your bag will be made in ${PAL[s.main].n.toLowerCase()}.`;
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
    const MASKS = renderProduct.masks || (renderProduct.masks = new Map());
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
          if (current === 'product' && shownCut === id && curS) placeEngraving(curS);
        } catch (e) { /* маски нет — точку принимаем где угодно */ }
      };
      im.src = `img/m/${id}.webp`;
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
      const fac = ESIZES.find(e => e[0] === s.esize)[2];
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
      if (view === 'cut') showLook(s);
      const fresh = placeEngraving(s);
      if (fresh && e && /^(engr|place|esize|font)$/.test(e.target.name)) burn();
      $('#engr-sub').hidden = s.engr === 'no';
      $('#engr-text-opts').hidden = s.engr !== 'text';
      $('#engr-logo-opts').hidden = s.engr !== 'logo';
      $('#place-other').hidden = s.place !== 'other';
      const sz = s.size === 'custom' ? { label: 'Custom size', add: null } : m.sizes[s.size];
      $('#size-custom').hidden = s.size !== 'custom';
      $('#v-size').textContent = sz.label;
      $('#v-leather').textContent = LEATHERS.find(l => l[0] === s.leather)[1];
      $('#v-main').textContent = PAL[s.main].n;
      $('#v-second').textContent = s.second ? PAL[s.second].n : 'None';
      // цена в валюте покупателя; доставка уже в базовой цене
      const base = m.test ? ce(1) : bp(m.price), sizeCost = sz.add ? cv(m.price * sz.add) : 0; // test: ровно 1 €
      const extraCost = s.extra && m.extra ? ce(m.extra.eur) : 0;
      const engrEur = s.engr === 'text' ? ENGRAVE[s.esize] : s.engr === 'logo' ? ENGRAVE.logo : 0;
      const engrCost = ce(engrEur);
      const total = m.test ? base : base + sizeCost + extraCost + engrCost;
      $('#pdp-price').textContent = fmt(total);
      const engrLine = s.engr === 'no' ? 'none' : (s.engr === 'text' ? (s.text ? '“' + esc(s.text) + '”' : 'text to add') + ', font ' + FONTS[s.font].n : 'logo or drawing') + ', ' + (s.place === 'other' ? (freeUV ? 'a spot you marked on the bag' : 'spot to mark on the bag') : 'spot ' + s.place);
      $('#pdp-sum').innerHTML = `
        <div class="sum__row"><span>${m.name} · ${LEATHERS.find(l => l[0] === s.leather)[1]} · ${PAL[s.main].n}${s.second ? ' + ' + PAL[s.second].n.toLowerCase() : ''}</span><span>${fmt(base)}</span></div>
        <div class="sum__row"><span>Size: ${sz.label}</span><span>${sz.add === null ? 'on request' : sizeCost ? '+' + fmt(sizeCost) : 'included'}</span></div>
        ${m.extra && s.extra ? `<div class="sum__row"><span>${m.extra.label}</span><span>+${fmt(extraCost)}</span></div>` : ''}
        <div class="sum__row"><span>Engraving: ${engrLine}</span><span>${engrCost ? '+' + fmt(engrCost) : ''}</span></div>
        <div class="sum__row"><span>Delivery</span><span>Free</span></div>
        <div class="sum__total"><span>Total${sz.add === null ? ' <small>+ size price on request</small>' : ''}</span><b>${fmt(total)}</b></div>`;
    }
    form.addEventListener('change', update);
    const egBtn = $('#eg-btn');
    if (egBtn) egBtn.addEventListener('click', () => {
      const open = egBtn.getAttribute('aria-expanded') !== 'true';
      document.querySelectorAll('#eg .eg__more').forEach(el => { el.hidden = !open; });
      egBtn.setAttribute('aria-expanded', String(open));
      egBtn.firstChild.textContent = open ? 'Show fewer engravings ' : 'Show more engravings ';
    });
    const sizeBtn = $('#size-btn');
    if (sizeBtn) sizeBtn.addEventListener('click', () => { const r = form.querySelector('input[name=size][value=custom]'); if (r && !r.checked) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); } });
    $('#engr-text').addEventListener('input', () => { clearTimeout(burnT); burnT = setTimeout(() => { update(); burn(); }, 350); });
    $('#engr-file').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (logoUrl) URL.revokeObjectURL(logoUrl);
      logoUrl = URL.createObjectURL(f);
      logoData = null;
      if (f.size < 2e6) { const fr = new FileReader(); fr.onload = () => { logoData = fr.result; }; fr.readAsDataURL(f); }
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
      view = t.dataset.video ? 'video' : t.dataset.src === 'cut' ? 'cut' : 'photo';
      pimg.hidden = view === 'video';
      cv.hidden = true;
      vid.hidden = view !== 'video';
      if (view === 'video') {
        if (vid.getAttribute('src') !== t.dataset.video) { vid.poster = poster(t.dataset.video); vid.src = t.dataset.video; }
        note.textContent = '';
        const p = vid.play(); if (p && p.catch) p.catch(() => { /* автоплей заблокирован — есть кнопки управления */ });
      } else vid.pause();
      if (view === 'cut') { pimg.classList.add('is-cut'); lastLook = ''; }
      else if (view === 'photo') { pimg.classList.remove('is-cut'); pimg.removeAttribute('srcset'); pimg.src = t.dataset.src; pimg.alt = `${m.name}, ${$('img', t).alt.toLowerCase()}`; note.textContent = ''; }
      update(); syncCount();
    }));
    // ---- листание: стрелки, клавиши, свайп (зажатие ЛКМ или палец), ПКМ — на весь экран ----
    const thumbs = $$('.thumb', box), cnt = $('#pdp-count');
    const idxNow = () => Math.max(0, thumbs.findIndex(t => t.getAttribute('aria-pressed') === 'true'));
    const syncCount = () => { cnt.textContent = `${idxNow() + 1} / ${thumbs.length}`; };
    function go(d) {
      const t = thumbs[(idxNow() + d + thumbs.length) % thumbs.length], bar = t.parentElement;
      stage.dataset.dir = d > 0 ? 'l' : 'r';
      t.click();
      bar.scrollTo({ left: t.offsetLeft - (bar.clientWidth - t.clientWidth) / 2, behavior: 'smooth' });
      stage.classList.remove('is-slide'); void stage.offsetWidth; stage.classList.add('is-slide');
    }
    $('#pdp-prev').addEventListener('click', () => go(-1));
    $('#pdp-next').addEventListener('click', () => go(1));
    stage.addEventListener('keydown', e => { if (e.target !== stage) return; if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } });
    const lbItems = () => {
      const tint = getComputedStyle(stage).backgroundColor;
      return [{ src: cutUrl ? cv.toDataURL('image/png') : img(shownCut), alt: pimg.alt || m.name, tint }]
        .concat([1, 2, 3].map(k => ({ src: `img/g/${m.gal || m.id}-${k}.webp`, alt: `${m.name}, photo ${k}` })));
    };
    const openLB = i => lightbox(lbItems(), i);
    $('#pdp-zoom').addEventListener('click', () => { if (view !== 'video') openLB(view === 'cut' ? 0 : idxNow()); });
    stage.addEventListener('contextmenu', e => { if (view === 'video' || e.target.closest('video')) return; e.preventDefault(); openLB(view === 'cut' ? 0 : idxNow()); });
    $$('.pgal img', box).forEach((im, k) => {
      im.addEventListener('click', () => openLB(k + 1));
      im.addEventListener('contextmenu', e => { e.preventDefault(); openLB(k + 1); });
    });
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
        x.drawImage(cutUrl ? cv : await loadImg(img(shownCut)), il, it, iw, ih);
        if (pl && pl.set) {
          const X = il + pl.onPhoto.x * iw, Y = it + pl.onPhoto.y * ih, light = LIGHT_ON.includes(s.main), fac = ESIZES.find(e => e[0] === s.esize)[2];
          x.textAlign = 'center'; x.textBaseline = 'middle';
          if (s.engr === 'text') {
            const f = FONTS[s.font], t = s.text || 'A.B.';
            x.font = `${Math.round(iw * 0.045 * f.k * fac)}px ${f.f}`;
            x.fillStyle = light ? 'rgba(236,214,182,.9)' : 'rgba(40,18,6,.88)';
            x.fillText(f.u ? t.toUpperCase() : t, X, Y);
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
    const saveOrder = o => {
      try {
        const arr = JSON.parse(localStorage.getItem('abs-bag') || '[]');
        arr.push(Object.assign({}, o, { preview: o.preview ? 'saved with the order' : null, engraving: o.engraving && Object.assign({}, o.engraving, { logoData: null }) }));
        localStorage.setItem('abs-bag', JSON.stringify(arr.slice(-20)));
        $('#bag-count').textContent = arr.length;
      } catch (e) { /* хранилище недоступно или полно */ }
    };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('#pdp-done');
      if (!form.checkValidity()) {
        const bad = $$('[required]', form).find(x => !x.checkValidity());
        out.innerHTML = `<div class="ordered"><b>Fill in the delivery address</b><span>${bad ? 'Missing: ' + esc($(`label[for="${bad.id}"]`).textContent.toLowerCase()) + '.' : ''}</span></div>`;
        if (bad) bad.focus();
        return;
      }
      const s = read();
      if (s.engr !== 'no' && s.place === 'other' && !freeUV) {
        out.innerHTML = '<div class="ordered"><b>Mark the engraving spot</b><span>Click on the bag in the photo where you want the engraving.</span></div>';
        if (view !== 'cut') thumbs[0].click();
        stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      const btn = $('button[type="submit"]', form), fd = new FormData(form), pl = placeOf(s);
      if (PAY) {
        const stop = (t, x, el) => { out.innerHTML = `<div class="ordered"><b>${t}</b><span>${x}</span></div>`; if (el) el.focus(); };
        const file = s.engr === 'logo' ? $('#engr-file').files[0] : null;
        if (s.size === 'custom') return stop('Custom size', 'Send us the size you need first. We will reply with the price and timing.', $('#size-custom button'));
        if (s.engr === 'text' && !s.text) return stop('Add the engraving text', 'Type the text to engrave, or choose None.', $('#engr-text'));
        if (s.engr === 'logo' && !file) return stop('Add your logo', 'Choose an image file to engrave, or choose None.', $('#engr-file'));
        if (file && file.size > window.CART.MAX_FILE) return stop('The file is too large', 'Please choose an image up to 5 MB.', $('#engr-file'));
        btn.disabled = true;
        try {
          const shot = await snapshot(s, pl), pv = shot ? await (await fetch(shot)).blob() : null;
          await window.CART.add({
            model: m.id, size: s.size, extra: s.extra, leather: s.leather, main: s.main, second: s.second,
            engraving: s.engr === 'no' ? null : { type: s.engr, text: s.text, size: s.esize, font: FONTS[s.font].n, logoText: $('#engr-ltext').value, place: { spot: pl.spot, onBag: pl.onBag } },
          }, pv, file);
          out.innerHTML = '<div class="ordered"><b>Added to your bag</b><span>You can add another bag or pay now.</span><a class="btn btn--block" href="cart">Go to your bag <span class="ar" aria-hidden="true"></span></a></div>';
        } catch (err) { stop('The bag was not added', esc(err.message)); }
        btn.disabled = false;
        return;
      }
      btn.disabled = true;
      const order = {
        orderId: 'AB-' + Date.now().toString(36).toUpperCase(),
        created: new Date().toISOString(),
        product: { id: m.id, name: m.name, type: m.type },
        size: s.size === 'custom' ? { label: 'Custom size', note: 'dimensions to be agreed' } : { label: m.sizes[s.size].label, dims: m.sizes[s.size].dims },
        extra: s.extra && m.extra ? m.extra.label : null,
        leather: LEATHERS.find(l => l[0] === s.leather)[1],
        mainColour: PAL[s.main].n,
        secondaryColour: s.second ? PAL[s.second].n : null,
        engraving: s.engr === 'no' ? null : {
          type: s.engr,
          text: s.engr === 'text' ? s.text || null : null,
          font: s.engr === 'text' ? FONTS[s.font].n : null,
          size: s.engr === 'text' ? s.esize : null,
          logoFile: s.engr === 'logo' ? (($('#engr-file').files[0] || {}).name || null) : null,
          logoData: s.engr === 'logo' ? logoData : null,
          logoText: s.engr === 'logo' ? (($('#engr-ltext').value || '').trim() || null) : null,
          place: pl
        },
        total: $('#pdp-price').textContent,
        customer: { name: fd.get('name'), email: fd.get('email'), phone: fd.get('phone'), street: fd.get('street'), city: fd.get('city'), zip: fd.get('zip'), country: fd.get('country'), comment: fd.get('note') },
        photoShown: shownCut,
        preview: await snapshot(s, pl)
      };
      let sent = false;
      if (ORDER_URL) { try { sent = (await fetch(ORDER_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(order) })).ok; } catch (err) { /* сервер недоступен */ } }
      saveOrder(order);
      btn.disabled = false;
      const shown = JSON.stringify(order, (k, v) => (k === 'preview' || k === 'logoData') ? (v ? '(image attached)' : v) : v, 2);
      out.innerHTML = `<div class="ordered"><b>Order summary is ready</b><span>${m.name}, ${PAL[s.main].n.toLowerCase()}${s.second ? ' with ' + PAL[s.second].n.toLowerCase() + ' details' : ''}, ${s.size === 'custom' ? 'custom size' : m.sizes[s.size].label}${s.engr !== 'no' ? ', engraving' + (pl && pl.set ? (pl.mode === 'spot' ? ' at spot ' + pl.spot : ' at the spot you marked') : '') : ''}. Total ${$('#pdp-price').textContent}.</span>
        ${order.preview ? `<img class="ordered__img" src="${order.preview}" alt="Your bag with the engraving spot marked">` : ''}
        <span>${sent ? 'Sent to our sales team.' : ORDER_URL ? 'We could not reach the server. The order is saved in this browser.' : 'Concept page: the order is saved in this browser. This is what the sales manager receives, including the secondary colour and the exact engraving spot.'}</span>
        <details class="ordered__data"><summary>Order data for the sales manager</summary><pre>${esc(shown)}</pre></details></div>`;
    });
    const country = $('#a-country');
    if (country && !country.value) country.value = CUR === 'RON' ? 'Romania' : '';
    update();
    addEventListener('resize', () => { if (current === 'product') placeEngraving(read()); });
    if (G && !reduce) {
      G.from('#pdp-stage', { scale: 0.97, duration: 1, ease: 'expo.out' });
      G.from($$('.pdp__title, .opt', box), { y: 34, duration: 1, ease: 'expo.out', stagger: 0.05 });
    }
    if (G && ST && !reduce) $$('.par', box).forEach(el => G.fromTo(el, { yPercent: -5 }, { yPercent: 5, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } }));
    const pm = productMeta(m);
    document.title = pm[0];
    document.querySelector('meta[name="description"]').setAttribute('content', pm[1]);
  }

  /* ---------- router: pages per the brief ---------- */
  const views = Object.fromEntries($$('.view').map(v => [v.dataset.view, v]));

  // Прогрев картинок открытой страницы. Браузерный loading="lazy" тянет файл, только когда
  // картинка почти въехала в экран, и при прокрутке видно пустое место. Поэтому через полсекунды
  // после перехода тихо дотягиваем все отложенные кадры этой страницы в три потока: к моменту
  // прокрутки они уже в кэше и появляются мгновенно. Первый экран при этом не задерживается.
  let warmT = 0;
  function warmView() {
    clearTimeout(warmT);
    warmT = setTimeout(() => idle(() => {
      const v = views[current];
      if (!v) return;
      const els = $$('img[loading="lazy"]', v).filter(el => !el.complete && (el.getAttribute('src') || el.srcset));
      let k = 0;
      const next = () => {
        if (k >= els.length || current !== v.dataset.view) return;
        const el = els[k++], im = new Image();
        im.decoding = 'async';
        im.onload = im.onerror = next;
        if (el.srcset) { im.sizes = el.sizes; im.srcset = el.srcset; }
        im.src = el.getAttribute('src') || '';
      };
      for (let j = 0; j < 3; j++) next();
    }), 500);
  }
  const rendered = new Set();
  const metaDesc = document.querySelector('meta[name="description"]');
  function parse(hash) {
    // без хэша открывается страница самого файла: backpacks.html → Backpacks, bag-bison.html → Bison
    const h = decodeURIComponent((hash || '').replace(/^#/, '')) || window.__PAGE || '';
    if (!h || h === 'home' || h === 'top') return { view: 'home' };
    if (views[h] && h !== 'product') return { view: h };
    if (h.startsWith('bag-') && byId[h.slice(4)]) return { view: 'product', id: h.slice(4) };
    if (h.startsWith('leather-')) return { view: 'catalogue', leather: h.slice(8), scroll: '#cat-cats' };
    const el = document.getElementById(h);
    if (el) { const v = el.closest('.view'); return { view: v ? v.dataset.view : (current || 'home'), scroll: '#' + h, keep: !v }; }
    return { view: 'home' };
  }
  // адреса без решётки: /backpacks, /bag-bison, /catalogue?leather=saffiano; главная — корень
  const urlKey = u => {
    const seg = decodeURIComponent(u.pathname.split('/').pop()).replace(/\.html$/, ''), lt = u.searchParams.get('leather');
    if (seg === 'catalogue' && LEATHERS.some(l => l[0] === lt)) return 'leather-' + lt;
    if (!seg || seg === 'index') return 'home';
    return (views[seg] && seg !== 'product') || (seg.startsWith('bag-') && byId[seg.slice(4)]) ? seg : '';
  };
  const keyUrl = k => k === 'home' || k === 'top' ? './' : k.startsWith('leather-') ? 'catalogue?leather=' + k.slice(8) : k;
  const setUrl = (how, url) => { try { history[how](null, '', url); } catch (e) { /* в песочнице превью адрес менять нельзя — страница всё равно откроется */ } };
  // старые ссылки вида /#backpacks открываются как раньше, а адрес сразу становится чистым
  function locate() {
    const old = location.hash.slice(1);
    if (!old) {
      const k = urlKey(new URL(location.href));
      return parse(k === 'home' && window.__PAGE && !/\/(index\.html)?$/.test(location.pathname) ? '' : k);
    }
    const route = parse(old), known = route.view !== 'home' || old === 'home' || old === 'top';
    setUrl('replaceState', known && !(route.scroll && !old.startsWith('leather-')) ? keyUrl(decodeURIComponent(old)) : location.pathname + location.search);
    return route;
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
      if (route.view === 'home') { fitHero(); show.fitName(); show.layout(); if (document.readyState === 'complete' && window.__heroFeed) window.__heroFeed(); }
      document.dispatchEvent(new CustomEvent('abs:view', { detail: route.view }));
      warmView();
      syncHeader();
      setTimeout(pdpbarSync, 120);
      if (ST) requestAnimationFrame(() => ST.refresh());
    }
    if (!change && route.view === 'home' && !route.scroll) {
      if (lenis) lenis.scrollTo(0, { duration: 1.1, force: true }); else window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    }
    if (route.view === 'catalogue') {
      preLeather = route.leather || null;
      const ln = $('#leather-note');
      if (ln) ln.hidden = !route.leather;
      if (ln && route.leather) ln.textContent = `Every bag below can be made in ${LEATHERS.find(l => l[0] === route.leather)[1]} leather: it is preselected on each bag's page.`;
    }
    if (route.scroll) {
      const t = document.querySelector(route.scroll);
      if (t) requestAnimationFrame(() => requestAnimationFrame(() => scrollToEl(t, smooth && !change)));
    }
  }
  /* телефон: липкая полоса заказа на странице товара — цена всегда видна, кнопка ведёт к форме */
  const pdpbar = document.createElement('div');
  pdpbar.className = 'pdpbar';
  pdpbar.hidden = true;
  pdpbar.innerHTML = '<span class="pdpbar__txt"><b class="pdpbar__name"></b><i class="pdpbar__sum"></i></span><button type="button" class="pdpbar__btn">Order</button>';
  document.body.appendChild(pdpbar);
  const pdpbarName = pdpbar.querySelector('.pdpbar__name'), pdpbarSum = pdpbar.querySelector('.pdpbar__sum');
  let pdpbarObs = null;
  function pdpbarSync() {
    const p = $('#pdp-price'), h = $$('.pdp__title h1')[0] || $$('#pdp h1')[0];
    const on = current === 'product' && !!p;
    pdpbar.hidden = !on;
    document.documentElement.classList.toggle('has-pdpbar', on);
    if (!on) { if (pdpbarObs) { pdpbarObs.disconnect(); pdpbarObs = null; } return; }
    const paint = () => { pdpbarName.textContent = h ? h.textContent.trim() : ''; pdpbarSum.textContent = p.textContent.trim(); };
    paint();
    if (pdpbarObs) pdpbarObs.disconnect();
    pdpbarObs = new MutationObserver(paint);
    pdpbarObs.observe(p, { childList: true, characterData: true, subtree: true });
  }
  pdpbar.querySelector('.pdpbar__btn').addEventListener('click', () => {
    const b = document.querySelector('#pdp button[type=submit]');
    if (b) scrollToEl(b, true);
  });
  setTimeout(pdpbarSync, 500);
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // новая вкладка — дело браузера
    const a = e.target.closest('a[href]');
    if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin) return;
    const key = urlKey(new URL(a.href));
    if (!key) return;
    e.preventDefault();
    if (!mnav.hidden) setMenu(false);
    dialogs.forEach(o => o.close(true));
    const route = parse(key);
    if (a.dataset.scroll) route.scroll = a.dataset.scroll;
    if (location.href !== a.href) setUrl('pushState', a.href);
    go(route);
  });
  addEventListener('popstate', () => go(locate(), false));

  /* ---------- scroll motion ---------- */
  if (G && ST && !reduce) {
    $$('main .par').forEach(el => { if (!el.closest('#pdp')) G.fromTo(el, { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } }); });
    $$('.rise').forEach(el => G.from(el, { y: 44, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } }));
    // параллакс плиток каталога: двигаем саму картинку в пикселях, а не обёртку в процентах.
    // yPercent на обёртке GSAP пересчитывал по её высоте в момент создания твина — каталог тогда
    // ещё скрыт, высота другая, и центрирующий translateY(-50%) улетал на сотни пикселей:
    // фото уезжало за верх плитки («слетели фото»).
    $$('.tile__img img').forEach((el, k) => G.fromTo(el, { y: -16 - k * 2 }, { y: 16 + k * 2, ease: 'none', scrollTrigger: { trigger: el.closest('.tile'), start: 'top bottom', end: 'bottom top', scrub: true } }));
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
  // общие модальные окна: подписка и «Contact us»
  function makeDialog(el, focusSel) {
    let last = null;
    const d = {
      el,
      open() {
        if (!el.hidden) return;
        if (!mnav.hidden) setMenu(false);
        dialogs.forEach(o => { if (o !== d) o.close(true); });
        last = document.activeElement;
        el.hidden = false;
        document.documentElement.classList.add('is-locked');
        if (lenis) lenis.stop();
        if (G && !reduce) G.fromTo($('.pop__box', el), { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: 'expo.out' });
        setTimeout(() => { const f = $(focusSel, el); if (f) f.focus(); }, 50);
      },
      close(silent) {
        if (el.hidden) return;
        el.hidden = true;
        document.documentElement.classList.remove('is-locked');
        if (lenis) lenis.start();
        if (!silent && last && last.focus) last.focus();
      },
    };
    $$('[data-pop-close]', el).forEach(b => b.addEventListener('click', () => d.close()));
    dialogs.push(d);
    return d;
  }
  addEventListener('keydown', e => {
    const d = dialogs.find(o => !o.el.hidden);
    if (!d) return;
    if (e.key === 'Escape') d.close();
    if (e.key === 'Tab') { // фокус не уходит за пределы окна
      const f = $$('input, button, select, textarea, a[href]', d.el).filter(x => !x.disabled && x.offsetParent);
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  /* ---------- contact us: engraving, custom size, corporate orders ---------- */
  const contact = makeDialog($('#contact'), '#ct-name');
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-contact]');
    if (!b) return;
    const topic = b.dataset.contact || (current === 'product' ? 'engraving' : 'other');
    const tr = $(`#ct-form input[name="topic"][value="${topic}"]`);
    if (tr) tr.checked = true;
    const msg = $('#ct-msg');
    if (!msg.value.trim() && current === 'product' && lastProduct) msg.value = `About the ${byId[lastProduct].name}: `;
    $('#ct-note').textContent = '';
    contact.open();
  });
  $('#ct-form').addEventListener('submit', e => {
    e.preventDefault();
    const form = e.target, note = $('#ct-note');
    if (!form.checkValidity()) {
      const bad = $$('input, textarea', form).find(x => !x.checkValidity());
      note.textContent = `Check the field: ${$(`label[for="${bad.id}"]`).textContent.toLowerCase()}.`;
      bad.focus();
      return;
    }
    note.textContent = 'Concept page: messages are not sent anywhere yet. On the live site this goes to our inbox and messengers.';
  });

  (function initPop() {
    const pop = $('#pop'), form = $('#pop-form'), note = $('#pop-note');
    const dlg = makeDialog(pop, '#pop-name');
    let seen = false;
    try { seen = !!localStorage.getItem('abs-pop'); } catch (e) { /* без хранилища покажем один раз за визит */ }
    const open = () => {
      if (seen || !mnav.hidden || dialogs.some(o => !o.el.hidden)) return;
      seen = true;
      try { localStorage.setItem('abs-pop', 'shown'); } catch (e) { /* ok */ }
      dlg.open();
    };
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
  $$('[data-from]').forEach(el => { el.textContent = `${el.dataset.n} models · from ${price(+el.dataset.from)}`; });
  $$('[data-eur]').forEach(el => { el.textContent = (el.dataset.pre || '') + eur(+el.dataset.eur); });
  $('.hero__now-sub').textContent = `${colorName('bison-green')} · ${price(1200)}`;
  const curBtn = $('.hdr__cur');
  curBtn.textContent = CUR === 'RON' ? 'Lei' : '€ EUR';
  curBtn.setAttribute('aria-label', `Currency: ${CUR === 'RON' ? 'Romanian lei' : 'euro'}. Switch to ${CUR === 'RON' ? 'euro' : 'lei'}`);
  curBtn.addEventListener('click', () => {
    try { localStorage.setItem('abs-cur', CUR === 'RON' ? 'EUR' : 'RON'); } catch (e) { /* без хранилища выбор не запомнится */ }
    location.reload();
  });
  go(locate(), false);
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
