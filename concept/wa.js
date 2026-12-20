/* WhatsApp: на странице сумки в заготовку подставляется её название (ссылка пересобирается в момент нажатия) */
(function () {
  var BASE = 'https://wa.me/380961476875?text=';
  function text() {
    var h = document.querySelector('.pdp__title h1') || document.querySelector('#pdp h1');
    var on = document.documentElement.classList.contains('has-pdpbar') || (h && h.offsetParent);
    var name = on && h ? h.textContent.trim().replace(/\s+/g, ' ') : '';
    return name ? 'Hello! I would like to ask about the ' + name + ' bag.' : 'Hello! I would like to ask about your leather bags.';
  }
  function fresh(e) {
    var a = e.target.closest && e.target.closest('a[data-wa]');
    if (a) a.href = BASE + encodeURIComponent(text());
  }
  ['pointerdown', 'focusin', 'mouseover', 'touchstart', 'click'].forEach(function (t) { document.addEventListener(t, fresh, true); });
})();
