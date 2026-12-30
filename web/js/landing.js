/* Calculadora de la landing. Usa el mismo cálculo que la app (calc.js) y no guarda ni envía nada. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var form = $('calcu'); if (!form || !window.Calc) return;
  var fmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
  var money = function (n) { return fmt.format(n); };
  var MAX = 416666; // 5 millones al año entre 12

  function leer() {
    var t = $('c-monto').value.replace(/[\s,$]/g, '');
    return /^\d+(\.\d*)?$/.test(t) ? Number(t) : NaN;
  }
  function pintar() {
    var pm = form.elements.quien.value === 'pm', n = leer(), mal = !(n > 0) || n > MAX;
    $('c-riva-w').hidden = !pm; // una persona física que paga honorarios no retiene
    $('c-monto').setAttribute('aria-invalid', String(mal));
    $('c-msg').textContent = !(n > 0) ? 'Escribe un monto mayor a cero, por ejemplo 20,000.' : mal ? 'Con más de ' + money(MAX) + ' al mes pasarías el tope de RESICO de 5 millones al año.' : '';
    if (mal) return; // se queda la última cuenta válida
    var r = Calc.simula(n, { retIsr: pm, retIva: $('c-riva').checked });
    var siete = $('c-siete').checked, a = siete ? r.siete : r.normal, dif = Calc.r2(r.siete.libre - r.normal.libre);
    $('c-libre').textContent = money(a.libre);
    $('c-dep').textContent = money(a.depositado);
    $('c-isr').textContent = money(a.isr);
    $('c-iva').textContent = money(a.iva);
    $('c-barra').style.width = (a.depositado ? a.apartar / a.depositado * 100 : 0).toFixed(2) + '%';
    var nota = siete ? 'Son ' + money(dif) + ' más que con la forma normal. Si tienes gastos con IVA, la ventaja baja.' : 'Con la opción del 7 % te quedarían ' + money(dif) + ' más.';
    if (a.isrFavor > 0) nota += ' Además te retienen ' + money(a.isrFavor) + ' de ISR de más, que puedes pedir de vuelta.';
    $('c-nota').textContent = nota;
  }
  form.addEventListener('input', pintar);
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  $('c-monto').addEventListener('blur', function () { var n = leer(); if (n > 0) this.value = n.toLocaleString('es-MX', { maximumFractionDigits: 2 }); });
  pintar();
})();
