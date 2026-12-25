// Корзина: хранилище и счётчик в шапке. Есть на каждой странице; саму страницу корзины и оплату ведёт checkout.js.
(() => {
  const P = window.PRICING, $ = s => document.querySelector(s);
  // картинки и логотипы в localStorage не помещаются, поэтому IndexedDB
  let mem = null; // запасной вариант, если браузер не даёт IndexedDB
  const db = new Promise((res, rej) => {
    const r = indexedDB.open('abs-cart', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }).catch(() => { mem = new Map(); return null; });
  const tx = async (mode, fn) => {
    const d = await db;
    return new Promise((res, rej) => { const x = d.transaction('items', mode), q = fn(x.objectStore('items')); x.oncomplete = () => res(q.result); x.onerror = x.onabort = () => rej(x.error); });
  };
  const all = async () => { await db; const l = mem ? [...mem.values()] : await tx('readonly', s => s.getAll()); return l.sort((a, b) => a.added - b.added); };
  const put = async it => { await db; return mem ? void mem.set(it.id, it) : tx('readwrite', s => s.put(it)); };
  const del = async id => { await db; return mem ? void mem.delete(id) : tx('readwrite', s => s.delete(id)); };

  const subs = [], bus = 'BroadcastChannel' in window ? new BroadcastChannel('abs-cart') : null;
  const count = async () => { $('#bag-count').textContent = (await all()).length; };
  const changed = async () => { await count(); if (bus) bus.postMessage(1); };
  if (bus) bus.onmessage = () => { count(); subs.forEach(f => f()); }; // корзину поменяли в другой вкладке

  window.CART = {
    MAX_FILE: 5 * 1048576, all, onchange: f => subs.push(f),
    async remove(...ids) { for (const id of ids) await del(id); await changed(); },
    async add(config, preview, logo) {
      if ((await all()).length >= P.MAX_ITEMS) throw new Error(window.ABS.t('The bag holds up to {n} items. Please pay for these first.', { n: P.MAX_ITEMS }));
      await put({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), added: Date.now(), config: P.clean(config), preview: preview || null, logo: logo || null });
      await changed();
    },
  };
  count();
  addEventListener('pageshow', e => { if (e.persisted) count(); });
})();
