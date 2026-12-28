// Главная: лента сумок на первом экране, карусель коллекции, фильтр карточек.
(() => {
  const { $, $$, G, ST, reduce, t, byId, PAL, pic, img, ss, small, fit, swapImg, colorName, altOf, price, repaint, refits } = window.ABS;
  const { HERO, BAGS, MODELS } = window.SITE;
  const hero = $('#top');

  /* ---------- ролики под блоком про дорожные сумки ---------- */
  (function initClips() {
    const vids = $$('.clip video');
    if (!vids.length || !('IntersectionObserver' in window)) return;
    const still = reduce || (navigator.connection && navigator.connection.saveData);
    // обложка — на подходе к блоку, сам ролик — когда до него долистали: первый экран не тяжелее
    const near = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.poster = e.target.dataset.poster; near.unobserve(e.target);
    }), { rootMargin: '600px 0px' });
    const seen = new IntersectionObserver(es => es.forEach(e => {
      const v = e.target;
      if (!e.isIntersecting) return v.pause();
      if (!v.getAttribute('src')) v.src = v.dataset.src;
      v.muted = true;
      const p = v.play(); if (p) p.catch(() => {});
    }), { threshold: 0.35 });
    vids.forEach(v => { near.observe(v); if (!still) seen.observe(v); });
  })();

  /* ---------- hero "video": bags and colours change fast ---------- */
  const heroLine = $('.hero__name-line');
  const fitHero = () => { fit(heroLine, innerWidth * 0.96, hero.clientHeight * 0.62); };
  refits.push(fitHero);
  (function initHero() {
    const imgs = $$('.hero__bag'), cnt = $('.hero__count b'), bar = $('.hero__progress i'), tgl = $('.hero__toggle'), now = $('.hero__now');
    const N = HERO.length, STEP = 1000;
    $('.hero__count span').textContent = String(N).padStart(2, '0');
    // кадры грузятся очередями: следующий — после предыдущего, чтобы не мешать первому экрану
    const pre = HERO.map((id, k) => ({ src: k === 0 ? $('.hero__bag').currentSrc || $('.hero__bag').src : small() ? pic(`img/m/${id}.webp`) : img(id), ok: k === 0 }));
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
    const startFeed = () => { for (let k = 0; k < LANES; k++) feed(); };
    if (document.readyState === 'complete') setTimeout(startFeed); else addEventListener('load', startFeed, { once: true });
    let i = 0, on = 0, playing = !reduce, inView = true, timer = 0, nameT = 0;
    function setName(txt) {
      heroLine.innerHTML = [...txt.toUpperCase()].map(c => `<span>${c}</span>`).join('');
      fitHero();
      // имя должно успеть выехать до следующего кадра: 0.4 с + разбег не длиннее 0.12 с на слово
      if (G && !reduce) G.fromTo(heroLine.children, { yPercent: 108 }, { yPercent: 0, duration: 0.4, ease: 'power3.out', stagger: Math.min(0.016, 0.12 / Math.max(1, txt.length)) });
    }
    const sub = () => { $('.hero__now-sub', now).textContent = `${colorName(HERO[i])} · ${price(byId[BAGS[HERO[i]].model].price)}`; };
    sub(); repaint.push(sub);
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
          sub();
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
      tgl.textContent = playing ? t('Pause') : t('Play');
      tgl.setAttribute('aria-pressed', String(!playing));
      schedule();
    });
    if (reduce) tgl.textContent = t('Next');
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
  (function initShow() {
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
    const fitName = () => { fit(nameSpan, innerWidth * 0.98, stage.clientHeight * 0.72); };
    function setInfo() {
      const m = MODELS[idx], s = slides[idx], id = m.colors[s.c], b = BAGS[id];
      sec.style.setProperty('--tint', b.tint);
      sec.style.setProperty('--deep', b.dark);
      nameSpan.textContent = m.name.toUpperCase();
      fitName();
      ui.idx.textContent = String(idx + 1).padStart(2, '0');
      ui.type.textContent = t(m.type);
      ui.title.textContent = m.name;
      ui.spec.textContent = [t(m.leather), t(m.sizes[0].dims), t('Made to order in {lead}', { lead: t(m.lead) })].join(' · ');
      ui.price.textContent = price(m.price);
      ui.color.textContent = colorName(id);
      ui.view.setAttribute('href', `bag-${m.id}`);
      ui.colors.innerHTML = m.colors.map((cid, k) => `<button type="button" class="dot" style="--c:${PAL[BAGS[cid].main].c};background-image:url(${pic(PAL[BAGS[cid].main].img)});background-size:cover" aria-label="${colorName(cid)}" aria-pressed="${k === s.c}" data-k="${k}"></button>`).join('');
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
    refits.push(fitName, layout);
    repaint.push(() => { ui.price.textContent = price(MODELS[idx].price); });
  })();

  /* ---------- фильтр карточек по разделам ---------- */
  document.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    const sec = chip.closest('section'), cat = chip.dataset.cat;
    $$('.chip', sec).forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
    const cards = $$('.card', sec);
    cards.forEach(c => { c.hidden = cat !== 'all' && c.dataset.cat !== cat; });
    const vis = cards.filter(c => !c.hidden);
    $('.listing__count', sec).textContent = vis.length;
    if (G && !reduce && vis.length) G.fromTo(vis, { y: 40 }, { y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.04 });
    if (ST) ST.refresh();
  });
})();
