// Корзина и переход к оплате. Подключается, только когда в data.js заполнен CHECKOUT_URL.
(() => {
  const S = window.SITE, P = window.PRICING, $ = (s, r = document) => r.querySelector(s);
  const API = S.CHECKOUT_URL.replace(/\/$/, '');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const eur = v => v + '\u00A0€';
  const MAX_FILE = 5 * 1048576;

  // ---- хранилище: картинки и логотипы в localStorage не помещаются, поэтому IndexedDB ----
  let mem = null; // запасной вариант, если браузер не даёт IndexedDB
  const db = new Promise((res, rej) => {
    const r = indexedDB.open('abs-cart', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }).catch(() => { mem = new Map(); return null; });
  const tx = async (mode, fn) => {
    const d = await db;
    return new Promise((res, rej) => { const t = d.transaction('items', mode), q = fn(t.objectStore('items')); t.oncomplete = () => res(q.result); t.onerror = t.onabort = () => rej(t.error); });
  };
  const all = async () => { await db; const l = mem ? [...mem.values()] : await tx('readonly', s => s.getAll()); return l.sort((a, b) => a.added - b.added); };
  const put = async it => { await db; return mem ? void mem.set(it.id, it) : tx('readwrite', s => s.put(it)); };
  const del = async id => { await db; return mem ? void mem.delete(id) : tx('readwrite', s => s.delete(id)); };
  const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* хранилище недоступно */ } }, del: k => { try { localStorage.removeItem(k); } catch (e) { /* ok */ } } };

  const bus = 'BroadcastChannel' in window ? new BroadcastChannel('abs-cart') : null;
  const count = async () => { $('#bag-count').textContent = (await all()).length; };
  const changed = async () => { await count(); if (bus) bus.postMessage(1); };
  if (bus) bus.onmessage = () => { count(); if (shown('cart')) render(); };
  const shown = v => { const e = $(`.view[data-view="${v}"]`); return !!e && !e.hidden; };

  window.CART = {
    MAX_FILE,
    async add(config, preview, logo) {
      const list = await all();
      if (list.length >= P.MAX_ITEMS) throw new Error(`The bag holds up to ${P.MAX_ITEMS} items. Please pay for these first.`);
      await put({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), added: Date.now(), config: P.clean(config), preview: preview || null, logo: logo || null });
      await changed();
    },
  };

  // ---- страница корзины ----
  const form = $('#cart-form'), box = $('#cart-items'), out = $('#cart-note');
  let urls = [], seq = 0;
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  const opts = l => l.map(c => [c, names.of(c)]).sort((a, b) => a[1].localeCompare(b[1])).map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('');
  $('#c-country').innerHTML = `<option value="">Choose a country</option><optgroup label="Europe">${opts(P.EUROPE)}</optgroup><optgroup label="Other countries">${opts(P.WORLD)}</optgroup>`;
  const FIELDS = ['name', 'email', 'phone', 'street', 'city', 'zip', 'country', 'note'];
  const saved = ls.get('abs-address');
  if (saved) for (const k of FIELDS) if (typeof saved[k] === 'string') form.elements[k].value = saved[k];
  const address = () => Object.fromEntries(FIELDS.map(k => [k, form.elements[k].value.trim()]));

  const price = c => P.bag(c, P.shipFor(form.elements.country.value || (window.ABS_EU === false ? 'US' : 'RO')));
  async function render() {
    const my = ++seq, list = await all();
    if (my !== seq) return;
    urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    $('#cart-empty').hidden = !!list.length; $('#cart-full').hidden = !list.length;
    let total = 0;
    box.innerHTML = list.map(it => {
      let d, p;
      try { P.clean(it.config); d = P.describe(it.config); p = price(it.config); } catch (e) { return `<li class="cart__item"><div class="cart__txt"><p>This bag is no longer available.</p><button type="button" class="cart__del" data-del="${it.id}">Remove</button></div></li>`; }
      total += p.total;
      let src = `img/m/${S.MODELS.find(m => m.id === it.config.model).colors[0]}.webp`;
      if (it.preview) { src = URL.createObjectURL(it.preview); urls.push(src); }
      return `<li class="cart__item"><img src="${src}" alt="${esc(d.name)} in ${esc(d.main.toLowerCase())}" width="240" height="180">
        <div class="cart__txt"><div class="cart__top"><h2><a href="bag-${it.config.model}">${esc(d.name)}</a></h2><b>${eur(p.total)}</b></div>
        <p>${esc([d.leather, d.main + (d.second ? ' + ' + d.second.toLowerCase() : ''), d.size, d.extra].filter(Boolean).join(' · '))}</p>
        <p>Engraving: ${esc(d.engraving || 'none')}${p.engraving ? ', ' + eur(p.engraving) : ''}</p>
        <button type="button" class="cart__del" data-del="${it.id}" aria-label="Remove ${esc(d.name)}">Remove</button></div></li>`;
    }).join('');
    $('#cart-total').textContent = eur(total);
    $('#cart-pay').dataset.total = total;
    $('#cart-pay span').textContent = `Pay ${eur(total)}`;
  }
  box.addEventListener('click', async e => { const b = e.target.closest('[data-del]'); if (b) { await del(b.dataset.del); await changed(); render(); } });
  form.addEventListener('change', () => { ls.set('abs-address', address()); render(); });

  const say = (title, text) => { out.innerHTML = `<div class="ordered" role="alert"><b>${esc(title)}</b><span>${esc(text)}</span></div>`; };
  const ERR = {
    too_many: 'Too many attempts. Please wait a minute and try again.', file_too_large: 'A logo file is larger than 5 MB. Remove that bag and add it again with a smaller file.',
    file_type: 'A logo file is not a PNG, JPG, WEBP or SVG image. Remove that bag and add it again with another file.', too_large: 'The files in your bag are too large together. Please pay for some of the bags first.',
  };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const wrong = [...form.elements].find(x => x.willValidate && !x.checkValidity());
    if (wrong) { say('Check your details', wrong.type === 'checkbox' ? 'Please accept the terms of sale.' : 'Please fill in: ' + $(`label[for="${wrong.id}"]`).textContent.toLowerCase() + '.'); wrong.focus(); return; }
    const btn = $('#cart-pay'), list = await all();
    if (!list.length) return render();
    btn.disabled = true; out.textContent = '';
    try {
      const fd = new FormData();
      fd.append('order', JSON.stringify({ items: list.map(x => x.config), customer: address(), terms: true, total: list.reduce((s, x) => s + price(x.config).total, 0) }));
      list.forEach((x, i) => { if (x.preview) fd.append('preview-' + i, x.preview, 'preview.jpg'); if (x.logo) fd.append('logo-' + i, x.logo, 'logo'); });
      const r = await fetch(API + '/checkout', { method: 'POST', body: fd }), j = await r.json().catch(() => ({}));
      if (r.ok && j.url) { ls.set('abs-pending', { order: j.order, ids: list.map(x => x.id) }); location.assign(j.url); return; }
      if (j.error === 'price_changed') say('The price has changed', `The new total is ${eur(j.total)}. Please reload the page and check your bag.`);
      else say('Payment did not start', ERR[j.error] || 'You have not been charged and your bag is saved. Please try again in a few minutes or contact us.');
    } catch (err) { say('No connection', 'You have not been charged and your bag is saved. Check your connection and try again.'); }
    btn.disabled = false;
  });
  // «Назад» со страницы Stripe возвращает страницу из памяти браузера с выключенной кнопкой
  addEventListener('pageshow', () => { $('#cart-pay').disabled = false; });

  // ---- «Спасибо»: оплачено или ещё подтверждается, говорит сервер ----
  async function thanks() {
    const q = new URLSearchParams(location.search), order = q.get('order'), t = q.get('t'), txt = $('#ty-text'), no = $('#ty-order');
    if (!order || !t) { txt.textContent = 'There is no order to show here.'; return; }
    no.textContent = 'Order ' + order;
    txt.textContent = 'We are confirming your payment.';
    for (let i = 0; i < 12 && shown('thank-you'); i++) {
      let s = null;
      try { const r = await fetch(`${API}/status?order=${encodeURIComponent(order)}&t=${encodeURIComponent(t)}`); s = r.ok ? await r.json() : null; } catch (e) { /* попробуем ещё раз */ }
      if (s && (s.status === 'paid' || s.status === 'processing')) {
        const p = ls.get('abs-pending');
        if (p && p.order === order) { for (const id of p.ids) await del(id); ls.del('abs-pending'); await changed(); }
        txt.textContent = s.status === 'paid' ? `We have received your payment of ${eur(s.total)}. We now start making your order, it takes 10–14 days.` : 'Your bank is still processing the payment. We start making your order as soon as it arrives.';
        return;
      }
      if (s && s.status === 'failed') { txt.textContent = 'The payment did not go through. Your bag is saved, you can try again.'; return; }
      await new Promise(r => setTimeout(r, 2500));
    }
    txt.textContent = 'The confirmation is taking longer than usual. Please do not pay again. Contact us with your order number and we will check it.';
  }

  const onView = v => { if (v === 'cart') render(); if (v === 'thank-you') thanks(); };
  document.addEventListener('abs:view', e => onView(e.detail));
  $('.hdr__bag').addEventListener('click', () => { const a = document.createElement('a'); a.href = 'cart'; document.body.append(a); a.click(); a.remove(); });
  count();
  ['cart', 'thank-you'].forEach(v => { if (shown(v)) onView(v); });
})();
