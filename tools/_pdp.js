  /* ---------- product page: configurator from the brief ---------- */
  let fontsLoaded = false;
  const loadFonts = () => {
    if (fontsLoaded) return;
    fontsLoaded = true;
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = FONTS_CSS;
    document.head.appendChild(l);
  };
  const ESIZES = [['s', 'Small', 0.55], ['m', 'Medium', 0.8], ['l', 'Large', 1.05]];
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
    preLeather = null;
    const sizeAdd = s => s.add === null ? '<em>Price on request</em>' : s.add ? `<em>+${lei(m.price * s.add)}</em>` : '<em>Included</em>';
    const catModels = MODELS.filter(x => x.cat === m.cat);
    box.innerHTML = `
      <nav class="crumbs" aria-label="Breadcrumb"><a href="#home">Home</a><span aria-hidden="true">/</span><a href="#catalogue">Catalogue</a><span aria-hidden="true">/</span><a href="#${CATS[m.cat].route}">${CATS[m.cat].name}</a><span aria-hidden="true">/</span><span>${m.name}</span></nav>
      <div class="pdp__grid">
        <div class="pdp__media">
          <div class="pdp__stage" id="pdp-stage">
            <img class="is-cut" id="pdp-img" src="${img(m.colors[0])}" alt="${altOf(m.colors[0])}" width="1600" height="1067">
            <p class="engr" id="pdp-engr" hidden></p>
            <img class="engr-logo" id="pdp-logo" alt="" hidden>
            <div class="spots" id="pdp-spots" hidden>${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="spot" data-spot="${n}" aria-label="Engraving spot ${n}">${n}</button>`).join('')}</div>
            <i class="laser" id="pdp-laser" aria-hidden="true"></i>
            <p class="pdp__note" id="pdp-note"></p>
          </div>
          <div class="thumbs" role="group" aria-label="Photos">
            <button type="button" class="thumb is-cut" aria-pressed="true" data-src="cut"><img src="${img(m.colors[0])}" alt="Product view"></button>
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
            <div class="types">${catModels.map(x => `<a class="type" href="#bag-${x.id}"${x.id === m.id ? ' aria-current="page"' : ''}><img src="${img(x.colors[0])}" alt="" loading="lazy">${x.name}</a>`).join('')}</div>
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
        engr.style.fontSize = `calc(clamp(22px, 2.6vw, 48px) * ${f.k * fac})`;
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
      if (view === 'cut') { pimg.classList.add('is-cut'); pimg.src = img(shownCut); pimg.alt = altOf(shownCut); }
      else { pimg.classList.remove('is-cut'); pimg.src = t.dataset.src; pimg.alt = `${m.name}, ${$('img', t).alt.toLowerCase()}`; note.textContent = ''; }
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

