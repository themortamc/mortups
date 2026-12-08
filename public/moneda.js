/* mortups · precios en pesos o en dólares (dólar blue del día). Por defecto USD si el visitante no está en Argentina. */
(function () {
  'use strict';
  var box = document.getElementById('paquetes'), sw = document.getElementById('moneda');
  if (!box || !sw) return;
  var KEY = 'mu_moneda', RK = 'mu_blue', RE = /\$\s?(\d{1,3}(?:\.\d{3})+)/g;
  var nodes = [], w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), n;
  while ((n = w.nextNode())) if (RE.test(n.nodeValue)) nodes.push([n, n.nodeValue]);
  function usd(ars, rate) {
    var v = ars / rate;
    v = v >= 100 ? Math.round(v / 5) * 5 : Math.round(v);
    return 'USD ' + v.toLocaleString('es-AR');
  }
  function show(cur, rate) {
    nodes.forEach(function (p) {
      p[0].nodeValue = cur === 'USD' ? p[1].replace(RE, function (_, d) { return usd(+d.replace(/\./g, ''), rate); }) : p[1];
    });
    [].forEach.call(sw.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.value === cur)); });
    sw.querySelector('.cot').textContent = cur === 'USD' ? 'Dólar blue de hoy: $' + rate.toLocaleString('es-AR') + ' (pesos argentinos)' : 'Precios en pesos argentinos';
  }
  function start(rate) {
    var tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    var cur = saved || (tz && !/^America\/(Argentina\/|Buenos_Aires|Catamarca|Cordoba|Jujuy|Mendoza|Rosario)/.test(tz) ? 'USD' : 'ARS');
    sw.hidden = false;
    sw.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      try { localStorage.setItem(KEY, b.value); } catch (e2) {}
      show(b.value, rate);
    });
    show(cur, rate);
  }
  try {
    var c = JSON.parse(localStorage.getItem(RK) || 'null');
    if (c && Date.now() - c.t < 6 * 36e5) return start(c.v);
  } catch (e) {}
  fetch('https://dolarapi.com/v1/dolares/blue').then(function (r) { return r.json(); }).then(function (d) {
    var v = +d.venta;
    if (!(v > 0)) return; // shortcut: sin cotización queda en pesos y no se muestra el selector
    try { localStorage.setItem(RK, JSON.stringify({ v: v, t: Date.now() })); } catch (e) {}
    start(v);
  }).catch(function () {});
})();
