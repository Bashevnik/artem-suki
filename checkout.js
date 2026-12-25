// Страница корзины с переходом на Stripe и страница «Спасибо». Цены здесь всегда в евро: столько и списывается.
(() => {
  const S = window.SITE, P = window.PRICING, C = window.CART, ABS = window.ABS, { $, t, low, esc, colour, pic, PAGE, LANG } = ABS;
  const API = S.CHECKOUT_URL.replace(/\/$/, '');
  const eur = v => v + '\u00A0€';
  const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* хранилище недоступно */ } }, del: k => { try { localStorage.removeItem(k); } catch (e) { /* ok */ } } };

  if (PAGE === 'cart') cart();
  if (PAGE === 'thank-you') thanks();

  function cart() {
    const form = $('#cart-form'), box = $('#cart-items'), out = $('#cart-note'), pay = $('#cart-pay');
    let urls = [], seq = 0;
    const names = new Intl.DisplayNames([LANG], { type: 'region' });
    const opts = l => l.map(c => [c, names.of(c)]).sort((a, b) => a[1].localeCompare(b[1], LANG)).map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('');
    $('#c-country').innerHTML = `<option value="">${t('Choose a country')}</option><optgroup label="${t('Europe')}">${opts(P.EUROPE)}</optgroup><optgroup label="${t('Other countries')}">${opts(P.WORLD)}</optgroup>`;
    const FIELDS = ['name', 'email', 'phone', 'street', 'city', 'zip', 'country', 'note'];
    const saved = ls.get('abs-address');
    if (saved) for (const k of FIELDS) if (typeof saved[k] === 'string') form.elements[k].value = saved[k];
    const address = () => Object.fromEntries(FIELDS.map(k => [k, form.elements[k].value.trim()]));
    const price = c => P.bag(c, P.shipFor(form.elements.country.value || (ABS.EU ? 'RO' : 'US')));

    function describe(c) {
      const m = P.model(c.model), e = c.engraving, at = e && (e.place.spot ? t('spot {n}', { n: e.place.spot }) : t('a spot you marked on the bag'));
      return {
        name: `${m.name} · ${t(m.type)}`, main: colour(c.main),
        spec: [S.LEATHERS.find(l => l[0] === c.leather)[1], colour(c.main) + (c.second ? ' + ' + low(colour(c.second)) : ''), t(m.sizes[c.size].label), c.extra && t(m.extra.label)].filter(Boolean).join(' · '),
        engraving: !e ? t('none') : e.type === 'text' ? `“${e.text}”, ${t('font {n}', { n: e.font })}, ${t('size {s}', { s: e.size.toUpperCase() })}, ${at}` : `${t('logo or drawing')}${e.logoText ? ` + “${e.logoText}”` : ''}, ${at}`,
      };
    }
    async function render() {
      const my = ++seq, list = await C.all();
      if (my !== seq) return;
      urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
      $('#cart-empty').hidden = !!list.length; $('#cart-full').hidden = !list.length;
      let total = 0;
      box.innerHTML = list.map(it => {
        let d, p;
        try { P.clean(it.config); d = describe(it.config); p = price(it.config); } catch (e) { return `<li class="cart__item"><div class="cart__txt"><p>${t('This bag is no longer available.')}</p><button type="button" class="cart__del" data-del="${it.id}">${t('Remove')}</button></div></li>`; }
        total += p.total;
        let src = pic(`img/m/${P.model(it.config.model).colors[0]}.webp`);
        if (it.preview) { src = URL.createObjectURL(it.preview); urls.push(src); }
        return `<li class="cart__item"><img src="${src}" alt="${esc(d.name)}, ${esc(low(d.main))}" width="240" height="180">
          <div class="cart__txt"><div class="cart__top"><h2><a href="bag-${it.config.model}">${esc(d.name)}</a></h2><b>${eur(p.total)}</b></div>
          <p>${esc(d.spec)}</p>
          <p>${t('Engraving')}: ${esc(d.engraving)}${p.engraving ? ', ' + eur(p.engraving) : ''}</p>
          <button type="button" class="cart__del" data-del="${it.id}" aria-label="${t('Remove')} ${esc(d.name)}">${t('Remove')}</button></div></li>`;
      }).join('');
      $('#cart-total').textContent = eur(total);
      $('span', pay).textContent = t('Pay {sum}', { sum: eur(total) });
    }
    box.addEventListener('click', async e => { const b = e.target.closest('[data-del]'); if (b) { await C.remove(b.dataset.del); render(); } });
    form.addEventListener('change', () => { ls.set('abs-address', address()); render(); });
    C.onchange(render); ABS.repaint.push(render);

    const say = (title, text) => { out.innerHTML = `<div class="ordered" role="alert"><b>${esc(title)}</b><span>${esc(text)}</span></div>`; };
    const ERR = {
      too_many: t('Too many attempts. Please wait a minute and try again.'), file_too_large: t('A logo file is larger than 5 MB. Remove that bag and add it again with a smaller file.'),
      file_type: t('A logo file is not a PNG, JPG, WEBP or SVG image. Remove that bag and add it again with another file.'), too_large: t('The files in your bag are too large together. Please pay for some of the bags first.'),
    };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const wrong = [...form.elements].find(x => x.willValidate && !x.checkValidity());
      if (wrong) { say(t('Check your details'), wrong.type === 'checkbox' ? t('Please accept the terms of sale.') : t('Please fill in: {field}.', { field: low($(`label[for="${wrong.id}"]`).textContent) })); wrong.focus(); return; }
      const list = await C.all();
      if (!list.length) return render();
      pay.disabled = true; out.textContent = '';
      try {
        const fd = new FormData();
        fd.append('order', JSON.stringify({ items: list.map(x => x.config), customer: address(), terms: true, total: list.reduce((s, x) => s + price(x.config).total, 0) }));
        list.forEach((x, i) => { if (x.preview) fd.append('preview-' + i, x.preview, 'preview.jpg'); if (x.logo) fd.append('logo-' + i, x.logo, 'logo'); });
        const r = await fetch(API + '/checkout', { method: 'POST', body: fd }), j = await r.json().catch(() => ({}));
        if (r.ok && j.url) {
          ls.set('abs-pending', { order: j.order, ids: list.map(x => x.id) });
          ABS.sess.set('abs-lang-pay', LANG); // Stripe возвращает на английский адрес, geo.js вернёт на язык покупателя
          location.assign(j.url); return;
        }
        if (j.error === 'price_changed') say(t('The price has changed'), t('The new total is {sum}. Please reload the page and check your bag.', { sum: eur(j.total) }));
        else say(t('Payment did not start'), ERR[j.error] || t('You have not been charged and your bag is saved. Please try again in a few minutes or contact us.'));
      } catch (err) { say(t('No connection'), t('You have not been charged and your bag is saved. Check your connection and try again.')); }
      pay.disabled = false;
    });
    // «Назад» со страницы Stripe возвращает страницу из памяти браузера с выключенной кнопкой
    addEventListener('pageshow', () => { pay.disabled = false; });
    render();
  }

  // ---- «Спасибо»: оплачено или ещё подтверждается, говорит сервер ----
  async function thanks() {
    const q = new URLSearchParams(location.search), order = q.get('order'), key = q.get('t'), txt = $('#ty-text');
    if (!order || !key) { txt.textContent = t('There is no order to show here.'); return; }
    $('#ty-order').textContent = t('Order {n}', { n: order });
    txt.textContent = t('We are confirming your payment.');
    for (let i = 0; i < 12; i++) {
      let s = null;
      try { const r = await fetch(`${API}/status?order=${encodeURIComponent(order)}&t=${encodeURIComponent(key)}`); s = r.ok ? await r.json() : null; } catch (e) { /* попробуем ещё раз */ }
      if (s && (s.status === 'paid' || s.status === 'processing')) {
        const p = ls.get('abs-pending');
        if (p && p.order === order) { await C.remove(...p.ids); ls.del('abs-pending'); }
        txt.textContent = s.status === 'paid' ? t('We have received your payment of {sum}. We now start making your order, it takes 10–14 days.', { sum: eur(s.total) }) : t('Your bank is still processing the payment. We start making your order as soon as it arrives.');
        return;
      }
      if (s && s.status === 'failed') { txt.textContent = t('The payment did not go through. Your bag is saved, you can try again.'); return; }
      await new Promise(r => setTimeout(r, 2500));
    }
    txt.textContent = t('The confirmation is taking longer than usual. Please do not pay again. Contact us with your order number and we will check it.');
  }
})();
