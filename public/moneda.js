/* mortups · selector ARS/USD de los paquetes: cada elemento con data-usd cambia su texto; "ARS"/"USD" chico después de cada precio. */
(function () {
  'use strict';
  var box = document.getElementById('paquetes');
  if (!box) return;
  var RE = /\$\s?(\d[\d.]*)/g, els = box.querySelectorAll('[data-usd]'), btns = box.querySelectorAll('[data-mon]');
  function esc(t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function marcar(html, mon) { return html.replace(RE, function (_, d) { return '$' + d + '<small class="mon"> ' + mon + '</small>'; }); }
  els.forEach(function (e) { e.dataset.ars = e.innerHTML; });
  function poner(mon) {
    els.forEach(function (e) { e.innerHTML = mon === 'usd' ? marcar(esc(e.dataset.usd), 'USD') : marcar(e.dataset.ars, 'ARS'); });
    btns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.mon === mon)); });
    try { localStorage.setItem('moneda', mon); } catch (_) {}
  }
  btns.forEach(function (b) { b.addEventListener('click', function () { poner(b.dataset.mon); }); });
  var q = new URLSearchParams(location.search).get('moneda'), guardada = null;
  try { guardada = localStorage.getItem('moneda'); } catch (_) {}
  poner(q === 'usd' || q === 'ars' ? q : guardada === 'usd' ? 'usd' : 'ars');
})();
