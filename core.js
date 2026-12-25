// Общее для всех страниц: перевод строк, валюта и цены, шапка, меню, окна, плавная прокрутка.
window.ABS = (() => {
  const S = window.SITE, P = window.PRICING, GEO = window.GEO, RATES = window.RATES.eur, L10N = window.L10N || {};
  const { RATE, SHIP, PALETTE, BAGS, MODELS, HIDDEN, CATS } = S;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement, ROOT = root.dataset.root, PAGE = root.dataset.page, LANG = root.lang;
  const G = window.gsap, ST = window.ScrollTrigger;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (G && ST) G.registerPlugin(ST);
  // t(английская строка, {n: 1}) — перевод из lang/<язык>.js; на английском строка остаётся как есть
  const t = (s, v) => (L10N[s] || s).replace(/\{(\w+)\}/g, (m, k) => v && k in v ? v[k] : m);
  const low = s => LANG === 'de' ? s : s.toLowerCase(); // в немецком существительные всегда с большой буквы
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const sess = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) { /* хранилище недоступно */ } } };

  const byId = Object.fromEntries(MODELS.concat(HIDDEN).map(m => [m.id, m]));
  const PAL = Object.fromEntries(PALETTE.map(p => [p.k, p]));
  const model = PAGE.startsWith('bag-') ? byId[PAGE.slice(4)] : null;

  /* ---------- валюта: страна по IP (geo.js), переключается в шапке ---------- */
  // Леи считаем по прайсу, остальные валюты — из евро по курсу ЕЦБ (rates.js, обновляет tools/rates.js). Списываем всегда евро.
  const SIGN = { EUR: ['', '€'], RON: ['', 'lei'], PLN: ['', 'zł'], CZK: ['', 'Kč'], HUF: ['', 'Ft'], SEK: ['', 'kr'], DKK: ['', 'kr.'], NOK: ['', 'kr'], ISK: ['', 'kr'], CHF: ['CHF\u00A0', ''], GBP: ['£', ''], TRY: ['₺', ''], USD: ['$', ''], CAD: ['CA$', ''], AUD: ['A$', ''], NZD: ['NZ$', ''], JPY: ['¥', ''], KRW: ['₩', ''], HKD: ['HK$', ''], SGD: ['S$', ''], ILS: ['₪', ''], MXN: ['MX$', ''], BRL: ['R$\u00A0', ''], ZAR: ['R\u00A0', ''], THB: ['฿', ''], MYR: ['RM\u00A0', ''], INR: ['₹', ''] };
  const known = c => c === 'EUR' || c === 'RON' || (RATES[c] && SIGN[c]) ? c : 'EUR';
  let CUR = 'EUR', EU = true;
  const locate = () => {
    CUR = known(GEO.currency());
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    // доставка заложена в цену: +20 € для Европы, +40 € для остальных стран
    EU = GEO.country ? P.EUROPE.includes(GEO.country) : /^Europe\//.test(tz) || /^Atlantic\/(Canary|Madeira|Azores|Faroe|Reykjavik)$/.test(tz) || /^Asia\/(Nicosia|Famagusta)$/.test(tz) || !tz || tz === 'UTC';
  };
  locate();
  const group = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  const round5 = v => v >= 100 ? Math.round(v / 5) * 5 : Math.round(v);
  const nice = v => { const k = v >= 100000 ? 1000 : v >= 10000 ? 100 : v >= 1000 ? 10 : v >= 100 ? 5 : 1; return Math.round(v / k) * k; };
  const ce = e => CUR === 'EUR' ? e : CUR === 'RON' ? Math.round(e * RATE) : nice(e * RATES[CUR]); // евро → валюта показа
  const cv = l => CUR === 'RON' ? Math.round(l) : ce(round5(l / RATE));                              // лей из прайса → валюта показа
  const bp = l => { const s = EU ? SHIP.eu : SHIP.world; return CUR === 'RON' ? cv(l) + ce(s) : ce(round5(l / RATE) + s); }; // модель с доставкой
  const fmt = v => SIGN[CUR][0] + group(v) + (SIGN[CUR][1] ? '\u00A0' + SIGN[CUR][1] : '');
  const price = l => fmt(bp(l)), eur = e => fmt(ce(e));
  const priceTag = l => `<span data-lei="${l}">${price(l)}</span>`;
  const repaint = []; // страницы добавляют сюда пересчёт своих цен
  const paintPrices = () => {
    $$('[data-lei]').forEach(el => { el.textContent = price(+el.dataset.lei); });
    $$('[data-eur]').forEach(el => { el.textContent = eur(+el.dataset.eur); });
    repaint.forEach(f => f());
    paintLoc();
  };

  /* ---------- язык и валюта в шапке ---------- */
  const locBtn = $('.hdr__cur'), locBox = $('#loc'), curBox = $('#loc-cur');
  const NAMES = (() => { try { const d = new Intl.DisplayNames([LANG], { type: 'currency' }); return c => { const n = d.of(c); return n[0].toUpperCase() + n.slice(1); }; } catch (e) { return c => c; } })();
  function paintLoc() {
    $('.hdr__cur-sum').textContent = CUR;
    curBox.innerHTML = [...new Set([known(GEO.local()), 'EUR', 'USD'])].map(c => `<button type="button" data-cur="${c}" aria-pressed="${c === CUR}"><b>${c}</b> ${esc(NAMES(c))}</button>`).join('');
    paintLangs();
  }
  // человеку — язык его страны и английский; в HTML остаются все, их читает поисковик
  function paintLangs() {
    const on = GEO.langs(), one = on.length < 2;
    $$('a[data-lang]').forEach(a => { a.hidden = !on.includes(a.dataset.lang); });
    $$('.loc__lab--langs,.loc__list--langs,.foot__langs').forEach(e => { e.hidden = one; });
  }
  const locShow = on => { locBox.hidden = !on; locBtn.setAttribute('aria-expanded', String(on)); };
  locBtn.addEventListener('click', () => locShow(locBox.hidden));
  document.addEventListener('click', e => { if (!locBox.hidden && !e.target.closest('.loc')) locShow(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !locBox.hidden) { locShow(false); locBtn.focus(); } });
  curBox.addEventListener('click', e => {
    const b = e.target.closest('[data-cur]');
    if (!b) return;
    GEO.choose('cur', b.dataset.cur);
    CUR = known(b.dataset.cur);
    paintPrices();
    locShow(false); locBtn.focus();
  });
  $$('a[data-lang]').forEach(a => a.addEventListener('click', () => { GEO.choose('lang', a.dataset.lang); sess.set('abs-lang-pay', null); if (location.search) a.search = location.search; }));

  /* ---------- картинки и названия ---------- */
  const pic = p => ROOT + p;
  const img = id => pic(`img/${id}.webp`);
  const ss = id => `${pic(`img/m/${id}.webp`)} 800w, ${img(id)} 1600w`; // лёгкая версия для телефонов
  const small = () => innerWidth < 760;
  const colour = k => t(PAL[k].n);
  const colorName = id => { const b = BAGS[id]; return colour(b.main) + (b.second ? ' + ' + low(colour(b.second)) : ''); };
  const altOf = id => t('{name} leather bag in {colour}', { name: byId[BAGS[id].model].name, colour: low(colorName(id)) });
  const fit = (el, maxW, maxH, min = 40) => {
    el.style.fontSize = '100px';
    const w = el.offsetWidth || 1;
    el.style.fontSize = Math.max(min, Math.min(maxH, 100 * maxW / w)) + 'px';
  };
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
  const idle = fn => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 1200));

  /* ---------- плавная прокрутка ---------- */
  let lenis = null;
  if (!reduce && window.Lenis && !matchMedia('(pointer: coarse)').matches) {
    lenis = new window.Lenis({ lerp: 0.09 });
    if (G && ST) {
      lenis.on('scroll', ST.update);
      G.ticker.add(x => lenis.raf(x * 1000));
      G.ticker.lagSmoothing(0);
    } else {
      const loop = x => { lenis.raf(x); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
  }
  const scrollToEl = (el, smooth = true) => {
    const h = $('#hdr').offsetHeight + 12;
    if (lenis) lenis.scrollTo(el, { offset: -h, immediate: !smooth });
    else window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - h, behavior: smooth && !reduce ? 'smooth' : 'auto' });
  };

  /* ---------- шапка ---------- */
  const dialogs = []; // открытые модальные окна (подписка, контакт)
  const hdr = $('#hdr'), hero = $('#top'), menuBtn = $('.hdr__menu'), mnav = $('#mnav');
  const syncHeader = () => hdr.classList.toggle('is-solid', !hero || window.scrollY > hero.offsetHeight - 90);
  addEventListener('scroll', syncHeader, { passive: true });
  /* шапка прячется при прокрутке вниз и выезжает при прокрутке вверх */
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY, d = y - lastY;
    if (y < 120 || !mnav.hidden || !locBox.hidden) { hdr.classList.remove('is-away'); root.classList.remove('is-scrolldown'); lastY = y; return; }
    if (Math.abs(d) < 8) return;
    hdr.classList.toggle('is-away', d > 0);
    root.classList.toggle('is-scrolldown', d > 0);
    lastY = y;
  }, { passive: true });
  // вид шапки для A/B-теста: 'classic' — разделы в строке, 'menu' — полноэкранное меню
  try { const v = localStorage.getItem('abs-hdr'); if (v === 'menu' || v === 'classic') root.dataset.hdr = v; } catch (e) { /* хранилище недоступно */ }
  $$('[data-hdr-set]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.hdrSet === root.dataset.hdr));
    b.addEventListener('click', () => {
      try { localStorage.setItem('abs-hdr', b.dataset.hdrSet); } catch (e) { /* ok */ }
      root.dataset.hdr = b.dataset.hdrSet;
      $$('[data-hdr-set]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    });
  });
  const setMenu = open => {
    if (open) { const mi = $('.mnav__pic img'); if (!mi.getAttribute('src')) mi.src = mi.dataset.src; } // картинка меню — только при первом открытии
    mnav.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    $('.hdr__menu-label', menuBtn).textContent = open ? t('Close') : t('Menu');
    hdr.classList.toggle('is-open', open);
    root.classList.toggle('is-locked', open);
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
    const photo = !!a.dataset.photo, src = img(photo ? a.dataset.photo : a.dataset.pic);
    if (mPic.getAttribute('src') === src) return;
    const swap = () => { mPic.src = src; mBox.classList.toggle('is-photo', photo); };
    if (G && !reduce) G.to(mPic, { opacity: 0, x: -30, duration: 0.18, onComplete: () => { swap(); G.fromTo(mPic, { opacity: 0, x: 40 }, { opacity: 1, x: 0, duration: 0.6, ease: 'expo.out' }); } });
    else swap();
  }));

  /* ---------- выпадающая витрина раздела (обычное меню на десктопе) ---------- */
  const dd = $('#dd'), ddBox = $('.dd__in', dd), ddLinks = $$('.hdr__nav > a[data-dd]');
  let ddKey = null, ddT = 0;
  const ddFill = key => {
    const list = MODELS.filter(m => m.cat === key), cat = CATS[key];
    ddBox.innerHTML = `<div class="dd__row" style="--n:${Math.min(list.length, 6)}">${list.map(m => `<a class="dd__card" href="bag-${m.id}">
        <span class="dd__pic"><img src="${pic(`img/m/${m.colors[0]}.webp`)}" alt="${altOf(m.colors[0])}" loading="lazy" decoding="async"></span>
        <span class="dd__n"><span>${m.name}</span>${priceTag(m.price)}</span>
        <span class="dd__s">${t(m.type)}</span></a>`).join('')}</div>
      <div class="dd__side">
        <p class="dd__lab">${t('Leather')}</p>
        <a href="catalogue?leather=crazy-horse">Crazy Horse</a>
        <a href="catalogue?leather=saffiano">Saffiano</a>
        <a href="catalogue?leather=kentucky">Kentucky</a>
        <a class="dd__all" href="${cat.route}">${t('All ' + cat.name.toLowerCase())} &rarr;</a>
      </div>`;
  };
  const ddShow = key => {
    if (ddKey === key) return;
    ddKey = key;
    dd._y = scrollY;
    ddFill(key);
    dd.hidden = false;
    hdr.classList.add('is-solid');
    ddLinks.forEach(a => { const on = a.dataset.dd === key; a.classList.toggle('is-dd', on); a.setAttribute('aria-expanded', String(on)); });
    if (G && !reduce) G.fromTo($$('.dd__card, .dd__side', dd), { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'expo.out', stagger: 0.03 });
  };
  const ddHide = () => {
    if (ddKey === null) return;
    ddKey = null;
    dd.hidden = true;
    syncHeader();
    ddLinks.forEach(a => { a.classList.remove('is-dd'); a.setAttribute('aria-expanded', 'false'); });
  };
  const ddLater = () => { clearTimeout(ddT); ddT = setTimeout(ddHide, 120); };
  const ddNow = key => { clearTimeout(ddT); ddShow(key); };
  ddLinks.forEach(a => {
    a.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') ddNow(a.dataset.dd); });
    a.addEventListener('focus', () => ddNow(a.dataset.dd));
  });
  $('.hdr__nav').addEventListener('pointerleave', ddLater);
  dd.addEventListener('pointerenter', () => clearTimeout(ddT));
  dd.addEventListener('pointerleave', ddLater);
  addEventListener('keydown', e => { if (e.key === 'Escape') ddHide(); });
  addEventListener('scroll', () => { if (ddKey !== null && Math.abs(scrollY - (dd._y || 0)) > 160) ddHide(); }, { passive: true });
  addEventListener('pageshow', e => { if (e.persisted) { ddHide(); if (!mnav.hidden) setMenu(false); } }); // «назад» возвращает страницу с открытым меню

  /* ---------- карточки: цвета, фото при наведении, ранняя загрузка фото товара ---------- */
  const warmed = new Set();
  const warmFrom = e => {
    const a = e.target.closest && e.target.closest('a[href^="bag-"]'), m = a && byId[a.getAttribute('href').slice(4)];
    if (!m) return;
    if (!warmed.has(m.id)) {
      warmed.add(m.id);
      const list = [...m.colors.map(c => small() ? pic(`img/m/${c}.webp`) : img(c)), ...[1, 2, 3].map(k => pic(`img/g/${m.gal || m.id}-${k}.webp`))];
      list.forEach((src, k) => setTimeout(() => { const im = new Image(); im.decoding = 'async'; im.src = src; }, k * 60));
    }
    const alt = e.type === 'pointerover' && e.pointerType === 'mouse' && a.querySelector('.card__alt[data-src]'); // фото при наведении — только если наводят мышью
    if (alt) { alt.src = alt.dataset.src; alt.removeAttribute('data-src'); }
  };
  document.addEventListener('pointerover', warmFrom, { passive: true });
  document.addEventListener('touchstart', warmFrom, { passive: true });
  document.addEventListener('focusin', warmFrom);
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

  // Прогрев картинок: через полсекунды тихо дотягиваем отложенные кадры страницы в три потока,
  // чтобы при прокрутке не было пустых мест. Первый экран не задерживается.
  setTimeout(() => idle(() => {
    const els = $$('main img[loading="lazy"]').filter(el => !el.complete && (el.getAttribute('src') || el.srcset));
    let k = 0;
    const next = () => {
      if (k >= els.length) return;
      const el = els[k++], im = new Image();
      im.decoding = 'async';
      im.onload = im.onerror = next;
      if (el.srcset) { im.sizes = el.sizes; im.srcset = el.srcset; }
      im.src = el.getAttribute('src') || '';
    };
    for (let j = 0; j < 3; j++) next();
  }), 500);

  /* ---------- ссылки: прокрутка к блоку и старые адреса с решёткой ---------- */
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // новая вкладка — дело браузера
    const a = e.target.closest('a[href]');
    if (!a || a.target || a.dataset.lang || a.origin !== location.origin) return;
    const here = a.pathname === location.pathname && a.search === location.search, sel = a.dataset.scroll;
    if (!here) { if (sel) sess.set('abs-scroll', sel); return; }
    e.preventDefault();
    if (!mnav.hidden) setMenu(false);
    ddHide();
    dialogs.forEach(o => o.close(true));
    const el = sel && $(sel);
    if (el) scrollToEl(el);
    else if (lenis) lenis.scrollTo(0, { duration: 1.1, force: true }); else window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  });
  const later = el => requestAnimationFrame(() => requestAnimationFrame(() => scrollToEl(el, false)));
  const wanted = sess.get('abs-scroll');
  if (wanted) { sess.set('abs-scroll', null); const el = $(wanted); if (el) later(el); }
  const old = decodeURIComponent(location.hash.slice(1)); // /#backpacks, /#bag-bison, /#leather-kentucky
  if (old) {
    const lt = old.startsWith('leather-') && S.LEATHERS.some(l => l[0] === old.slice(8));
    if (lt) location.replace('catalogue?leather=' + old.slice(8));
    else if (/^(catalogue|travel-bags|backpacks|messenger-bags|about|privacy|terms|cookies|impressum)$/.test(old) || (old.startsWith('bag-') && byId[old.slice(4)])) location.replace(old);
    else {
      const el = document.getElementById(old);
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* в песочнице адрес менять нельзя */ }
      if (el) later(el);
    }
  }

  // каталог с выбранной кожей: подпись, прокрутка к разделам и кожа по умолчанию на странице сумки
  if (PAGE === 'catalogue') {
    const lt = S.LEATHERS.find(l => l[0] === new URLSearchParams(location.search).get('leather')), note = $('#leather-note');
    sess.set('abs-leather', lt ? lt[0] : null);
    if (lt) { note.textContent = t("Every bag below can be made in {leather} leather: it is preselected on each bag's page.", { leather: lt[1] }); note.hidden = false; later($('#cat-cats')); }
  }

  /* ---------- движение при прокрутке ---------- */
  if (G && ST && !reduce) {
    $$('main .par').forEach(el => G.fromTo(el, { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } }));
    $$('.rise').forEach(el => G.from(el, { y: 44, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } }));
    // параллакс плиток каталога: двигаем саму картинку в пикселях, а не обёртку в процентах, иначе фото уезжает за край плитки
    $$('.tile__img img').forEach((el, k) => G.fromTo(el, { y: -16 - k * 2 }, { y: 16 + k * 2, ease: 'none', scrollTrigger: { trigger: el.closest('.tile'), start: 'top bottom', end: 'bottom top', scrub: true } }));
  }

  /* ---------- окна: подписка и «Contact us» ---------- */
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
        root.classList.add('is-locked');
        if (lenis) lenis.stop();
        if (G && !reduce) G.fromTo($('.pop__box', el), { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: 'expo.out' });
        setTimeout(() => { const f = $(focusSel, el); if (f) f.focus(); }, 50);
      },
      close(silent) {
        if (el.hidden) return;
        el.hidden = true;
        root.classList.remove('is-locked');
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
  const labelOf = (x, form) => low($(`label[for="${x.id}"]`, form).textContent.trim());

  // Отправка форм: сервер шлёт письмо на тот же ящик, что и заказы
  const SUBSCRIBED = () => t('Thank you! You are subscribed. We will email you the code for your free engraving.');
  async function send(form, note, data, done) {
    const btn = $('button[type="submit"]', form);
    if (btn.disabled) return false;
    btn.disabled = true;
    note.textContent = t('Sending…');
    let ok = false, status = 0;
    try {
      const r = await fetch(S.CHECKOUT_URL + '/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, trap: form.elements.trap.value, page: (LANG === 'en' ? '' : LANG + '/') + PAGE, lang: LANG }) });
      ok = r.ok; status = r.status;
    } catch (e) { /* нет связи */ }
    btn.disabled = false;
    note.textContent = ok ? done : status === 429 ? t('Too many attempts. Please wait a minute and try again.') : t('Not sent. Please try again or write to us on WhatsApp.');
    if (ok) form.reset();
    return ok;
  }

  const contact = makeDialog($('#contact'), '#ct-name');
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-contact]');
    if (!b) return;
    const tr = $(`#ct-form input[name="topic"][value="${b.dataset.contact || (model ? 'engraving' : 'other')}"]`);
    if (tr) tr.checked = true;
    const msg = $('#ct-msg');
    if (!msg.value.trim() && model) msg.value = t('About the {name}:', { name: model.name }) + ' ';
    $('#ct-note').textContent = '';
    contact.open();
  });
  $('#ct-form').addEventListener('submit', e => {
    e.preventDefault();
    const form = e.target, note = $('#ct-note'), bad = $$('input, textarea', form).find(x => !x.checkValidity());
    if (bad) { note.textContent = t('Check the field: {field}.', { field: labelOf(bad, form) }); bad.focus(); return; }
    const f = form.elements;
    send(form, note, { kind: 'message', topic: f.topic.value, name: f.name.value, contact: f.contact.value, message: f.message.value }, t('Thank you! Your message has been sent. We will reply as soon as we can.'));
  });
  $('#news-form').addEventListener('submit', e => {
    e.preventDefault();
    const email = $('#news-email').value.trim(), note = $('#news-note');
    if (!/^\S+@\S+\.\S+$/.test(email)) { note.textContent = t('Enter an email address, for example name@example.com.'); return; }
    send(e.target, note, { kind: 'subscribe', email }, SUBSCRIBED());
  });
  (function initPop() {
    const form = $('#pop-form'), note = $('#pop-note'), dlg = makeDialog($('#pop'), '#pop-name');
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
      const bad = $$('input', form).find(x => !x.checkValidity());
      if (bad) { note.textContent = bad.type === 'checkbox' ? t('Please accept the privacy policy to subscribe.') : t('Check the field: {field}.', { field: labelOf(bad, form) }); bad.focus(); return; }
      const f = form.elements;
      send(form, note, { kind: 'subscribe', name: f.name.value, email: f.email.value.trim(), phone: f.phone.value }, SUBSCRIBED())
        .then(ok => { if (ok) try { localStorage.setItem('abs-pop', 'subscribed'); } catch (e2) { /* ok */ } });
    });
    // показываем через 25 секунд на странице или после половины страницы, один раз; в корзине и оплате не мешаем
    if (/^(cart|thank-you|payment-cancelled)$/.test(PAGE)) seen = true;
    setTimeout(open, 25000);
    addEventListener('scroll', () => { if (!seen && !model && scrollY > document.body.scrollHeight * 0.5) open(); }, { passive: true });
    $$('[data-open-pop]').forEach(b => b.addEventListener('click', () => { seen = false; open(); }));
  })();

  // WhatsApp: на странице сумки в сообщение подставляется её название
  if (model) $$('a[data-wa]').forEach(a => { a.href = 'https://wa.me/380961476875?text=' + encodeURIComponent(t('Hello! I would like to ask about the {name} bag.', { name: model.name })); });

  /* ---------- размеры ---------- */
  const refits = [() => {
    const f = $('.foot'), cs = getComputedStyle(f);
    fit($('.foot__mark span'), f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), 9999);
  }];
  const refit = () => { refits.forEach(f => f()); if (ST) ST.refresh(); };
  addEventListener('load', refit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
  let rt = 0, lastW = innerWidth;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { if (Math.abs(innerWidth - lastW) < 2) { if (ST) ST.refresh(); return; } lastW = innerWidth; refit(); }, 160);
  });
  refits[0]();
  syncHeader();
  paintPrices();
  GEO.onchange(() => { locate(); paintPrices(); });

  return { $, $$, G, ST, reduce, lenis, t, low, esc, sess, LANG, PAGE, byId, PAL, model, colour, colorName, altOf, pic, img, ss, small, idle, fit, swapImg, scrollToEl, repaint, refits, ce, cv, bp, fmt, price, eur, get EU() { return EU; }, get CUR() { return CUR; } };
})();
