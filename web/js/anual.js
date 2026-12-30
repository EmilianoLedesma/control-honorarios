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
        ivaAcreditable: d.ivaAcreditable, isrPagar: d.isrPagar, isrFavor: d.isrFavor, ivaPagar: d.ivaPagar, totalPagar: d.totalPagar,
        estado: !md.declarada ? 'pendiente' : md.fecha_pago ? 'pagada' : 'presentada', pagado: md.monto_pagado == null ? null : Number(md.monto_pagado),
      });
    }
    const suma = (k) => r2(filas.reduce((a, f) => a + f[k], 0));
    const tot = { cobros: filas.reduce((a, f) => a + f.cobros, 0) };
    ['ingresos', 'ivaCobrado', 'retIsr', 'retIva', 'ivaAcreditable', 'isrPagar', 'isrFavor', 'ivaPagar', 'totalPagar'].forEach((k) => { tot[k] = suma(k); });
    tot.pagado = r2(filas.reduce((a, f) => a + (f.pagado || 0), 0));
    // Lo facturado en el año que aún no se cobra: no cuenta para impuestos, pero el contador lo pregunta.
    tot.porCobrar = r2(facturas.filter((f) => !f.cancelada && !f.fecha_cobro && String(f.fecha || '').slice(0, 4) === anio).reduce((a, f) => a + (Number(f.total) || 0), 0));
    return { anio, filas, tot, hayCobros: tot.cobros > 0 };
  }

  /**
   * Compara el IVA normal con la opción del 7 % para RESICO (LIF 2027, art. 25, fr. XVIII; solo ejercicio 2027):
   * 7 % sobre lo cobrado gravado, sin acreditar gastos, menos el IVA retenido. Si la retención es mayor, no hay pago
   * (la ley no dice qué pasa con el excedente, así que se informa aparte). Solo compara; no cambia la declaración.
   * Con cobros en 2027 usa esos; sin cobros, un mes de ejemplo con la última factura viva.
   */
  function comparaIva7(facturas, meses, cfg) {
    const mes7 = (cobradas, retIva) => {
      const base = r2(cobradas.reduce((a, f) => a + (Number(f.iva) > 0 ? Number(f.subtotal) || 0 : 0), 0));
      const neto = r2(base * 0.07 - retIva);
      return { base, pagar: Math.max(0, neto), excedente: Math.max(0, r2(-neto)) };
    };
    const res = resumen('2027', facturas, meses, Object.assign({}, cfg, { iva7: '' })); // lo normal, aunque ya se haya elegido el 7 %
    if (res.hayCobros) {
      const o = { ejemplo: false, meses: 0, normal: 0, opcion: 0, excedente: 0 };
      res.filas.filter((f) => f.cobros).forEach((f) => {
        const c = mes7(facturas.filter((x) => !x.cancelada && String(x.fecha_cobro || '').slice(0, 7) === f.mes), f.retIva);
        o.meses++; o.normal += f.ivaPagar; o.opcion += c.pagar; o.excedente += c.excedente;
      });
      ['normal', 'opcion', 'excedente'].forEach((k) => { o[k] = r2(o[k]); });
      return Object.assign(o, { diferencia: r2(o.normal - o.opcion) });
    }
    const u = facturas.filter((f) => !f.cancelada && Number(f.iva) > 0).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
    if (!u) return null;
    const c = mes7([u], Number(u.ret_iva) || 0), normal = Math.max(0, r2(u.iva - u.ret_iva));
    return { ejemplo: true, meses: 1, normal, opcion: c.pagar, excedente: c.excedente, diferencia: r2(normal - c.pagar) };
  }

  const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  /** CSV con BOM-less texto; la app agrega el BOM al descargar. */
  function csv(res) {
    const cols = [['mes', 'Mes'], ['cobros', 'Cobros'], ['ingresos', 'Ingresos cobrados sin IVA'], ['ivaCobrado', 'IVA cobrado'], ['retIsr', 'ISR retenido'], ['retIva', 'IVA retenido'], ['ivaAcreditable', 'IVA acreditable'], ['isrPagar', 'ISR a pagar'], ['isrFavor', 'ISR a favor'], ['ivaPagar', 'IVA a pagar'], ['totalPagar', 'Total a pagar'], ['estado', 'Estado']];
    const lines = [cols.map((c) => q(c[1])).join(',')];
    res.filas.forEach((f) => lines.push(cols.map((c) => q(f[c[0]])).join(',')));
    lines.push(cols.map((c) => q(c[0] === 'mes' ? 'Total ' + res.anio : c[0] === 'estado' ? '' : res.tot[c[0]])).join(','));
    return lines.join('\r\n');
  }

  return { anios, resumen, comparaIva7, csv };
});
