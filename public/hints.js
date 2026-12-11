/* BARLOS 2.24.0: sarlavha ostidagi qo'shimcha yozuvlar o'rniga sarlavha yonida kichik «?» belgisi.
   Bosilganda shu yozuv kichik oynada ko'rinadi. Barcha sahifalarda avtomatik ishlaydi. */
(function () {
  var B = window.B; if (!B) return;
  var pop = null, openFor = null;
  function plain(sub) { return !sub.querySelector('input,button,select,textarea,a,label,table') && sub.textContent.trim().length > 0; }
  function findSub(h) {
    var n = h.nextElementSibling; if (n && n.classList.contains('sub') && plain(n)) return n;
    var p = h.parentElement; if (p && !p.classList.contains('main') && p.firstElementChild === h) { n = p.nextElementSibling; if (n && n.classList.contains('sub') && plain(n) && (p.classList.contains('row') || p.classList.contains('sb'))) return n; }
    return null;
  }
  function close() { if (pop && pop.parentNode) pop.parentNode.removeChild(pop); pop = null; openFor = null; }
  function show(btn) {
    close(); openFor = btn; pop = document.createElement('div'); pop.className = 'qm-pop'; pop.setAttribute('role', 'tooltip'); pop.innerHTML = btn.getAttribute('data-tip'); document.body.appendChild(pop);
    var r = btn.getBoundingClientRect(), w = Math.min(340, window.innerWidth - 24); pop.style.width = w + 'px';
    var left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12)); pop.style.left = left + 'px'; pop.style.top = (r.bottom + 8 + window.scrollY) + 'px';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.qm') : null;
    if (b) { e.preventDefault(); e.stopPropagation(); if (openFor === b) close(); else show(b); return; }
    if (pop && !(e.target.closest && e.target.closest('.qm-pop'))) close();
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.addEventListener('hashchange', close);
  B.hooks.push(function () {
    close();
    var root = document.querySelector('.main'); if (!root) return;
    root.querySelectorAll('h1,h2,h3').forEach(function (h) {
      if (h.querySelector('.qm') || h.closest('#repEd')) return;
      var s = findSub(h); if (!s) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'qm'; b.textContent = '?'; b.setAttribute('aria-label', 'Izoh'); b.setAttribute('title', 'Izoh'); b.setAttribute('data-tip', s.innerHTML);
      h.appendChild(b); s.parentNode.removeChild(s);
    });
  });
})();
