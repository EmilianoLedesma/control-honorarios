/* GENERADO por scripts/sync-shared.js a partir de web/js/finanzas.js. No editar aquí: cambia el original y corre "npm run sync". */
/* Finanzas personales: cálculo puro (sin DOM ni base de datos), compartido con la app móvil. UMD, testeable en Node.
 * D = { cuentas, movimientos, fijos, metas, presupuestos }. Los cobros de facturas y los pagos al SAT no se capturan
 * otra vez: se toman de facturas y meses como movimientos "automáticos". */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc.js'));
  else root.Finanzas = factory(root.Calc);
})(typeof self !== 'undefined' ? self : this, function (Calc) {
  'use strict';
  const { r2, mesDe, nextMes, prevMes, diasEntre } = Calc;
  const num = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
  const suma = (arr, f) => r2(arr.reduce((a, x) => a + num(f(x)), 0));
  const TABLAS = ['cuentas', 'fijos', 'metas', 'movimientos', 'presupuestos'];
  const TIPOS = { efectivo: 'Efectivo', debito: 'Débito', ahorro: 'Ahorro', credito: 'Tarjeta de crédito' };
  const CATEGORIAS = ['Despensa', 'Comida fuera', 'Transporte', 'Casa', 'Servicios', 'Suscripciones', 'Salud', 'Ropa', 'Diversión', 'Educación', 'Familia', 'Mascotas', 'Trabajo', 'Regalos', 'Deudas', 'Otros'];
  const CAT_INGRESO = ['Sueldo', 'Ventas', 'Reembolso', 'Regalo', 'Rendimientos', 'Otros ingresos'];
  const vacio = () => ({ cuentas: [], movimientos: [], fijos: [], metas: [], presupuestos: [] });

  /** Números de la base como número (pueden llegar como texto). */
  function norm(tabla, x) {
    const o = Object.assign({}, x);
    ({ cuentas: ['saldo_inicial'], fijos: ['monto', 'dia', 'cada'], metas: ['objetivo'], movimientos: ['monto', 'iva'], presupuestos: ['monto'] }[tabla] || []).forEach((k) => { o[k] = num(o[k]); });
    return o;
  }

  // ---------------------------------------------------------------- pagos fijos
  const idx = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
  const diaEn = (mes, dia) => { const ult = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate(); return mes + '-' + String(Math.min(dia, ult)).padStart(2, '0'); };
  function tocaEnMes(f, mes) {
    const d = idx(mes) - idx(f.inicio);
    return d >= 0 && !(f.fin && mes > f.fin) && d % (f.cada || 1) === 0;
  }
  const pagado = (D, f, mes) => D.movimientos.some((m) => m.fijo_id === f.id && m.periodo === mes);
  /** Pagos fijos sin pagar: los de este mes y, si quedó alguno, los del mes pasado. */
  function fijosPendientes(D, hoy) {
    const mes = mesDe(hoy), out = [];
    [prevMes(mes), mes].forEach((m) => D.fijos.forEach((f) => {
      if (tocaEnMes(f, m) && !pagado(D, f, m)) { const fecha = diaEn(m, f.dia); out.push({ fijo: f, mes: m, fecha, monto: f.monto, dias: diasEntre(hoy, fecha) }); }
    }));
    return out.sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  }
  /** Último mes de un pago a plazos: 6 pagos mensuales desde enero terminan en junio. */
  function finDe(inicio, pagos, cada) { let m = inicio; for (let i = 1; i < (pagos - 1) * (cada || 1) + 1; i++) m = nextMes(m); return m; }
  function pagosDe(f) { return f.fin ? Math.floor((idx(f.fin) - idx(f.inicio)) / (f.cada || 1)) + 1 : null; }
  /** Lo que cuestan los pagos fijos vigentes en un mes promedio. */
  function fijoMensual(D, mes) { return suma(D.fijos.filter((f) => !(f.fin && mes > f.fin)), (f) => f.monto / (f.cada || 1)); }

  /** Lo que viene: fijos y tarjetas con deuda, atrasados primero, hasta `dias` días adelante. */
  function proximos(D, facturas, meses, hoy, dias) {
    const hasta = dias == null ? 15 : dias, mes = mesDe(hoy), sig = nextMes(mes);
    const out = fijosPendientes(D, hoy).map((p) => Object.assign({ tipo: 'fijo', nombre: p.fijo.nombre, id: p.fijo.id }, p));
    D.fijos.forEach((f) => { if (tocaEnMes(f, sig) && !pagado(D, f, sig)) { const fecha = diaEn(sig, f.dia); out.push({ tipo: 'fijo', nombre: f.nombre, id: f.id, fijo: f, mes: sig, fecha, monto: f.monto, dias: diasEntre(hoy, fecha) }); } });
    const s = saldos(D, facturas, meses);
    D.cuentas.forEach((c) => {
      if (c.tipo !== 'credito' || !c.dia_pago || !(s[c.id] < 0)) return;
      let fecha = diaEn(mes, c.dia_pago); if (fecha < hoy) fecha = diaEn(sig, c.dia_pago);
      out.push({ tipo: 'tarjeta', nombre: c.nombre, id: c.id, fecha, mes: mesDe(fecha), monto: r2(-s[c.id]), dias: diasEntre(hoy, fecha) });
    });
    return out.filter((p) => p.dias <= hasta).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  }

  // ---------------------------------------------------------------- movimientos y saldos
  /** Todo junto, del más nuevo al más viejo: lo capturado más cobros de facturas y pagos al SAT. */
  function todos(D, facturas, meses) {
    const c = D.cuentas.find((x) => x.recibe_cobros), cid = c ? c.id : null;
    const auto = facturas.filter((f) => !f.cancelada && f.fecha_cobro).map((f) => ({ id: 'cobro-' + f.id, auto: 'cobro', ref: f.id, tipo: 'ingreso', fecha: f.fecha_cobro, monto: num(f.total), categoria: 'Honorarios', nota: f.cliente_nombre, cuenta_id: cid, iva: 0 }))
      .concat(meses.filter((m) => m.fecha_pago && num(m.monto_pagado) > 0).map((m) => ({ id: 'sat-' + m.mes, auto: 'sat', ref: m.mes, tipo: 'gasto', fecha: m.fecha_pago, monto: num(m.monto_pagado), categoria: 'SAT', nota: 'Declaración de ' + Calc.mesLabel(m.mes), cuenta_id: cid, iva: 0 })));
    return D.movimientos.concat(auto).sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : String(b.created_at || '').localeCompare(String(a.created_at || ''))));
  }
  /** Saldo de cada cuenta. El saldo inicial ya incluye lo anterior a "desde", así que eso no se vuelve a contar.
   *  Lo automático del mismo día tampoco: casi siempre ya está en el saldo que la persona leyó en su banco. */
  function saldos(D, facturas, meses) {
    const s = {}, desde = {};
    D.cuentas.forEach((c) => { s[c.id] = num(c.saldo_inicial); desde[c.id] = c.desde || ''; });
    const mueve = (id, m, v) => { if (id in s && (m.auto ? m.fecha > desde[id] : m.fecha >= desde[id])) s[id] = r2(s[id] + v); };
    todos(D, facturas, meses).forEach((m) => {
      if (m.tipo === 'ingreso') mueve(m.cuenta_id, m, m.monto);
      else if (m.tipo === 'gasto') mueve(m.cuenta_id, m, -m.monto);
      else if (m.tipo === 'traspaso') { mueve(m.cuenta_id, m, -m.monto); mueve(m.destino_id, m, m.monto); }
    });
    return s;
  }

  const extraDe = (meses, mes) => { const m = meses.find((x) => x.mes === mes); return { ivaAcreditable: m ? m.iva_acreditable : 0 }; };
  /** Lo que falta pagar al SAT por lo ya cobrado (últimos 12 meses con cobros sin pago registrado). */
  function satPendiente(facturas, meses, cfg, hoy) {
    const ms = [...new Set(facturas.filter((f) => !f.cancelada && f.fecha_cobro && f.fecha_cobro <= hoy).map((f) => mesDe(f.fecha_cobro)))].sort().slice(-12);
    return suma(ms.filter((m) => { const x = meses.find((y) => y.mes === m); return !x || Calc.estadoMes(x) !== 'pagada'; }), (m) => Calc.declaracion(m, facturas, cfg, extraDe(meses, m)).totalPagar);
  }

  /** Entradas y salidas de un mes. El pago al SAT no es gasto: se resta aparte lo que corresponde a lo cobrado ese mes. */
  function resumenMes(mes, D, facturas, meses, cfg) {
    const ms = todos(D, facturas, meses).filter((m) => mesDe(m.fecha) === mes);
    const ing = ms.filter((m) => m.tipo === 'ingreso'), gas = ms.filter((m) => m.tipo === 'gasto' && m.auto !== 'sat');
    const cat = {}; gas.forEach((m) => { cat[m.categoria] = r2((cat[m.categoria] || 0) + m.monto); });
    const ingresos = suma(ing, (m) => m.monto), gastos = suma(gas, (m) => m.monto), ahorro = suma(ms.filter((m) => m.tipo === 'ahorro'), (m) => m.monto);
    const sat = Calc.declaracion(mes, facturas, cfg, extraDe(meses, mes)).totalPagar;
    return { mes, ingresos, honorarios: suma(ing.filter((m) => m.auto), (m) => m.monto), sat, gastos, ahorro, queda: r2(ingresos - sat - gastos - ahorro), n: gas.length,
      porCategoria: Object.keys(cat).map((k) => ({ categoria: k, monto: cat[k], pct: gastos ? cat[k] / gastos * 100 : 0 })).sort((a, b) => b.monto - a.monto) };
  }
  function tendencia(D, facturas, meses, cfg, hoy, n) {
    let m = mesDe(hoy); const out = [];
    for (let i = 0; i < (n || 6); i++) { out.unshift(resumenMes(m, D, facturas, meses, cfg)); m = prevMes(m); }
    return out;
  }

  // ---------------------------------------------------------------- metas y presupuestos
  function metas(D, hoy) {
    return D.metas.map((g) => {
      const ahorrado = suma(D.movimientos.filter((m) => m.tipo === 'ahorro' && m.meta_id === g.id), (m) => m.monto), falta = Math.max(0, r2(g.objetivo - ahorrado));
      const quedan = g.fecha ? Math.max(1, idx(mesDe(g.fecha)) - idx(mesDe(hoy))) : null;
      return { meta: g, ahorrado, falta, pct: Math.min(100, Math.max(0, ahorrado / g.objetivo * 100)), porMes: quedan && falta ? r2(Math.ceil(falta / quedan * 100) / 100) : null, vencida: !!g.fecha && g.fecha < hoy && falta > 0 };
    });
  }
  function presupuestos(mes, D) {
    const g = {}; D.movimientos.forEach((m) => { if (m.tipo === 'gasto' && mesDe(m.fecha) === mes) g[m.categoria] = r2((g[m.categoria] || 0) + m.monto); });
    return D.presupuestos.map((p) => { const gastado = g[p.categoria] || 0; return { categoria: p.categoria, monto: p.monto, gastado, resta: r2(p.monto - gastado), pct: gastado / p.monto * 100 }; }).sort((a, b) => b.pct - a.pct);
  }

  /** Cuánto se puede gastar sin tocar lo comprometido.
   *  Con cuentas: lo que hay en efectivo y débito menos tarjetas, SAT, pagos fijos y metas. Sin cuentas: lo que entró este mes menos lo mismo. */
  function disponible(D, facturas, meses, cfg, hoy) {
    const mes = mesDe(hoy), fijos = suma(fijosPendientes(D, hoy), (p) => p.monto), partes = [];
    const pon = (t, v) => { if (v) partes.push({ t, v: r2(v) }); };
    const hayCuentas = D.cuentas.some((c) => c.tipo === 'efectivo' || c.tipo === 'debito');
    if (hayCuentas) {
      const s = saldos(D, facturas, meses), de = (ts) => suma(D.cuentas.filter((c) => ts.includes(c.tipo)), (c) => s[c.id]);
      pon('En efectivo y débito', de(['efectivo', 'debito']));
      pon('Deuda de tarjetas', Math.min(0, de(['credito'])));
      pon('Para el SAT', -satPendiente(facturas, meses, cfg, hoy));
      pon('Pagos fijos por hacer', -fijos);
      // Lo de las metas puede vivir en una cuenta de ahorro (que ya no se cuenta arriba); solo se resta lo que no cabe ahí.
      pon('Apartado en metas', -Math.max(0, suma(metas(D, hoy), (m) => m.ahorrado) - Math.max(0, de(['ahorro']))));
    } else {
      const r = resumenMes(mes, D, facturas, meses, cfg);
      pon('Te entró este mes', r.ingresos); pon('Para el SAT', -r.sat); pon('Ya gastaste', -r.gastos); pon('Pagos fijos por hacer', -fijos); pon('Apartado en metas', -r.ahorro);
    }
    const total = suma(partes, (p) => p.v), dias = diasEntre(hoy, diaEn(mes, 31)) + 1;
    return { modo: hayCuentas ? 'cuentas' : 'mes', partes, total, dias, porDia: total > 0 ? r2(Math.floor(total / dias * 100) / 100) : 0 };
  }

  /** IVA de gastos de la actividad con factura capturados en el mes. */
  const ivaGastos = (mes, D) => suma(D.movimientos.filter((m) => m.tipo === 'gasto' && mesDe(m.fecha) === mes), (m) => m.iva);
  /** IVA contenido en un total pagado con 16 %. */
  const ivaDe = (total) => r2(num(total) - num(total) / 1.16);

  // ---------------------------------------------------------------- ayudas para decidir
  /** Los `n` meses ya terminados que tienen algo capturado (el mes en curso está incompleto y engaña). */
  const cerrados = (D, facturas, meses, cfg, hoy, n) => tendencia(D, facturas, meses, cfg, hoy, n + 1).slice(0, n).filter((m) => m.ingresos || m.gastos);
  /** ¿Me alcanza? De contado se compara con lo disponible hoy; a plazos, con lo que sobra en un mes normal. */
  function alcanza(D, facturas, meses, cfg, hoy, monto, pagos) {
    const d = disponible(D, facturas, meses, cfg, hoy), n = Math.max(1, pagos || 1), mensual = r2(monto / n);
    if (n === 1) { const queda = r2(d.total - monto); return { pagos: 1, mensual, queda, porDia: queda > 0 ? r2(Math.floor(queda / d.dias * 100) / 100) : 0, ok: queda >= 0 }; }
    const c = cerrados(D, facturas, meses, cfg, hoy, 3), sobra = c.length ? r2(suma(c, (m) => m.queda) / c.length) : null;
    return { pagos: n, mensual, sobra, queda: sobra == null ? null : r2(sobra - mensual), ok: sobra == null ? null : sobra >= mensual };
  }
  /** Cuántos meses se cubren con lo que hay (sin lo del SAT ni la deuda) al ritmo de gasto de los últimos meses. */
  function colchon(D, facturas, meses, cfg, hoy) {
    const c = cerrados(D, facturas, meses, cfg, hoy, 3).filter((m) => m.gastos > 0); if (!c.length || !D.cuentas.length) return null;
    const s = saldos(D, facturas, meses), hay = r2(suma(D.cuentas, (x) => s[x.id]) - satPendiente(facturas, meses, cfg, hoy)), gasto = r2(suma(c, (m) => m.gastos) / c.length);
    return { hay, gasto, meses: Math.max(0, Math.round(hay / gasto * 10) / 10) };
  }
  /** Lo que conviene saber hoy (máximo 3): presupuestos por acabarse y categorías que subieron contra el mismo día de meses anteriores. */
  function avisos(D, facturas, meses, cfg, hoy) {
    const mes = mesDe(hoy), dia = hoy.slice(8), out = [];
    presupuestos(mes, D).forEach((p) => { if (p.pct >= 80) out.push({ k: p.pct > 100 ? 'pasado' : 'casi', categoria: p.categoria, monto: Math.abs(p.resta), pct: p.pct, peso: 1000 + p.pct }); });
    const hasta = (m) => { const o = {}; D.movimientos.forEach((x) => { if (x.tipo === 'gasto' && mesDe(x.fecha) === m && x.fecha.slice(8) <= dia) o[x.categoria] = r2((o[x.categoria] || 0) + x.monto); }); return o; };
    const act = hasta(mes), prev = []; let m = prevMes(mes);
    for (let i = 0; i < 3; i++) { if (D.movimientos.some((x) => mesDe(x.fecha) === m)) prev.push(hasta(m)); m = prevMes(m); }
    if (prev.length >= 2) Object.keys(act).forEach((c) => {
      if (out.some((o) => o.categoria === c)) return;
      const prom = r2(suma(prev, (o) => o[c]) / prev.length), dif = r2(act[c] - prom);
      if (prom > 0 && dif >= 300 && act[c] >= prom * 1.3) out.push({ k: 'subio', categoria: c, monto: dif, pct: Math.round(dif / prom * 100), peso: dif / prom });
    });
    return out.sort((a, b) => b.peso - a.peso).slice(0, 3);
  }

  // ---------------------------------------------------------------- captura rápida
  const plano = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const PISTAS = [
    ['Despensa', /\b(walmart|soriana|chedraui|aurrera|costco|sams|heb|super|mercado|tianguis|despensa|la comer|city market|tiendas (3b|neto)|casa ley|calimax|panaderia|carniceria|abarrotes|tortillas?|tortilleria)\b/],
    ['Comida fuera', /\b(restaurante?|tacos?|cafe|starbucks|comida|cena|desayuno|rappi|didi food|uber eats|pizza|mc ?donald.?s?|burger king|kfc|domino.?s|little caesars|vips|toks|fonda|taqueria|cafeteria|oxxo|7.eleven|circle k|antojitos)\b/],
    ['Transporte', /\b(uber|didi|cabify|gasolina|gasolinera|pemex|camion|taxi|caseta|estacionamiento|qrobus|metro|verificacion|tenencia)\b/],
    ['Suscripciones', /\b(netflix|spotify|disney|hbo|max|prime|youtube|icloud|google one|claude|chatgpt|suscripcion)\b/],
    ['Servicios', /\b(luz|cfe|agua|gas|internet|telmex|izzi|totalplay|megacable|telcel|movistar|recarga|celular)\b/],
    ['Casa', /\b(renta|hipoteca|muebles?|ferreteria|home depot|mantenimiento)\b/],
    ['Salud', /\b(farmacias?|doctora?|consulta|medicinas?|dentista|similares|hospital|gimnasio|gym|laboratorio)\b/],
    ['Mascotas', /\b(veterinari[ao]|croquetas|petco)\b/],
    ['Educación', /\b(colegiatura|escuela|curso|libros?|udemy|universidad)\b/],
    ['Diversión', /\b(cine|cinepolis|cinemex|concierto|bar|steam|videojuegos?|boletos)\b/],
    ['Ropa', /\b(ropa|zapatos|tenis|zara|shein|coppel|liverpool)\b/],
  ];
  /** Categoría probable: la que la persona usó antes con esa nota; si no, por palabras conocidas. null si no se sabe. */
  function sugiere(nota, D, tipo) {
    const t = plano(nota), k = tipo || 'gasto'; if (t.length < 3) return null;
    const ant = D.movimientos.filter((m) => m.tipo === k && plano(m.nota) === t).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
    if (ant) return ant.categoria;
    if (k !== 'gasto') return null;
    const p = PISTAS.find((x) => x[1].test(t)); return p ? p[0] : null;
  }
  /** Categorías para elegir: las de siempre más las que la persona haya inventado. */
  function categorias(D, tipo) {
    if (tipo === 'ingreso') return [...new Set(CAT_INGRESO.concat(D.movimientos.filter((m) => m.tipo === 'ingreso').map((m) => m.categoria)))];
    return [...new Set(CATEGORIAS.concat(D.movimientos.filter((m) => m.tipo === 'gasto').map((m) => m.categoria), D.fijos.map((f) => f.categoria), D.presupuestos.map((p) => p.categoria)))];
  }

  // ---------------------------------------------------------------- estado de cuenta en CSV
  const MES3 = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12, jan: 1, apr: 4, aug: 8, dec: 12 };
  function fechaCsv(t) {
    const x = plano(t).replace(/^['"]+|['"]+$/g, ''); let y, m, d, r;
    if ((r = x.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/))) { y = r[1]; m = r[2]; d = r[3]; }
    else if ((r = x.match(/^(\d{1,2})[-/ .](\d{1,2}|[a-z]{3})[a-z]*\.?[-/ .](\d{4}|\d{2})(?!\d)/))) { d = r[1]; m = MES3[r[2]] || r[2]; y = r[3].length === 2 ? '20' + r[3] : r[3]; } // día primero, como en México
    else return null;
    const f = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'), q = new Date(f + 'T00:00:00Z');
    return !isNaN(q) && q.toISOString().slice(0, 10) === f ? f : null;
  }
  function montoCsv(t) {
    let x = String(t == null ? '' : t).trim(); if (!x) return 0;
    const neg = /^\(.*\)$/.test(x) || /^[^\d]*-/.test(x) || /-$/.test(x); x = x.replace(/[^\d.,]/g, '');
    if (/,\d{1,2}$/.test(x) && !/\.\d{1,2}$/.test(x)) x = x.replace(/\./g, '').replace(',', '.'); else x = x.replace(/,/g, '');
    const n = Number(x); return isFinite(n) ? r2(neg ? -n : n) : 0;
  }
  function filasCsv(texto, sep) {
    const out = []; let f = [], c = '', q = false;
    for (let i = 0; i < texto.length; i++) {
      const k = texto[i];
      if (q) { if (k === '"') { if (texto[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += k; }
      else if (k === '"' && !c.trim()) { q = true; c = ''; } else if (k === sep) { f.push(c.trim()); c = ''; }
      else if (k === '\n') { f.push(c.trim()); out.push(f); f = []; c = ''; } else if (k !== '\r') c += k;
    }
    if (c || f.length) { f.push(c.trim()); out.push(f); }
    return out;
  }
  /** Lee un estado de cuenta: busca el renglón de encabezados y entiende "cargo/abono" o un solo "monto" con signo. */
  function leerCsv(texto) {
    const t = String(texto || '').replace(/^\uFEFF/, ''), muestra = t.split('\n').slice(0, 15).join('\n');
    const sep = [',', ';', '\t', '|'].map((x) => [x, muestra.split(x).length]).sort((a, b) => b[1] - a[1])[0][0], fs = filasCsv(t, sep);
    const col = (h, re, no) => h.findIndex((x) => re.test(plano(x)) && !(no && no.test(plano(x))));
    let ih = -1, c;
    for (let i = 0; i < Math.min(fs.length, 25) && ih < 0; i++) {
      const h = fs[i]; c = { fecha: col(h, /^(fecha|date|dia)/), nota: col(h, /(concepto|descripci|detalle|movimiento|comercio|referencia|description)/, /tipo|fecha/), cargo: col(h, /(cargo|retiro|debito|gasto)/, /fecha|concepto|descripci/), abono: col(h, /(abono|deposito|credito|ingreso)/, /fecha|concepto|descripci/), monto: col(h, /(monto|importe|cantidad|amount)/) };
      if (c.fecha >= 0 && (c.monto >= 0 || c.cargo >= 0 || c.abono >= 0)) ih = i;
    }
    if (ih < 0) return { error: 'No encontré las columnas de fecha y monto. El archivo debe tener encabezados como Fecha, Concepto y Monto (o Cargo y Abono).' };
    const movs = []; let malas = 0;
    for (const f of fs.slice(ih + 1)) {
      if (!f.some((x) => x)) continue;
      const fecha = fechaCsv(f[c.fecha]), v = c.cargo >= 0 || c.abono >= 0 ? r2(Math.abs(montoCsv(f[c.abono])) - Math.abs(montoCsv(f[c.cargo]))) : montoCsv(f[c.monto]);
      if (!fecha || !v) { malas++; continue; }
      movs.push({ fecha, v, nota: String(c.nota >= 0 ? f[c.nota] || '' : '').replace(/\s+/g, ' ').slice(0, 200) });
    }
    const unSigno = c.cargo < 0 && c.abono < 0 && movs.every((m) => m.v > 0); // una sola columna sin signos: son cargos de tarjeta
    return { movs: movs.map((m) => ({ fecha: m.fecha, nota: m.nota, monto: Math.abs(m.v), tipo: m.v < 0 || unSigno ? 'gasto' : 'ingreso' })), malas, unSigno };
  }
  /** Marca lo que ya está: capturado antes en esa cuenta, o un depósito que es el cobro de una factura o el pago al SAT. */
  function planCsv(movs, cuentaId, D, facturas, meses) {
    const cuenta = new Map(); D.movimientos.forEach((m) => { if (m.cuenta_id === cuentaId || m.destino_id === cuentaId) { const k = m.fecha + '|' + m.monto; cuenta.set(k, (cuenta.get(k) || 0) + 1); } });
    const auto = todos({ cuentas: [], movimientos: [] }, facturas, meses);
    return movs.map((m) => {
      const k = m.fecha + '|' + m.monto; let ya = '';
      if (cuenta.get(k) > 0) { cuenta.set(k, cuenta.get(k) - 1); ya = 'Ya capturado'; }
      else { const i = auto.findIndex((a) => a.tipo === m.tipo && Math.abs(a.monto - m.monto) < 0.01 && Math.abs(diasEntre(a.fecha, m.fecha)) <= 5); if (i >= 0) ya = auto.splice(i, 1)[0].auto === 'sat' ? 'Es tu pago al SAT' : 'Es el cobro de una factura'; }
      return Object.assign({ ya, categoria: sugiere(m.nota, D, m.tipo) || (m.tipo === 'ingreso' ? 'Otros ingresos' : 'Otros') }, m);
    });
  }

  function csv(lista, cuentas) {
    // Un texto que empieza con = + - @ se ejecutaría como fórmula al abrirlo en Excel: se le antepone un apóstrofo.
    const q = (v) => { let s = String(v == null ? '' : v); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const nom = (id) => { const c = cuentas.find((x) => x.id === id); return c ? c.nombre : ''; };
    return [['fecha', 'tipo', 'categoria', 'nota', 'monto', 'cuenta', 'destino', 'iva_acreditable'].join(',')]
      .concat(lista.map((m) => [m.fecha, m.tipo, m.categoria, m.nota, m.monto, nom(m.cuenta_id), nom(m.destino_id), m.iva || 0].map(q).join(','))).join('\r\n');
  }

  return { TABLAS, TIPOS, CATEGORIAS, CAT_INGRESO, vacio, norm, tocaEnMes, diaEn, fijosPendientes, finDe, pagosDe, fijoMensual, proximos, todos, saldos, satPendiente, resumenMes, tendencia, metas, presupuestos, disponible, ivaGastos, ivaDe, sugiere, categorias, csv, alcanza, colchon, avisos, leerCsv, planCsv };
});
