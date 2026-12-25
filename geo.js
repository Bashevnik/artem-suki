// Страна посетителя по IP → язык и валюта. Подключается в <head> первым, чтобы перевести на нужный язык до показа страницы.
// Правила: 1) английские адреса (без папки) ведут на язык страны; 2) адрес с папкой (/it/…) никого не перебрасывает;
// 3) язык и валюта, выбранные руками, важнее страны и действуют, пока страна не сменилась; 4) поисковики не перебрасываем.
(function () {
  var H = document.documentElement, D = H.dataset, LANG = H.lang, LANGS = D.langs.split(' ');
  var URL_IP = 'https://abs-checkout.abs-checkout.workers.dev/cdn-cgi/trace'; // адрес Cloudflare: в ответе есть loc=IT, своего кода на сервере нет
  var LANG_OF = { RO: 'ro', MD: 'ro', IT: 'it', SM: 'it', VA: 'it', ES: 'es', AD: 'es', MX: 'es', AR: 'es', CL: 'es', UY: 'es', DE: 'de', AT: 'de', LI: 'de', FR: 'fr', MC: 'fr',
    NL: 'nl', GR: 'el', CY: 'el', PT: 'pt', BR: 'pt', AO: 'pt', MZ: 'pt', EE: 'et', LV: 'lv', LT: 'lt', SK: 'sk', SI: 'sl', HR: 'hr', BG: 'bg', PL: 'pl', CZ: 'cs', HU: 'hu',
    SE: 'sv', AX: 'sv', DK: 'da', FO: 'da', GL: 'da', NO: 'nb', SJ: 'nb', IS: 'is' };
  // страны с несколькими языками: берём язык браузера, если он из списка, иначе первый
  var MULTI = { CH: ['de', 'fr', 'it'], LU: ['fr', 'de'], BE: ['nl', 'fr', 'de'], FI: ['fi', 'sv'] };
  var CUR_OF = { RO: 'RON', PL: 'PLN', CZ: 'CZK', HU: 'HUF', SE: 'SEK', DK: 'DKK', FO: 'DKK', NO: 'NOK', IS: 'ISK', CH: 'CHF', LI: 'CHF', GB: 'GBP', GG: 'GBP', IM: 'GBP', JE: 'GBP', GI: 'GBP', TR: 'TRY',
    US: 'USD', CA: 'CAD', AU: 'AUD', NZ: 'NZD', JP: 'JPY', KR: 'KRW', HK: 'HKD', SG: 'SGD', IL: 'ILS', MX: 'MXN', BR: 'BRL', ZA: 'ZAR', TH: 'THB', MY: 'MYR', IN: 'INR' }; // остальные платят в евро
  // запасной вариант, если адрес не ответил: страна по часовому поясу
  var TZ = { Bucharest: 'RO', Chisinau: 'MD', Rome: 'IT', Madrid: 'ES', Berlin: 'DE', Vienna: 'AT', Paris: 'FR', Zurich: 'CH', Brussels: 'BE', Luxembourg: 'LU', Warsaw: 'PL', Prague: 'CZ', Budapest: 'HU', Stockholm: 'SE', Copenhagen: 'DK', Oslo: 'NO', London: 'GB', Istanbul: 'TR',
    Amsterdam: 'NL', Athens: 'GR', Nicosia: 'CY', Lisbon: 'PT', Madeira: 'PT', Azores: 'PT', Canary: 'ES', Helsinki: 'FI', Mariehamn: 'AX', Tallinn: 'EE', Riga: 'LV', Vilnius: 'LT', Bratislava: 'SK', Ljubljana: 'SI', Zagreb: 'HR', Sofia: 'BG', Reykjavik: 'IS', Monaco: 'MC', Vaduz: 'LI', San_Marino: 'SM' };
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var set = function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  var sess = function (k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } };
  var bot = /bot|crawl|spider|slurp|lighthouse|inspectiontool|facebookexternalhit/i.test(navigator.userAgent);
  var last = get('abs-geo'), subs = [];
  if (!/^[A-Z]{2}$/.test(last || '')) last = null;

  // выбор руками хранится вместе со страной: «EUR@IT»
  var chosen = function (k, c) { var v = (get(k) || '').split('@'); return v[1] && v[1] === (c || 'XX') ? v[0] : null; };
  var langFor = function (c) {
    var l = LANG_OF[c], m = MULTI[c];
    if (m) { l = m[0]; var n = (navigator.languages || []).map(function (x) { return x.slice(0, 2); }).filter(function (x) { return m.indexOf(x) >= 0; }); if (n[0]) l = n[0]; }
    return LANGS.indexOf(l) >= 0 ? l : 'en';
  };
  var G = window.GEO = {
    country: bot ? null : last,
    // что показать в меню: языки страны, английский и язык открытой страницы; роботу — все
    langs: function () { var c = G.country; return bot ? LANGS : (MULTI[c] || [LANG_OF[c]]).concat('en', LANG).filter(function (l, i, a) { return LANGS.indexOf(l) >= 0 && a.indexOf(l) === i; }); },
    local: function () { return CUR_OF[G.country] || 'EUR'; },
    currency: function () { return chosen('abs-cur', G.country) || G.local(); },
    choose: function (what, v) { return set(what === 'lang' ? 'abs-lang' : 'abs-cur', v + '@' + (G.country || 'XX')); },
    onchange: function (f) { subs.push(f); }
  };
  function redirect(c) {
    if (LANG !== 'en' || bot) return false;
    var to = chosen('abs-lang', c) || sess('abs-lang-pay') || langFor(c);
    if (to === 'en' || LANGS.indexOf(to) < 0) return false;
    // без хранилища выбор языка не запомнить: человек не смог бы вернуться на английский
    if (!set('abs-test', '1')) return false;
    try { localStorage.removeItem('abs-test'); } catch (e) { /* ok */ }
    location.replace(new URL(to + '/' + D.page + location.search + location.hash, document.baseURI).href);
    return true;
  }
  function settle(c, sure) {
    if (sure) set('abs-geo', c);
    var same = c === G.country;
    G.country = c;
    if (redirect(c)) return;
    if (!same) subs.forEach(function (f) { f(); });
  }
  if (bot) return;
  if (last && chosen('abs-lang', last) && redirect(last)) return; // язык уже выбран руками — не ждём ответа
  var guess = TZ[(Intl.DateTimeFormat().resolvedOptions().timeZone || '').split('/').pop()] || null;
  var ctl = 'AbortController' in window ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 2500);
  fetch(URL_IP, { signal: ctl ? ctl.signal : undefined, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' })
    .then(function (r) { return r.text(); })
    .then(function (x) { var m = /^loc=([A-Z]{2})$/m.exec(x); if (!m) throw 0; settle(m[1], true); })
    .catch(function () { var c = last || guess; if (c) settle(c, false); })
    .then(function () { clearTimeout(timer); });
})();
