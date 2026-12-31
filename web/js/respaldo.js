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
      datos: { settings: d.settings && typeof d.settings === 'object' ? d.settings : {}, clientes: arr(d.clientes), facturas: arr(d.facturas), meses: arr(d.meses), fin: d.fin && typeof d.fin === 'object' ? { cuentas: arr(d.fin.cuentas), metas: arr(d.fin.metas), fijos: arr(d.fin.fijos), movimientos: arr(d.fin.movimientos), presupuestos: arr(d.fin.presupuestos) } : null },
    };
  }

  /** Compara el respaldo con lo que ya hay y arma el plan: qué se agrega y qué se omite por repetido. */
  function planear(datos, actuales) {
    const cli = new Set((actuales.clientes || []).map(llaveCliente));
    // Se cuentan, no solo se buscan: dos facturas sin folio del mismo día, cliente y monto son dos facturas.
    const fac = new Map();
    (actuales.facturas || []).forEach((f) => { const k = llaveFactura(f); fac.set(k, (fac.get(k) || 0) + 1); });
    const mes = new Set((actuales.meses || []).map((m) => m.mes));
    const plan = { clientes: [], facturas: [], meses: [], omitidos: { clientes: 0, facturas: 0, meses: 0, fin: 0 }, ajustes: false };
    for (const c of datos.clientes) {
      const k = llaveCliente(c);
      if (!String(c.nombre || '').trim() || cli.has(k)) { plan.omitidos.clientes++; continue; }
      cli.add(k); plan.clientes.push(c);
    }
    for (const f of datos.facturas) {
      const k = llaveFactura(f);
      if (!fecha(f.fecha)) { plan.omitidos.facturas++; continue; }
      if (fac.get(k) > 0) { fac.set(k, fac.get(k) - 1); plan.omitidos.facturas++; continue; }
      if (k[0] === 'U') fac.set(k, Infinity); // el folio fiscal es único: nunca dos veces
      plan.facturas.push(f);
    }
    for (const m of datos.meses) {
      if (!/^\d{4}-\d{2}$/.test(String(m.mes || '')) || mes.has(m.mes)) { plan.omitidos.meses++; continue; }
      mes.add(m.mes); plan.meses.push(m);
    }
    plan.fin = planearFin(datos.fin, actuales.fin, plan.omitidos);
    const hay = Object.keys(actuales.settings || {}).length > 0;
    plan.ajustes = !hay && Object.keys(datos.settings).length > 0;
    return plan;
  }

  /** Finanzas personales: cuentas, metas y fijos se reconocen por nombre; los movimientos se cuentan, como las facturas sin folio. */
  const LLAVE = { cuentas: (x) => norm(x.nombre) + '|' + x.tipo, metas: (x) => norm(x.nombre), fijos: (x) => norm(x.nombre) + '|' + x.dia + '|' + x.inicio, presupuestos: (x) => norm(x.categoria), movimientos: (x) => [x.fecha, x.tipo, cent(x.monto), norm(x.nota), norm(x.categoria), x.periodo || ''].join('|') };
  function planearFin(f, act, om) {
    if (!f) return null;
    const a = act || {}, p = { mapa: {} };
    ['cuentas', 'metas', 'fijos', 'presupuestos'].forEach((t) => {
      const ya = new Map((a[t] || []).map((x) => [LLAVE[t](x), x.id])); p[t] = []; p.mapa[t] = {};
      f[t].forEach((x) => { const k = LLAVE[t](x); if (!valida(t, x)) { om.fin++; return; } if (ya.has(k)) { om.fin++; if (x.id != null && ya.get(k) != null) p.mapa[t][x.id] = ya.get(k); return; } ya.set(k, null); p[t].push(x); });
    });
    const n = new Map(); (a.movimientos || []).forEach((x) => { const k = LLAVE.movimientos(x); n.set(k, (n.get(k) || 0) + 1); });
    p.movimientos = f.movimientos.filter((x) => { const k = LLAVE.movimientos(x), hay = n.get(k) > 0; if (hay) n.set(k, n.get(k) - 1); if (hay || !valida('movimientos', x)) { om.fin++; return false; } return true; });
    return p;
  }
  function valida(t, x) {
    const pos = (v) => Number(v) > 0 && isFinite(v), mes = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(v || ''));
    if (t === 'presupuestos') return !!norm(x.categoria) && pos(x.monto);
    if (t === 'movimientos') return !!fecha(x.fecha) && ['gasto', 'ingreso', 'traspaso', 'ahorro'].includes(x.tipo) && (pos(x.monto) || (x.tipo === 'ahorro' && Number(x.monto) < 0));
    return !!norm(x.nombre) && (t !== 'metas' || pos(x.objetivo)) && (t !== 'fijos' || (pos(x.monto) && mes(x.inicio))) && (t !== 'cuentas' || ['efectivo', 'debito', 'ahorro', 'credito'].includes(x.tipo));
  }
  const cuantosFin = (p) => (p ? p.cuentas.length + p.metas.length + p.fijos.length + p.presupuestos.length + p.movimientos.length : 0);

  // Columnas que se aceptan y su tipo. Todo lo demás del archivo se ignora: puede venir editado o de otra versión.
  const txt = (v) => (v == null || typeof v === 'object' ? '' : String(v));
  const numero = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
  const si = (v) => v === true;
  const fecha = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(txt(v)) && !isNaN(Date.parse(v)) ? v : null);
  const oNulo = (v) => txt(v) || null;
  const corta = (n) => (v) => txt(v).trim().slice(0, n), entre = (a, b, d) => (v) => { const n = Math.round(Number(v)); return n >= a && n <= b ? n : d; }, mesO = (v) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(txt(v)) ? v : null);
  const FORMA = {
    cuentas: { nombre: corta(60), tipo: txt, saldo_inicial: numero, desde: (v) => fecha(v) || '2000-01-01', dia_pago: entre(1, 31, null), recibe_cobros: si },
    metas: { nombre: corta(80), objetivo: numero, fecha },
    fijos: { nombre: corta(80), monto: numero, categoria: corta(40), dia: entre(1, 31, 1), cada: entre(1, 12, 1), inicio: txt, fin: mesO },
    presupuestos: { categoria: corta(40), monto: numero },
    movimientos: { tipo: txt, fecha, monto: numero, categoria: corta(40), nota: corta(200), periodo: mesO, iva: (v) => Math.max(0, numero(v)) },
    cliente: { nombre: txt, rfc: txt, cp: txt, regimen: txt, uso_cfdi: txt, ret_isr: si, ret_iva: si, notas: txt },
    factura: { cliente_nombre: txt, cliente_rfc: txt, folio: txt, fecha, concepto: txt, monto: numero, iva_incluido: si, ret_isr_on: si, ret_iva_on: si, subtotal: numero, iva: numero, ret_isr: numero, ret_iva: numero, total: numero, fecha_cobro: fecha, cancelada: si, uuid_cfdi: oNulo, origen: (v) => (v === 'xml' ? 'xml' : 'manual'), notas: txt, sat: (v) => tomar('sat', v) },
    sat: { formaPago: txt, metodoPago: txt, claveProd: txt, claveUnidad: txt },
    mes: { mes: txt, iva_acreditable: numero, declarada: si, fecha_presentacion: fecha, fecha_pago: fecha, monto_pagado: (v) => (v == null || v === '' ? null : numero(v)), num_operacion: oNulo },
    ajustes: { finanzas: (v) => fecha(v) || '', iva7: (v) => (/^\d{4}$/.test(txt(v)) ? txt(v) : ''), nombre: txt, rfc: txt, cp: txt, limite: numero, iva: numero, retIsr: numero, retIva: numero, tabla: (v) => (Array.isArray(v) ? v.filter(Array.isArray).map((r) => [numero(r[0]), numero(r[1])]) : []) },
  };
  /** Copia de una fila solo con las columnas conocidas y con su tipo correcto (sin id, user_id ni fechas del servidor). */
  function tomar(tipo, row) {
    const f = FORMA[tipo], o = {};
    if (row && typeof row === 'object') Object.keys(f).forEach((k) => { if (Object.prototype.hasOwnProperty.call(row, k)) o[k] = f[k](row[k]); });
    return o;
  }

  /** Resumen en una línea para la vista previa. */
  function resumen(plan) {
    const p = (n, s, pl) => n + ' ' + (n === 1 ? s : pl);
    return [p(plan.facturas.length, 'factura', 'facturas'), p(plan.clientes.length, 'cliente', 'clientes'), p(plan.meses.length, 'mes', 'meses')].concat(cuantosFin(plan.fin) ? [p(cuantosFin(plan.fin), 'registro de Dinero', 'registros de Dinero')] : []).join(', ');
  }

  return { leer, planear, tomar, llaveFactura, llaveCliente, resumen, cuantosFin };
});
