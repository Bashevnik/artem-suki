// Цена заказа в евро. Один и тот же файл считает сумму и в корзине на сайте, и на сервере оплаты (worker/).
// Меняешь цены в data.js или правила здесь — заново выложи и сайт, и Worker: node tools/deploy.js и npm run deploy в worker/.
window.PRICING = (S => {
  // Страны доставки. Европа: в цену заложено SHIP.eu, остальные: SHIP.world. Список подтверждает Артём.
  const EUROPE = 'AL AD AT BA BE BG CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM UA VA XK'.split(' ');
  const WORLD = 'AE AM AR AU AZ BH BR CA CL GE HK IL IN JP KR KW KZ MX MY NZ OM QA SA SG TH TR TW US UY ZA'.split(' ');
  const MAX_ITEMS = 10;
  const round5 = v => v >= 100 ? Math.round(v / 5) * 5 : Math.round(v); // как на странице товара
  const has = (list, k) => list.some(x => x[0] === k);
  const str = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '';
  const model = id => S.MODELS.concat(S.HIDDEN || []).find(x => x.id === id);
  const bad = m => { throw new Error(m); };
  const frac = v => typeof v === 'number' && v >= 0 && v <= 1 ? Math.round(v * 1000) / 1000 : bad('engraving spot');

  // Проверяет выбор покупателя и оставляет только известные поля
  function clean(c) {
    if (!c || typeof c !== 'object') bad('bag');
    const m = model(c.model) || bad('model');
    if (!Number.isInteger(c.size) || !m.sizes[c.size] || m.sizes[c.size].add === null) bad('size');
    if (!has(S.LEATHERS, c.leather)) bad('leather');
    const pal = k => S.PALETTE.some(p => p.k === k);
    if (!pal(c.main)) bad('main colour');
    if (c.second && !pal(c.second)) bad('secondary colour');
    const out = { model: m.id, size: c.size, extra: !!(c.extra && m.extra), leather: c.leather, main: c.main, second: c.second || null, engraving: null };
    const e = c.engraving;
    if (e) {
      const p = e.place || {};
      const place = p.spot ? { spot: Number.isInteger(p.spot) && p.spot >= 1 && p.spot <= 6 ? p.spot : bad('engraving spot') } : { spot: null };
      if (p.onBag) place.onBag = { x: frac(p.onBag.x), y: frac(p.onBag.y) };
      if (!place.spot && !place.onBag) bad('engraving spot');
      if (e.type === 'text') {
        const text = str(e.text, 20) || bad('engraving text');
        if (!Object.hasOwn(S.ENGRAVE, e.size) || e.size === 'logo') bad('engraving size');
        if (!S.FONTS.some(f => f.n === e.font)) bad('engraving font');
        out.engraving = { type: 'text', text, size: e.size, font: e.font, place };
      } else if (e.type === 'logo') out.engraving = { type: 'logo', logoText: str(e.logoText, 40) || null, place };
      else bad('engraving');
    }
    return out;
  }

  // Цена одной сумки: строки и сумма, целые евро
  function bag(c, ship) {
    const m = model(c.model), sz = m.sizes[c.size], e = c.engraving;
    if (m.test) return { base: 1, size: 0, extra: 0, engraving: 0, total: 1 }; // тестовый товар: ровно 1 €, без доставки
    const base = round5(m.price / S.RATE) + ship;
    const size = sz.add ? round5(m.price * sz.add / S.RATE) : 0;
    const extra = c.extra ? m.extra.eur : 0;
    const engraving = e ? S.ENGRAVE[e.type === 'logo' ? 'logo' : e.size] : 0;
    return { base, size, extra, engraving, total: base + size + extra + engraving };
  }
  const shipFor = country => EUROPE.includes(country) ? S.SHIP.eu : WORLD.includes(country) ? S.SHIP.world : bad('country');

  // Понятные названия выбора: для корзины, страницы оплаты и письма продавцу
  function describe(c) {
    const m = model(c.model), col = k => S.PALETTE.find(p => p.k === k).n, e = c.engraving, sz = m.sizes[c.size];
    const at = e && (e.place.spot ? 'spot ' + e.place.spot : 'a spot marked on the bag');
    return {
      name: `${m.name} ${m.type.toLowerCase()}`, size: sz.label, dims: sz.dims, leather: S.LEATHERS.find(l => l[0] === c.leather)[1],
      main: col(c.main), second: c.second ? col(c.second) : null, extra: c.extra ? m.extra.label : null,
      engraving: !e ? null : e.type === 'text' ? `“${e.text}”, font ${e.font}, size ${e.size.toUpperCase()}, ${at}` : `logo or drawing${e.logoText ? ` with “${e.logoText}”` : ''}, ${at}`,
    };
  }
  return { model, EUROPE, WORLD, MAX_ITEMS, clean, bag, shipFor, describe, str };
})(window.SITE);
