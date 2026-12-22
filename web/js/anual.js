/* Resumen anual: junta los 12 meses de un año con lo cobrado, el IVA, las retenciones y el ISR.
 * Lógica pura sobre Calc.declaracion; lo usa la vista "Resumen del año". UMD, testeable en Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc.js'));
  else root.Anual = factory(root.Calc);
})(typeof self !== 'undefined' ? self : this, function (Calc) {
  'use strict';
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const pad = (n) => String(n).padStart(2, '0');

  /** Años en los que hay cobros, del más reciente al más antiguo; siempre incluye el de `hoy`. */
  function anios(facturas, hoy) {
    const s = new Set([String(hoy).slice(0, 4)]);
    facturas.forEach((f) => { if (!f.cancelada && f.fecha_cobro) s.add(f.fecha_cobro.slice(0, 4)); });
    return Array.from(s).sort().reverse();
  }

  /** Una fila por mes de `anio` ('2026') y los totales del año. `meses` son los registros de cumplimiento. */
  function resumen(anio, facturas, meses, cfg) {
    const porMes = {}; (meses || []).forEach((m) => { porMes[m.mes] = m; });
    const filas = [];
    for (let i = 1; i <= 12; i++) {
      const mes = anio + '-' + pad(i), md = porMes[mes] || {};
      const d = Calc.declaracion(mes, facturas, cfg, { ivaAcreditable: md.iva_acreditable });
      filas.push({
        mes, cobros: d.cobradas.length, ingresos: d.ingresos, ivaCobrado: d.ivaCobrado, retIsr: d.retIsr, retIva: d.retIva,
        ivaAcreditable: d.ivaAcreditable, isrPagar: d.isrPagar, ivaPagar: d.ivaPagar, totalPagar: d.totalPagar,
        estado: !md.declarada ? 'pendiente' : md.fecha_pago ? 'pagada' : 'presentada', pagado: md.monto_pagado == null ? null : Number(md.monto_pagado),
      });
    }
    const suma = (k) => r2(filas.reduce((a, f) => a + f[k], 0));
    const tot = { cobros: filas.reduce((a, f) => a + f.cobros, 0) };
    ['ingresos', 'ivaCobrado', 'retIsr', 'retIva', 'ivaAcreditable', 'isrPagar', 'ivaPagar', 'totalPagar'].forEach((k) => { tot[k] = suma(k); });
    tot.pagado = r2(filas.reduce((a, f) => a + (f.pagado || 0), 0));
    // Lo facturado en el año que aún no se cobra: no cuenta para impuestos, pero el contador lo pregunta.
    tot.porCobrar = r2(facturas.filter((f) => !f.cancelada && !f.fecha_cobro && String(f.fecha || '').slice(0, 4) === anio).reduce((a, f) => a + (Number(f.total) || 0), 0));
    return { anio, filas, tot, hayCobros: tot.cobros > 0 };
  }

  const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  /** CSV con BOM-less texto; la app agrega el BOM al descargar. */
  function csv(res) {
    const cols = [['mes', 'Mes'], ['cobros', 'Cobros'], ['ingresos', 'Ingresos cobrados sin IVA'], ['ivaCobrado', 'IVA cobrado'], ['retIsr', 'ISR retenido'], ['retIva', 'IVA retenido'], ['ivaAcreditable', 'IVA acreditable'], ['isrPagar', 'ISR a pagar'], ['ivaPagar', 'IVA a pagar'], ['totalPagar', 'Total a pagar'], ['estado', 'Estado']];
    const lines = [cols.map((c) => q(c[1])).join(',')];
    res.filas.forEach((f) => lines.push(cols.map((c) => q(f[c[0]])).join(',')));
    lines.push(cols.map((c) => q(c[0] === 'mes' ? 'Total ' + res.anio : c[0] === 'estado' ? '' : res.tot[c[0]])).join(','));
    return lines.join('\r\n');
  }

  return { anios, resumen, csv };
});
