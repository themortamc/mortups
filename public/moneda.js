/* mortups · agrega "ARS" chico al final de cada precio de los paquetes (los precios en dólares están en /latam/). */
(function () {
  'use strict';
  var box = document.getElementById('paquetes');
  if (!box) return;
  var RE = /\$\s?(\d{1,3}(?:\.\d{3})+)/g, nodes = [], w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), n;
  while ((n = w.nextNode())) { RE.lastIndex = 0; if (RE.test(n.nodeValue)) nodes.push(n); }
  function esc(t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  nodes.forEach(function (t) {
    var s = document.createElement('span');
    s.innerHTML = esc(t.nodeValue).replace(RE, function (_, d) { return '$' + d + '<small class="mon"> ARS</small>'; });
    t.parentNode.replaceChild(s, t);
  });
})();
