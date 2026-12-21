/* Respaldo: lógica pura para revisar un archivo de respaldo (JSON) antes de restaurarlo.
 * No toca la base de datos ni el DOM; la app aplica el plan con Store.*. UMD, testeable en Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Respaldo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const norm = (s) => String(s == null ? '' : s).trim().toUpperCase();
  const cent = (n) => Math.round((Number(n) || 0) * 100);

  /** Llave para reconocer una factura que ya existe: el folio fiscal si lo tiene; si no, folio + fecha + cliente + total. */
  function llaveFactura(f) {
    const u = norm(f.uuid_cfdi);
    if (u) return 'U:' + u;
    return ['F', norm(f.folio), f.fecha || '', norm(f.cliente_rfc || f.cliente_nombre), cent(f.total)].join('|');
  }
  /** Un cliente se reconoce por RFC; sin RFC, por nombre. */
  function llaveCliente(c) { return norm(c.rfc) ? 'R:' + norm(c.rfc) : 'N:' + norm(c.nombre); }

  /** Valida el archivo y devuelve { ok, error?, datos? } con listas seguras. */
  function leer(texto) {
    let j;
    try { j = JSON.parse(texto); } catch (e) { return { ok: false, error: 'El archivo no es un JSON válido.' }; }
    const d = j && j.datos;
    if (!j || typeof j !== 'object' || !d || typeof d !== 'object') return { ok: false, error: 'Este archivo no parece un respaldo de Diecisiete.' };
    if (j.version !== 1) return { ok: false, error: 'Este respaldo es de otra versión (' + j.version + ') y no se puede restaurar aquí.' };
    const arr = (x) => (Array.isArray(x) ? x.filter((r) => r && typeof r === 'object') : []);
    return {
      ok: true,
      exportado: j.exportado || null,
      datos: { settings: d.settings && typeof d.settings === 'object' ? d.settings : {}, clientes: arr(d.clientes), facturas: arr(d.facturas), meses: arr(d.meses) },
    };
  }

  /** Compara el respaldo con lo que ya hay y arma el plan: qué se agrega y qué se omite por repetido. */
  function planear(datos, actuales) {
    const cli = new Set((actuales.clientes || []).map(llaveCliente));
    const fac = new Set((actuales.facturas || []).map(llaveFactura));
    const mes = new Set((actuales.meses || []).map((m) => m.mes));
    const plan = { clientes: [], facturas: [], meses: [], omitidos: { clientes: 0, facturas: 0, meses: 0 }, ajustes: false };
    for (const c of datos.clientes) {
      const k = llaveCliente(c);
      if (!String(c.nombre || '').trim() || cli.has(k)) { plan.omitidos.clientes++; continue; }
      cli.add(k); plan.clientes.push(c);
    }
    for (const f of datos.facturas) {
      const k = llaveFactura(f);
      if (!f.fecha || fac.has(k)) { plan.omitidos.facturas++; continue; }
      fac.add(k); plan.facturas.push(f);
    }
    for (const m of datos.meses) {
      if (!/^\d{4}-\d{2}$/.test(String(m.mes || '')) || mes.has(m.mes)) { plan.omitidos.meses++; continue; }
      mes.add(m.mes); plan.meses.push(m);
    }
    const hay = Object.keys(actuales.settings || {}).length > 0;
    plan.ajustes = !hay && Object.keys(datos.settings).length > 0;
    return plan;
  }

  const QUITAR = ['id', 'user_id', 'created_at', 'updated_at'];
  /** Copia una fila sin los campos que genera la base de datos. */
  function limpiar(row) {
    const r = Object.assign({}, row);
    QUITAR.forEach((k) => delete r[k]);
    return r;
  }

  /** Resumen en una línea para la vista previa. */
  function resumen(plan) {
    const p = (n, s, pl) => n + ' ' + (n === 1 ? s : pl);
    return [p(plan.facturas.length, 'factura', 'facturas'), p(plan.clientes.length, 'cliente', 'clientes'), p(plan.meses.length, 'mes', 'meses')].join(', ');
  }

  return { leer, planear, limpiar, llaveFactura, llaveCliente, resumen };
});
