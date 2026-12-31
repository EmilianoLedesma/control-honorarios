/* Sección "Dinero": cuentas, gastos e ingresos, pagos fijos, presupuestos y metas.
 * El cálculo vive en finanzas.js; aquí solo hay vistas (HTML), ventanas de captura y sus acciones. */
(function (root) {
  'use strict';
  const F = root.Finanzas, A = root.App, { ui, esc, money, todayStr, fmtFecha, S, cfg } = A;
  const D = () => S().fin, hoy = todayStr, mesHoy = () => hoy().slice(0, 7), r2 = Calc.r2;
  const todo = () => [D(), S().facturas, S().meses];
  const $ = (s, r) => (r || document).querySelector(s);
  const SECS = [['resumen', 'Resumen'], ['movs', 'Movimientos'], ['fijos', 'Pagos fijos'], ['plan', 'Planes'], ['cuentas', 'Cuentas']];
  Object.assign(ui, { dSec: 'resumen', dMes: null, dCat: '', dQ: '', dMas: 60 });
  let U = null; // utilidades de actions.js

  /** Activo = las tablas existen y la persona aceptó llevar aquí sus finanzas. */
  const activo = () => Store.finOk && (Store.mode === 'memory' || !!S().settings.finanzas);
  const cuenta = (id) => D().cuentas.find((c) => c.id === id);
  const nomCuenta = (id) => (cuenta(id) || {}).nombre || '';
  const corto = (f) => { const [, m, d] = f.split('-'); return Number(d) + ' ' + Calc.MESES[Number(m) - 1].slice(0, 3).toLowerCase(); };
  const mesCorto = (m) => Calc.mesLabel(m).split(' de ')[0];
  const cuando = (d) => (d < -1 ? 'Venció hace ' + -d + ' días' : d === -1 ? 'Venció ayer' : d === 0 ? 'Es hoy' : d === 1 ? 'Mañana' : 'En ' + d + ' días');
  const barra = (pct, lbl, mal) => '<div class="bar-track" role="progressbar" aria-label="' + esc(lbl) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(Math.min(100, pct)) + '"><div class="bar-fill' + (mal ? ' mal' : '') + '" style="width:' + Math.min(100, Math.max(0, pct)).toFixed(1) + '%"></div></div>';
  const big = (n) => { const t = money(n), i = t.lastIndexOf('.'); return esc(t.slice(0, i)) + '<small>' + esc(t.slice(i)) + '</small>'; };

  // ---------------------------------------------------------------- vistas
  function vDinero() {
    if (!Store.finOk) return '<section class="panel"><h2>Dinero está casi listo</h2><p>Aquí vas a llevar tus cuentas, gastos, pagos fijos y metas. Falta activar esta sección en el servidor; el resto de la app funciona normal.</p>' +
      '<p class="hint">Si administras Diecisiete: corre <code>supabase/finanzas.sql</code> en el editor SQL de Supabase y vuelve a cargar la página.</p></section>';
    if (!activo()) return '<section class="hero onb-hero"><p class="eyebrow">Dinero</p><h2>Sabe cuánto puedes gastar de verdad</h2><p>Junta lo que cobras con lo que gastas. Diecisiete ya sabe qué parte es del SAT.</p><div class="row"><button class="btn primary" data-act="finActivar">Empezar</button></div></section>' +
      '<section class="how" aria-label="Qué puedes llevar aquí"><div><i aria-hidden="true">01</i><b>Tus cuentas</b><p>Efectivo, débito, ahorro y tarjetas. Tus cobros de facturas entran solos.</p></div><div><i aria-hidden="true">02</i><b>Tus pagos</b><p>Renta, luz, suscripciones y meses sin intereses, con su fecha.</p></div><div><i aria-hidden="true">03</i><b>Tus planes</b><p>Un presupuesto por categoría y metas de ahorro con lo que toca al mes.</p></div></section>' +
      '<p class="hint">Al empezar aceptas que guardemos tus cuentas (solo nombre y saldo), gastos, pagos y metas para mostrarte estas cuentas. No captures números de cuenta ni de tarjeta. Puedes borrarlo todo cuando quieras. <a href="../privacidad/" target="_blank" rel="noopener">Aviso de privacidad</a></p>';
    const fn = { resumen: vResumen, movs: vMovs, fijos: vFijos, plan: vPlan, cuentas: vCuentas }[ui.dSec] || vResumen;
    return '<div class="sec-h dn-h"><h2>Dinero</h2></div><div class="chips dn-tabs" role="group" aria-label="Partes de Dinero">' + SECS.map(([k, t]) => '<button class="fchip" data-act="dSec" data-v="' + k + '" aria-pressed="' + (k === ui.dSec) + '">' + t + '</button>').join('') + '</div>' + fn();
  }

  function heroGastar() {
    const d = F.disponible(...todo(), cfg(), hoy()), neg = d.total < 0;
    return '<section class="hero" aria-labelledby="dn-t"><h2 class="eyebrow" id="dn-t">Puedes gastar</h2><div class="amount num" data-v="' + Math.max(0, d.total) + '">' + big(Math.max(0, d.total)) + '</div>' +
      '<p>' + (neg ? 'Te faltan ' + esc(money(-d.total)) + ' para cubrir lo que ya tienes comprometido.' : d.total === 0 ? 'Registra tus cuentas o lo que te entró para hacer la cuenta.' : 'Son ' + esc(money(d.porDia)) + ' al día hasta que termine ' + esc(mesCorto(mesHoy())) + '.') + '</p>' +
      (d.partes.length ? '<dl class="partes">' + d.partes.map((p) => '<div><dt>' + esc(p.t) + '</dt><dd class="num">' + (p.v < 0 ? '− ' : '') + esc(money(Math.abs(p.v))) + '</dd></div>').join('') + '</dl>' : '') +
      '<div class="row"><button class="btn primary" data-act="nuevoMov">Registrar gasto</button><button class="btn sobre" data-act="alcanza">¿Me alcanza?</button></div></section>';
  }
  const filaProx = (p) => '<li class="fila"><div><strong>' + esc(p.nombre) + '</strong><span class="' + (p.dias < 0 ? 'tarde' : 'muted') + '">' + esc(cuando(p.dias)) + ' · ' + esc(corto(p.fecha)) + '</span></div><span class="num amt">' + esc(money(p.monto)) + '</span>' +
    (p.tipo === 'fijo' ? '<button class="btn small" data-act="pagarFijo" data-id="' + esc(p.id) + '" data-mes="' + esc(p.mes) + '" aria-label="Marcar pagado: ' + esc(p.nombre) + '">Ya lo pagué</button>' : '<button class="btn small" data-act="pagarTarjeta" data-id="' + esc(p.id) + '" aria-label="Pagar tarjeta: ' + esc(p.nombre) + '">Pagar</button>') + '</li>';
  const vacioP = (t, btn) => '<div class="empty"><p>' + t + '</p>' + (btn || '') + '</div>';

  function vResumen() {
    const px = F.proximos(...todo(), hoy(), 15), r = F.resumenMes(mesHoy(), ...todo(), cfg()), pr = {};
    F.presupuestos(mesHoy(), D()).forEach((p) => { pr[p.categoria] = p; });
    const av = F.avisos(...todo(), cfg(), hoy()), max = r.porCategoria.length ? r.porCategoria[0].monto : 1;
    const sinNada = !D().cuentas.length && !D().movimientos.length;
    let h = heroGastar();
    h += '<section class="panel dn-prox"><header><h3>Lo que viene</h3></header>' + (px.length ? '<ul class="filas">' + px.slice(0, 5).map(filaProx).join('') + '</ul>' + (px.length > 5 ? '<p class="hint">Y ' + (px.length - 5) + ' más en Pagos fijos.</p>' : '') : vacioP('Nada por pagar en los próximos 15 días.', '<button class="btn small" data-act="nuevoFijo">Agregar pago fijo</button>')) + '</section>';
    if (sinNada) return h + '<section class="start"><div class="start-card"><h3>Agrega dónde tienes tu dinero</h3><p>Tu efectivo, tu cuenta y tu tarjeta. Con el saldo de hoy basta; no pedimos números de cuenta.</p><button class="btn primary" data-act="nuevaCuenta">Agregar cuenta</button></div><div class="start-card"><h3>O empieza por un gasto</h3><p>Monto y en qué fue. La categoría se elige sola cuando la reconocemos.</p><button class="btn" data-act="nuevoMov">Registrar gasto</button></div></section>';
    if (av.length) h += '<section class="toca dn-av" aria-label="Para que lo tengas en cuenta">' + av.map((a) => '<div class="toca-item"><div><span class="eyebrow">' + esc(a.categoria) + '</span><strong class="t1">' +
      (a.k === 'pasado' ? 'Te pasaste por ' + esc(money(a.monto)) : a.k === 'casi' ? 'Te quedan ' + esc(money(a.monto)) + ' de tu presupuesto' : 'Llevas ' + esc(money(a.monto)) + ' más de lo normal') + '</strong><span class="muted">' + (a.k === 'subio' ? 'Comparado con el mismo día de los meses anteriores.' : 'Vas en ' + Math.round(a.pct) + ' % de lo que planeaste para ' + esc(mesCorto(mesHoy())) + '.') + '</span></div><button class="btn" data-act="verCat" data-v="' + esc(a.categoria) + '">Ver gastos</button></div>').join('') + '</section>';
    h += '<section class="panel dn-cat"><header><h3>En qué se va · ' + esc(mesCorto(mesHoy())) + '</h3><span class="num amt">' + esc(money(r.gastos)) + '</span></header>' + (r.porCategoria.length ? '<ul class="cats">' + r.porCategoria.slice(0, 5).map((c) => {
      const p = pr[c.categoria]; return '<li><button class="cat" data-act="verCat" data-v="' + esc(c.categoria) + '"><span>' + esc(c.categoria) + '</span><span class="num">' + esc(money(c.monto)) + '</span>' + barra(p ? p.pct : c.monto / max * 100, c.categoria, p && p.pct > 100) + '<small>' + (p ? (p.resta >= 0 ? 'Quedan ' + esc(money(p.resta)) : 'Te pasaste ' + esc(money(-p.resta))) + ' de ' + esc(money(p.monto)) : Math.round(c.pct) + ' % de tus gastos') + '</small></button></li>'; }).join('') + '</ul>' + (r.porCategoria.length > 5 ? '<p class="hint">Y ' + (r.porCategoria.length - 5) + ' categorías más en Movimientos.</p>' : '') : vacioP('Aún no registras gastos este mes.')) + '</section>';
    const t = F.tendencia(...todo(), cfg(), hoy(), 6), mx = Math.max(1, ...t.map((m) => Math.max(m.ingresos - m.sat, m.gastos))), col = F.colchon(...todo(), cfg(), hoy());
    h += '<section class="panel dn-tend"><header><h3>Últimos 6 meses</h3></header><div class="leyenda" aria-hidden="true"><span><i class="ent"></i>Entró, ya sin lo del SAT</span><span><i class="sal"></i>Gastaste</span></div><ol class="meses6">' + t.map((m) => { const e = Math.max(0, r2(m.ingresos - m.sat));
      return '<li><div class="cols" aria-hidden="true"><i class="ent" style="height:' + (e / mx * 100).toFixed(1) + '%"></i><i class="sal" style="height:' + (m.gastos / mx * 100).toFixed(1) + '%"></i></div><span>' + esc(mesCorto(m.mes).slice(0, 3)) + '</span><span class="sr">: entró ' + esc(money(e)) + ', gastaste ' + esc(money(m.gastos)) + '</span></li>'; }).join('') + '</ol>' +
      (col ? '<p>Con lo que tienes cubres <strong>' + (col.meses < 1 ? 'menos de un mes' : esc(String(col.meses).replace('.0', '')) + (col.meses === 1 ? ' mes' : ' meses')) + '</strong> si dejaran de pagarte. Gastas ' + esc(money(col.gasto)) + ' al mes en promedio.</p>' : '') + '</section>';
    return h;
  }

  const ORDEN_TIPO = { gasto: 'Gasto', ingreso: 'Ingreso', traspaso: 'Traspaso', ahorro: 'Ahorro' };
  function movsFiltrados() {
    const all = F.todos(...todo()), q = ui.dQ.trim().toLowerCase();
    return all.filter((m) => (!ui.dMes || m.fecha.slice(0, 7) === ui.dMes) && (!ui.dCat || m.categoria === ui.dCat) && (!q || (m.nota + ' ' + m.categoria).toLowerCase().includes(q)));
  }
  function vMovs() {
    const all = F.todos(...todo()), meses = [...new Set([mesHoy()].concat(all.map((m) => m.fecha.slice(0, 7))))].sort().reverse(), cats = [...new Set(all.filter((m) => m.tipo === 'gasto' || m.tipo === 'ingreso').map((m) => m.categoria))].sort((a, b) => a.localeCompare(b, 'es'));
    return '<section class="panel dn-filtros"><div class="grid3"><label class="field"><span>Mes</span><select data-chg="dMes"><option value="">Todos</option>' + meses.map((m) => '<option value="' + m + '"' + (m === ui.dMes ? ' selected' : '') + '>' + esc(Calc.mesLabel(m)) + '</option>').join('') + '</select></label>' +
      '<label class="field"><span>Categoría</span><select data-chg="dCat"><option value="">Todas</option>' + cats.map((c) => '<option' + (c === ui.dCat ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label>' +
      '<label class="field dn-b"><span>Buscar</span><input id="dn-q" type="search" value="' + esc(ui.dQ) + '" placeholder="Nota o categoría"></label></div>' +
      '<div class="row"><button class="btn small" data-act="importCsv">Importar del banco</button><button class="btn small" data-act="movsCsv">Descargar CSV</button></div></section><div id="dn-lista">' + listaMovs() + '</div>';
  }
  function listaMovs() {
    const v = movsFiltrados(); if (!v.length) return vacioP(D().movimientos.length ? 'No hay movimientos con ese filtro.' : 'Aquí verás cada gasto e ingreso. Los cobros de tus facturas aparecen solos.', '<button class="btn primary" data-act="nuevoMov">Registrar gasto</button>');
    const dias = []; v.slice(0, ui.dMas).forEach((m) => { const u = dias[dias.length - 1]; if (u && u.f === m.fecha) u.ms.push(m); else dias.push({ f: m.fecha, ms: [m] }); });
    const ent = v.reduce((a, m) => a + (m.tipo === 'ingreso' ? m.monto : 0), 0), sal = v.reduce((a, m) => a + (m.tipo === 'gasto' ? m.monto : 0), 0);
    return '<p class="muted dn-tot">Entró ' + esc(money(ent)) + ' · Salió ' + esc(money(sal)) + '</p>' + dias.map((d) => '<section class="dia"><h3>' + (d.f === hoy() ? 'Hoy' : esc(corto(d.f)) + (d.f.slice(0, 4) === hoy().slice(0, 4) ? '' : ' ' + d.f.slice(0, 4))) + '</h3><div class="grupo">' + d.ms.map((m) => {
      const t1 = m.nota || (m.tipo === 'traspaso' ? 'Traspaso' : m.tipo === 'ahorro' ? (D().metas.find((g) => g.id === m.meta_id) || {}).nombre : m.categoria) || 'Movimiento';
      const t2 = [m.tipo === 'traspaso' ? nomCuenta(m.cuenta_id) + ' → ' + nomCuenta(m.destino_id) : m.tipo === 'ahorro' ? (m.monto < 0 ? 'Retiro de meta' : 'Ahorro') : m.categoria, m.tipo === 'traspaso' ? '' : nomCuenta(m.cuenta_id), m.ticket ? 'Con ticket' : '', m.auto ? 'Automático' : ''].filter(Boolean).join(' · ');
      return '<button class="mov" data-act="verMov" data-id="' + esc(m.id) + '"><span class="t1">' + esc(t1) + '</span><span class="amt num ' + (m.tipo === 'ingreso' ? 'mas' : '') + '">' + (m.tipo === 'ingreso' ? '+ ' : m.tipo === 'gasto' ? '− ' : '') + esc(money(Math.abs(m.monto))) + '</span><span class="t2">' + esc(t2) + '</span></button>'; }).join('') + '</div></section>').join('') +
      (v.length > ui.dMas ? '<div class="row centro"><button class="btn" data-act="masMovs">Ver más</button></div>' : '');
  }

  const cadaTxt = (n) => (n === 1 ? 'Cada mes' : n === 12 ? 'Cada año' : 'Cada ' + n + ' meses');
  function vFijos() {
    const fs = D().fijos.slice().sort((a, b) => a.dia - b.dia), m = mesHoy(), vig = fs.filter((f) => !f.fin || f.fin >= m), fin = fs.filter((f) => f.fin && f.fin < m), px = F.proximos(...todo(), hoy(), 31);
    const item = (f) => { const n = F.pagosDe(f), van = D().movimientos.filter((x) => x.fijo_id === f.id).length;
      return '<div class="item"><button class="item-main" data-act="editFijo" data-id="' + esc(f.id) + '"><span class="t1">' + esc(f.nombre) + '</span><span class="t2">' + cadaTxt(f.cada) + ', día ' + f.dia + (n ? ' · pagados ' + van + ' de ' + n : '') + (f.cuenta_id ? ' · ' + esc(nomCuenta(f.cuenta_id)) : '') + '</span><span class="side"><span class="amt num">' + esc(money(f.monto)) + '</span></span></button></div>'; };
    let h = '<section class="panel dn-fijo-h"><header><div><h3>Al mes, en promedio</h3><p class="cifra-m num">' + esc(money(F.fijoMensual(D(), m))) + '</p></div><button class="btn primary" data-act="nuevoFijo">Nuevo pago fijo</button></header></section>';
    if (!fs.length) return h + '<section class="start"><div class="start-card"><h3>Lo que pagas siempre</h3><p>Renta, luz, internet, gimnasio, Netflix. Te decimos cuándo toca y lo apartamos de lo que puedes gastar.</p><button class="btn primary" data-act="nuevoFijo">Agregar el primero</button></div><div class="start-card"><h3>Meses sin intereses</h3><p>Captura la mensualidad y cuántos pagos son. Cuando termina, desaparece solo.</p><button class="btn" data-act="nuevoFijo" data-msi="1">Agregar compra a meses</button></div></section>';
    if (px.length) h += '<section class="panel"><h3>Próximos 31 días</h3><ul class="filas">' + px.map(filaProx).join('') + '</ul></section>';
    return h + '<section class="panel"><h3>Todos tus pagos</h3><div class="list">' + vig.map(item).join('') + '</div>' + (fin.length ? '<details><summary>Terminados (' + fin.length + ')</summary><div class="list">' + fin.map(item).join('') + '</div></details>' : '') + '</section>';
  }

  function vPlan() {
    const ps = F.presupuestos(mesHoy(), D()), ms = F.metas(D(), hoy()), tp = ps.reduce((a, p) => a + p.monto, 0), tg = ps.reduce((a, p) => a + p.gastado, 0);
    return '<section class="panel dn-pres"><header><h3>Presupuesto de ' + esc(mesCorto(mesHoy())) + '</h3><button class="btn small" data-act="nuevoPres">Agregar</button></header>' + (ps.length ? '<p class="muted">Llevas ' + esc(money(tg)) + ' de ' + esc(money(tp)) + '.</p><ul class="cats">' + ps.map((p) => '<li><button class="cat" data-act="editPres" data-v="' + esc(p.categoria) + '"><span>' + esc(p.categoria) + '</span><span class="num">' + esc(money(p.gastado)) + '</span>' + barra(p.pct, 'Presupuesto de ' + p.categoria, p.pct > 100) + '<small>' + (p.resta >= 0 ? 'Quedan ' + esc(money(p.resta)) : 'Te pasaste ' + esc(money(-p.resta))) + ' de ' + esc(money(p.monto)) + '</small></button></li>').join('') + '</ul>'
      : vacioP('Ponle un límite a lo que más se te va. Te avisamos al llegar al 80 %.', '<button class="btn primary" data-act="nuevoPres">Crear presupuesto</button>')) + '</section>' +
      '<section class="panel dn-metas"><header><h3>Metas de ahorro</h3><button class="btn small" data-act="nuevaMeta">Agregar</button></header>' + (ms.length ? '<ul class="metas">' + ms.map((g) => '<li><div class="meta-h"><button class="lnk" data-act="editMeta" data-id="' + esc(g.meta.id) + '">' + esc(g.meta.nombre) + '</button><span class="num">' + Math.round(g.pct) + ' %</span></div>' + barra(g.pct, g.meta.nombre) + '<p class="muted">' + esc(money(g.ahorrado)) + ' de ' + esc(money(g.meta.objetivo)) + (g.falta === 0 ? '. ¡Lo lograste!' : g.vencida ? '. La fecha ya pasó.' : g.porMes ? '. Aparta ' + esc(money(g.porMes)) + ' al mes para llegar en ' + esc(Calc.mesLabel(g.meta.fecha.slice(0, 7))) + '.' : '.') + '</p><button class="btn small" data-act="abonar" data-id="' + esc(g.meta.id) + '">Apartar o retirar</button></li>').join('') + '</ul>'
      : vacioP('Un viaje, una compu o tu fondo de emergencia. Lo que apartes deja de contar en "Puedes gastar".', '<button class="btn primary" data-act="nuevaMeta">Crear meta</button>')) + '</section>';
  }

  function vCuentas() {
    const s = F.saldos(...todo()), cs = D().cuentas, tengo = r2(cs.filter((c) => c.tipo !== 'credito').reduce((a, c) => a + s[c.id], 0)), debo = r2(cs.filter((c) => c.tipo === 'credito').reduce((a, c) => a - Math.min(0, s[c.id]), 0)), sat = F.satPendiente(S().facturas, S().meses, cfg(), hoy());
    if (!cs.length) return '<section class="start"><div class="start-card"><h3>Dónde tienes tu dinero</h3><p>Agrega tu efectivo, tu cuenta de débito y tus tarjetas con el saldo de hoy. Solo el nombre que tú elijas, nunca el número.</p><button class="btn primary" data-act="nuevaCuenta">Agregar cuenta</button></div></section>';
    return '<section class="tile dn-pat"><span class="lbl">Lo que de verdad es tuyo</span><span class="big num">' + esc(money(tengo - debo - sat)) + '</span><span class="dn-pat-d">Tienes ' + esc(money(tengo)) + (debo ? ', debes ' + esc(money(debo)) + ' en tarjetas' : '') + (sat ? ' y ' + esc(money(sat)) + ' son del SAT' : '') + '.</span></section>' +
      '<div class="sec-h"><h3>Cuentas</h3><div class="row"><button class="btn small" data-act="traspaso">Traspaso</button><button class="btn small primary" data-act="nuevaCuenta">Nueva cuenta</button></div></div><div class="list dn-cuentas">' + cs.map((c) => '<div class="item"><button class="item-main" data-act="editCuenta" data-id="' + esc(c.id) + '"><span class="t1">' + esc(c.nombre) + '</span><span class="t2">' + esc(F.TIPOS[c.tipo]) + (c.recibe_cobros ? ' · aquí caen tus honorarios' : '') + (c.dia_pago ? ' · se paga el ' + c.dia_pago : '') + '</span><span class="side"><span class="amt num">' + (c.tipo === 'credito' && s[c.id] < 0 ? 'Debes ' + esc(money(-s[c.id])) : esc(money(s[c.id]))) + '</span></span></button></div>').join('') + '</div>';
  }

  /** Bloque de Inicio: lo que se puede gastar y lo próximo, o la invitación a empezar. */
  function vInicio() {
    if (!Store.finOk) return '';
    if (!activo()) return '<section class="toca dn-inv" aria-label="Nuevo: Dinero"><div class="toca-item"><div><span class="eyebrow">Nuevo · Dinero</span><strong class="t1">Lleva también tus gastos</strong><span class="muted">Cuentas, pagos fijos y metas, con lo del SAT ya descontado.</span></div><a class="btn" href="#dinero">Conocer</a></div></section>';
    if (!D().cuentas.length && !D().movimientos.length && !D().fijos.length) return '';
    const d = F.disponible(...todo(), cfg(), hoy()), px = F.proximos(...todo(), hoy(), 15);
    return '<section class="panel dn-ini"><div class="dn-ini-a"><h3 class="eyebrow">Puedes gastar</h3><p class="cifra-m num">' + esc(money(Math.max(0, d.total))) + '</p><p class="muted">' + (d.total < 0 ? 'Te faltan ' + esc(money(-d.total)) + ' para lo comprometido.' : esc(money(d.porDia)) + ' al día hasta fin de mes.') + '</p><a class="btn small" href="#dinero">Abrir Dinero</a></div><div class="dn-ini-b"><h3 class="eyebrow">Lo que viene</h3>' + (px.length ? '<ul class="filas">' + px.slice(0, 3).map(filaProx).join('') + '</ul>' : '<p class="muted">Nada por pagar en 15 días.</p>') + '</div></section>';
  }

  // ---------------------------------------------------------------- ventanas de captura
  const opt = (v, t, sel) => '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(t) + '</option>';
  const campo = (l, html, ancho) => '<label class="field"' + (ancho ? ' style="grid-column:1/-1"' : '') + '><span>' + l + '</span>' + html + '</label>';
  const inMonto = (id, v, extra) => '<input id="' + id + '" class="num grande" type="number" inputmode="decimal" min="0.01" step="0.01" required value="' + (v == null ? '' : esc(v)) + '"' + (extra || '') + '>';
  const selCuenta = (id, sel, filtro, vacia) => '<select id="' + id + '">' + (vacia ? opt('', vacia, sel || '') : '') + D().cuentas.filter(filtro || (() => true)).map((c) => opt(c.id, c.nombre, sel)).join('') + '</select>';
  const selCat = (id, tipo, sel) => { const cs = F.categorias(D(), tipo); if (sel && !cs.includes(sel)) cs.push(sel); return '<select id="' + id + '" data-cat>' + cs.map((c) => opt(c, c, sel)).join('') + opt('__otra', 'Otra…', '') + '</select><input id="' + id + '-n" maxlength="40" placeholder="Nombre de la categoría" aria-label="Nombre de la categoría nueva" hidden>'; };
  const leeCat = (id) => { const v = $('#' + id).value; return v === '__otra' ? $('#' + id + '-n').value.trim() || 'Otros' : v; };
  const form = (id, dato, titulo, cuerpo, pie, borrar) => '<h2>' + titulo + '</h2><form id="' + id + '" data-id="' + esc(dato || '') + '" class="dn-form">' + cuerpo + '<footer>' + (borrar ? '<div class="left"><button type="button" class="btn danger" data-act="' + borrar + '" data-id="' + esc(dato) + '">Eliminar</button></div>' : '') + '<button type="button" class="btn" data-act="closeModal">Cancelar</button>' + pie + '</footer></form>';
  const guardar = (t) => '<button type="submit" class="btn primary">' + (t || 'Guardar') + '</button>';
  const lee = (id) => r2(parseFloat($('#' + id).value) || 0);
  /** La cuenta que más probablemente quiere: la del último movimiento capturado; si no, la primera que no es ahorro. */
  function cuentaUsual() { const m = D().movimientos.filter((x) => x.cuenta_id && cuenta(x.cuenta_id) && x.tipo !== 'traspaso').sort((a, b) => String(b.created_at || b.fecha).localeCompare(String(a.created_at || a.fecha)))[0]; const c = m ? cuenta(m.cuenta_id) : D().cuentas.find((x) => x.tipo !== 'ahorro'); return c ? c.id : ''; }

  // ---- foto del ticket: se reduce en el teléfono antes de subirla; al redibujarla se pierden ubicación y demás datos de la cámara
  let tk = {}; // { ruta: la guardada, blob/url: la nueva, quitar }
  async function reduce(file) {
    let img; try { img = await createImageBitmap(file); } catch (e) { throw new Error('No pude abrir esa imagen. Usa una foto JPG o PNG.'); }
    for (const [lado, q] of [[1600, .75], [1280, .65], [1000, .5]]) {
      const k = Math.min(1, lado / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q)); if (b && b.size <= 1000000) return { blob: b, url: c.toDataURL('image/jpeg', q) };
    }
    throw new Error('La foto pesa demasiado.');
  }
  function pintaTicket() {
    const box = $('#fm-tk'); if (!box) return;
    const hay = tk.blob || (tk.ruta && !tk.quitar);
    box.innerHTML = '<input type="file" id="fm-foto" accept="image/*" hidden>' + (hay ? (tk.url ? '<img class="ticket" src="' + esc(tk.url) + '" alt="Foto del ticket">' : '<button type="button" class="btn small" data-act="tkVer">Ver foto del ticket</button>') +
      '<div class="row">' + (tk.url && !tk.blob ? '<a class="btn small" download="ticket.jpg" href="' + esc(tk.url) + '">Descargar</a>' : '') + '<button type="button" class="btn small" data-act="tkElegir">Cambiar foto</button><button type="button" class="btn small" data-act="tkQuitar">Quitar</button></div>'
      : '<button type="button" class="btn small" data-act="tkElegir">Agregar foto del ticket</button>');
  }
  /** Aplica el cambio de foto a un gasto ya guardado. Si falla, el gasto se conserva y se avisa. */
  async function guardaTicket(mov, esGasto) {
    const vieja = mov.ticket || null, t = tk; let nueva = vieja;
    if (!esGasto || t.quitar) nueva = null;
    if (esGasto && t.blob) nueva = await Store.subirTicket(mov.id, t.blob);
    if (nueva === vieja) return;
    try { await Store.saveFin('movimientos', Object.assign({}, mov, { ticket: nueva })); } catch (e) { if (nueva) Store.borrarTicket(nueva).catch(() => {}); throw e; }
    if (vieja) await Store.borrarTicket(vieja).catch((e) => console.error(e)); // ya no se usa; si no se pudo borrar no afecta al gasto
  }

  function openMov(m, tipo) {
    tk = { ruta: m && m.ticket };
    const v = m || { tipo: tipo || 'gasto', fecha: hoy(), monto: null, nota: '', categoria: '', cuenta_id: cuentaUsual(), iva: 0 };
    const tipos = [['gasto', 'Gasto'], ['ingreso', 'Ingreso']].concat(D().cuentas.length > 1 ? [['traspaso', 'Traspaso']] : []);
    U.modal(form('f-mov', m && m.id, m ? 'Editar movimiento' : 'Registrar', '<div class="chips seg" role="radiogroup" aria-label="Tipo de movimiento">' + tipos.map(([k, t]) => '<label class="rchip"><input type="radio" name="fm-tipo" value="' + k + '"' + (k === v.tipo ? ' checked' : '') + '><span>' + t + '</span></label>').join('') + '</div>' + campo('Monto', inMonto('fm-monto', v.monto)) + '<div id="fm-resto"></div>',
      (m ? '' : '<button type="submit" class="btn" data-otro="1">Guardar y otro</button>') + guardar(), m ? 'delMov' : ''));
    restoMov(v); $('#fm-monto').focus();
  }
  function restoMov(v) {
    const t = $('input[name=fm-tipo]:checked').value, hay = D().cuentas.length, otra = (D().cuentas.find((c) => c.id !== v.cuenta_id) || {}).id;
    const cat = v.categoria && v.tipo === t ? v.categoria : t === 'ingreso' ? F.CAT_INGRESO[0] : 'Otros';
    $('#fm-resto').innerHTML = '<div class="dn-form">' + (t === 'traspaso' ? '<div class="grid2">' + campo('De', selCuenta('fm-cuenta', v.cuenta_id)) + campo('A', selCuenta('fm-destino', v.destino_id || otra)) + '</div>' + campo('Nota (opcional)', '<input id="fm-nota" maxlength="200" value="' + esc(v.nota) + '">')
      : campo(t === 'gasto' ? '¿En qué?' : '¿De qué?', '<input id="fm-nota" maxlength="200" autocomplete="off" list="fm-prev" value="' + esc(v.nota) + '" placeholder="' + (t === 'gasto' ? 'Súper, gasolina, tacos…' : 'Venta, reembolso…') + '"><datalist id="fm-prev">' + [...new Set(D().movimientos.filter((x) => x.tipo === t && x.nota).map((x) => x.nota))].slice(-40).map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist>') +
        '<div class="grid2">' + campo('Categoría', selCat('fm-cat', t, cat)) + (hay ? campo(t === 'gasto' ? 'Pagaste con' : 'Entró a', selCuenta('fm-cuenta', v.cuenta_id, null, 'Sin cuenta')) : '') + '</div>') +
      campo('Fecha', '<input id="fm-fecha" type="date" required value="' + esc(v.fecha) + '">') +
      (t === 'gasto' ? '<details' + (v.iva ? ' open' : '') + '><summary>Es de mi trabajo y pedí factura</summary><p class="hint">Su IVA se puede restar en tu declaración mensual si no usas la opción del 7 %.</p>' + campo('IVA que viene en la factura', '<input id="fm-iva" type="number" inputmode="decimal" min="0" step="0.01" value="' + (v.iva || '') + '">') + '<button type="button" class="btn small" data-act="ivaAuto">Calcular el 16 %</button></details><div id="fm-tk" class="tk"></div>' : '') +
      (t === 'ingreso' && S().facturas.length ? '<p class="hint">Los cobros de tus facturas entran solos: regístralos en Facturas, no aquí.</p>' : '') + '</div>';
    if (v.categoria) $('#fm-resto').dataset.cat = '1';
    pintaTicket();
  }
  async function saveMov(f, otro) {
    const id = f.dataset.id, prev = id && D().movimientos.find((x) => x.id === id), t = $('input[name=fm-tipo]:checked').value, monto = lee('fm-monto'), c = $('#fm-cuenta') ? $('#fm-cuenta').value || null : prev ? prev.cuenta_id : null, d = t === 'traspaso' ? $('#fm-destino').value : null;
    if (!(monto > 0)) { U.toast('Escribe el monto.'); return; }
    if (t === 'traspaso' && c === d) { U.toast('Elige dos cuentas distintas.'); return; }
    const iva = t === 'gasto' ? lee('fm-iva') : 0; if (iva > F.ivaDe(monto) + 0.01) { U.toast('El IVA no puede ser mayor a ' + money(F.ivaDe(monto)) + ', que es el 16 % incluido en ese monto.'); return; }
    const row = Object.assign({}, prev || {}, { tipo: t, monto, fecha: $('#fm-fecha').value, nota: $('#fm-nota').value.trim(), categoria: t === 'traspaso' ? 'Traspaso' : leeCat('fm-cat'), cuenta_id: c, destino_id: d, iva });
    if (t !== 'gasto') { row.fijo_id = null; row.periodo = null; }
    const bs = f.querySelectorAll('[type=submit]'); bs.forEach((b) => { b.disabled = true; }); // la foto tarda: que no se guarde dos veces
    const mov = await U.guarded(() => Store.saveFin('movimientos', row)); bs.forEach((b) => { b.disabled = false; });
    let foto = ''; if (mov) try { bs.forEach((b) => { b.disabled = true; }); await guardaTicket(mov, t === 'gasto'); } catch (e) { console.error(e); foto = 'El gasto se guardó, pero la foto no: ' + ((e && e.message) || e) + '. Ábrelo para intentarlo otra vez.'; }
    if (mov) { if (otro) { U.render(); openMov(null, t); } else { U.closeModal(); U.render(); } U.toast(foto || (t === 'gasto' ? 'Gasto guardado: ' + money(monto) : 'Guardado')); }
  }

  function openCuenta(c) {
    const v = c || { nombre: '', tipo: D().cuentas.length ? 'debito' : 'efectivo', dia_pago: null, recibe_cobros: false }, s = c ? F.saldos(...todo())[c.id] : null;
    U.modal(form('f-cuenta', c && c.id, c ? 'Editar cuenta' : 'Nueva cuenta', campo('Nombre', '<input id="fq-nombre" maxlength="60" required value="' + esc(v.nombre) + '" placeholder="Efectivo, BBVA, Nu…"><span class="hint">No escribas el número de la cuenta ni de la tarjeta.</span>') + '<div class="grid2">' + campo('Tipo', '<select id="fq-tipo">' + Object.keys(F.TIPOS).map((k) => opt(k, F.TIPOS[k], v.tipo)).join('') + '</select>') +
      '<label class="field"><span id="fq-lbl"></span><input id="fq-saldo" class="num" type="number" inputmode="decimal" step="0.01" required value="' + (s == null ? '' : v.tipo === 'credito' ? r2(-s) : s) + '"></label></div>' +
      '<div id="fq-cre">' + campo('Día límite de pago', '<input id="fq-dia" type="number" inputmode="numeric" min="1" max="31" value="' + esc(v.dia_pago || '') + '" placeholder="Por ejemplo, 15">') + '</div><label class="check" id="fq-cob"><input type="checkbox" id="fq-rec"' + (v.recibe_cobros ? ' checked' : '') + '><span>Aquí me depositan mis honorarios y de aquí pago al SAT</span></label>', guardar(), c ? 'delCuenta2' : ''));
    tipoCuenta();
  }
  function tipoCuenta() { const cr = $('#fq-tipo').value === 'credito'; $('#fq-cre').hidden = !cr; $('#fq-cob').hidden = cr || $('#fq-tipo').value === 'efectivo'; $('#fq-lbl').textContent = cr ? '¿Cuánto debes hoy?' : '¿Cuánto hay hoy?'; }
  async function saveCuenta(f) {
    const id = f.dataset.id, prev = id && cuenta(id), tipo = $('#fq-tipo').value, x = parseFloat($('#fq-saldo').value) || 0, saldo = r2(tipo === 'credito' ? -x : x);
    const row = Object.assign({}, prev || { desde: hoy() }, { nombre: $('#fq-nombre').value.trim(), tipo, dia_pago: tipo === 'credito' ? parseInt($('#fq-dia').value, 10) || null : null, recibe_cobros: !$('#fq-cob').hidden && $('#fq-rec').checked });
    if (!row.nombre) { U.toast('Ponle un nombre.'); return; }
    const otra = row.recibe_cobros && D().cuentas.find((c) => c.recibe_cobros && c.id !== id);
    // Al corregir el saldo se mueve el punto de partida para que el saldo de hoy sea el que la persona escribió.
    row.saldo_inicial = prev ? r2(prev.saldo_inicial + saldo - F.saldos(Object.assign({}, D(), { cuentas: D().cuentas.map((c) => (c.id === id ? Object.assign({}, c, { recibe_cobros: row.recibe_cobros }) : otra && c.id === otra.id ? Object.assign({}, c, { recibe_cobros: false }) : c)) }), S().facturas, S().meses)[id]) : saldo;
    const ok = await U.guarded(async () => { if (otra) await Store.saveFin('cuentas', Object.assign({}, otra, { recibe_cobros: false })); await Store.saveFin('cuentas', row); });
    if (ok) { U.closeModal(); U.render(); U.toast('Cuenta guardada'); }
  }

  function openFijo(f, msi) {
    const v = f || { nombre: '', monto: null, categoria: msi ? 'Otros' : 'Casa', cuenta_id: cuentaUsual(), dia: Number(hoy().slice(8)), cada: 1, inicio: mesHoy(), fin: null }, n = f ? F.pagosDe(f) : null;
    U.modal(form('f-fijo', f && f.id, f ? 'Editar pago fijo' : msi ? 'Compra a meses' : 'Nuevo pago fijo', campo(msi ? '¿Qué compraste?' : 'Nombre', '<input id="fj-nombre" maxlength="80" required value="' + esc(v.nombre) + '" placeholder="' + (msi ? 'Laptop, refrigerador…' : 'Renta, luz, Netflix…') + '">') + '<div class="grid2">' + campo(msi ? 'Mensualidad' : 'Monto', inMonto('fj-monto', v.monto)) + campo('Día del mes', '<input id="fj-dia" type="number" inputmode="numeric" min="1" max="31" required value="' + v.dia + '">') +
      campo('Se repite', '<select id="fj-cada">' + [[1, 'Cada mes'], [2, 'Cada 2 meses (luz)'], [3, 'Cada 3 meses'], [6, 'Cada 6 meses'], [12, 'Cada año']].map(([k, t]) => opt(String(k), t, String(v.cada))).join('') + '</select>') + campo('Primer pago', '<input id="fj-inicio" type="month" required value="' + v.inicio + '">') +
      campo('Categoría', selCat('fj-cat', 'gasto', v.categoria)) + (D().cuentas.length ? campo('Se paga con', selCuenta('fj-cuenta', v.cuenta_id, null, 'Sin cuenta')) : '') + '</div>' + campo('¿Cuántos pagos son?', '<input id="fj-pagos" type="number" inputmode="numeric" min="1" max="120" value="' + (n || '') + '"' + (msi ? ' required' : '') + ' placeholder="' + (msi ? '3, 6, 12…' : 'Déjalo vacío si no termina') + '">'), guardar(), f ? 'delFijo' : ''));
  }
  async function saveFijo(f) {
    const id = f.dataset.id, prev = id && D().fijos.find((x) => x.id === id), cada = Number($('#fj-cada').value), inicio = $('#fj-inicio').value, pagos = parseInt($('#fj-pagos').value, 10);
    if (!/^\d{4}-\d{2}$/.test(inicio)) { U.toast('Escribe el primer mes así: 2027-01.'); return; }
    const row = Object.assign({}, prev || {}, { nombre: $('#fj-nombre').value.trim(), monto: lee('fj-monto'), dia: Math.min(31, Math.max(1, parseInt($('#fj-dia').value, 10) || 1)), cada, inicio, fin: pagos > 0 ? F.finDe(inicio, pagos, cada) : null, categoria: leeCat('fj-cat'), cuenta_id: $('#fj-cuenta') ? $('#fj-cuenta').value || null : null });
    if (!row.nombre || !(row.monto > 0)) { U.toast('Falta el nombre o el monto.'); return; }
    if (await U.guarded(() => Store.saveFin('fijos', row))) { U.closeModal(); U.render(); U.toast('Pago fijo guardado'); }
  }
  function openPago(id, mes) {
    const f = D().fijos.find((x) => x.id === id); if (!f) return;
    U.modal(form('f-pagofijo', id, 'Pagar ' + esc(f.nombre), '<input type="hidden" id="pf-mes" value="' + esc(mes) + '"><p class="muted">Corresponde a ' + esc(Calc.mesLabel(mes)) + '.</p><div class="grid2">' + campo('Cuánto pagaste', inMonto('pf-monto', f.monto)) + campo('Fecha', '<input id="pf-fecha" type="date" required value="' + hoy() + '">') + '</div>' + (D().cuentas.length ? campo('Pagaste con', selCuenta('pf-cuenta', f.cuenta_id || cuentaUsual(), null, 'Sin cuenta')) : ''), guardar('Registrar pago')));
  }
  async function savePago(f) {
    const x = D().fijos.find((y) => y.id === f.dataset.id), monto = lee('pf-monto'); if (!(monto > 0)) { U.toast('Escribe cuánto pagaste.'); return; }
    const row = { tipo: 'gasto', fecha: $('#pf-fecha').value, monto, categoria: x.categoria, nota: x.nombre, cuenta_id: $('#pf-cuenta') ? $('#pf-cuenta').value || null : null, fijo_id: x.id, periodo: $('#pf-mes').value, iva: 0 };
    if (await U.guarded(() => Store.saveFin('movimientos', row))) { U.closeModal(); U.render(); U.toast(x.nombre + ': pagado'); }
  }
  function openTarjeta(id) {
    const c = cuenta(id), s = F.saldos(...todo())[id], otras = D().cuentas.filter((x) => x.tipo !== 'credito'); if (!otras.length) { U.toast('Agrega la cuenta con la que la pagas.'); return; }
    openMov(null, 'traspaso'); $('#modal-root h2').textContent = 'Pagar ' + c.nombre; $('#fm-monto').value = r2(Math.max(0, -s)); $('#fm-destino').value = id; $('#fm-cuenta').value = (otras.find((x) => x.recibe_cobros) || otras[0]).id;
  }

  function openPres(cat) {
    const p = D().presupuestos.find((x) => x.categoria === cat), libres = F.categorias(D(), 'gasto').filter((c) => !D().presupuestos.some((x) => x.categoria === c));
    const r = F.tendencia(...todo(), cfg(), hoy(), 4).slice(0, 3), prom = (c) => r2(r.reduce((a, m) => a + ((m.porCategoria.find((x) => x.categoria === c) || {}).monto || 0), 0) / 3), tip = libres.map((c) => [c, prom(c)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1])[0];
    U.modal(form('f-pres', p ? cat : '', p ? 'Presupuesto de ' + esc(cat) : 'Nuevo presupuesto', (p ? '' : campo('Categoría', '<select id="fr-cat">' + libres.map((c) => opt(c, c, tip ? tip[0] : '')).join('') + '</select>')) + campo('Límite al mes', inMonto('fr-monto', p ? p.monto : null)) + (tip && !p ? '<p class="hint">En ' + esc(tip[0]) + ' gastaste ' + esc(money(tip[1])) + ' al mes en promedio.</p>' : ''), guardar(), p ? 'delPres' : ''));
  }
  async function savePres(f) { const row = { categoria: f.dataset.id || $('#fr-cat').value, monto: lee('fr-monto') }; if (!(row.monto > 0)) { U.toast('Escribe el límite.'); return; } if (await U.guarded(() => Store.saveFin('presupuestos', row))) { U.closeModal(); U.render(); U.toast('Presupuesto guardado'); } }
  function openMeta(g) { const v = g || { nombre: '', objetivo: null, fecha: '' }; U.modal(form('f-meta', g && g.id, g ? 'Editar meta' : 'Nueva meta', campo('¿Para qué?', '<input id="ft-nombre" maxlength="80" required value="' + esc(v.nombre) + '" placeholder="Fondo de emergencia, viaje…">') + '<div class="grid2">' + campo('¿Cuánto necesitas?', inMonto('ft-obj', v.objetivo)) + campo('¿Para cuándo? (opcional)', '<input id="ft-fecha" type="date" value="' + esc(v.fecha || '') + '">') + '</div>', guardar(), g ? 'delMeta' : '')); }
  async function saveMeta(f) { const prev = f.dataset.id && D().metas.find((x) => x.id === f.dataset.id), row = Object.assign({}, prev || {}, { nombre: $('#ft-nombre').value.trim(), objetivo: lee('ft-obj'), fecha: $('#ft-fecha').value || null }); if (!row.nombre || !(row.objetivo > 0)) { U.toast('Falta el nombre o el monto.'); return; } if (await U.guarded(() => Store.saveFin('metas', row))) { U.closeModal(); U.render(); U.toast('Meta guardada'); } }
  function openAbono(id) { const g = F.metas(D(), hoy()).find((x) => x.meta.id === id); U.modal(form('f-abono', id, esc(g.meta.nombre), '<p class="muted">Llevas ' + esc(money(g.ahorrado)) + ' de ' + esc(money(g.meta.objetivo)) + '.</p><div class="chips seg" role="radiogroup" aria-label="Qué quieres hacer"><label class="rchip"><input type="radio" name="fa-t" value="1" checked><span>Apartar</span></label><label class="rchip"><input type="radio" name="fa-t" value="-1"><span>Retirar</span></label></div>' + campo('Monto', inMonto('fa-monto', g.porMes)) + '<p class="hint">Tu dinero no se mueve de cuenta: solo deja de contar en "Puedes gastar". Si lo pasas a otra cuenta, registra también el traspaso.</p>', guardar())); }
  async function saveAbono(f) { const s = Number($('input[name=fa-t]:checked').value), monto = lee('fa-monto'), g = F.metas(D(), hoy()).find((x) => x.meta.id === f.dataset.id); if (!(monto > 0)) { U.toast('Escribe el monto.'); return; } if (s < 0 && monto > g.ahorrado) { U.toast('Solo llevas ' + money(g.ahorrado) + '.'); return; }
    if (await U.guarded(() => Store.saveFin('movimientos', { tipo: 'ahorro', fecha: hoy(), monto: r2(s * monto), categoria: 'Ahorro', nota: '', meta_id: f.dataset.id, iva: 0 }))) { U.closeModal(); U.render(); U.toast(s > 0 ? 'Apartaste ' + money(monto) : 'Retiraste ' + money(monto)); } }

  function openAlcanza() { U.modal('<h2>¿Me alcanza?</h2><form id="f-alcanza" class="dn-form"><div class="grid2">' + campo('¿Cuánto cuesta?', inMonto('fz-monto', null)) + campo('¿Cómo lo pagarías?', '<select id="fz-n">' + [[1, 'De contado'], [3, '3 meses'], [6, '6 meses'], [9, '9 meses'], [12, '12 meses'], [18, '18 meses'], [24, '24 meses']].map(([k, t]) => opt(String(k), t, '1')).join('') + '</select>') + '</div><div id="fz-r" role="status"><p class="muted">Escribe el precio y te digo cómo quedarías.</p></div><footer><button type="button" class="btn primary" data-act="closeModal">Cerrar</button></footer></form>'); }
  function pintaAlcanza() {
    const n = lee('fz-monto'), box = $('#fz-r'); if (!(n > 0)) { box.innerHTML = '<p class="muted">Escribe el precio y te digo cómo quedarías.</p>'; return; }
    const r = F.alcanza(...todo(), cfg(), hoy(), n, Number($('#fz-n').value));
    const t = r.pagos === 1 ? (r.ok ? ['Sí te alcanza', 'Te quedarían ' + money(r.queda) + ' para el resto del mes: ' + money(r.porDia) + ' al día.'] : ['Hoy no te alcanza', 'Te faltarían ' + money(-r.queda) + ' sin tocar lo del SAT ni tus pagos.'])
      : r.ok == null ? ['Serían ' + money(r.mensual) + ' al mes', 'Todavía no tengo un mes completo tuyo para decirte si te conviene.'] : r.ok ? ['Sí cabe en tu mes', 'Pagarías ' + money(r.mensual) + ' al mes y te seguirían sobrando ' + money(r.queda) + ', según tus últimos meses.'] : ['Te apretaría', 'Pagarías ' + money(r.mensual) + ' al mes y en promedio te ' + (r.sobra >= 0 ? 'sobran ' + money(r.sobra) : 'faltan ' + money(-r.sobra)) + '.'];
    box.innerHTML = '<div class="tile"><strong class="veredicto">' + esc(t[0]) + '</strong><span>' + esc(t[1]) + '</span></div>' + (r.pagos > 1 ? '<p class="hint">Es la división exacta. Si te cobran intereses o comisión, pagarías más.</p>' : '');
  }

  // ---------------------------------------------------------------- importar del banco
  let plan = null;
  function openImport() {
    if (!D().cuentas.length) { U.toast('Primero agrega la cuenta de ese estado de cuenta.'); ui.dSec = 'cuentas'; U.render(); return; }
    U.modal('<h2>Importar del banco</h2><div class="dn-form"><p>En la página de tu banco descarga tus movimientos en CSV y súbelos aquí. El archivo se lee en tu navegador; solo guardamos los movimientos que confirmes.</p>' + campo('¿De qué cuenta es?', selCuenta('im-cuenta', cuentaUsual())) + campo('Archivo CSV', '<input id="im-file" type="file" accept=".csv,.txt,text/csv">') + '<div id="im-r" role="status"></div></div><footer><button type="button" class="btn" data-act="closeModal">Cancelar</button><button type="button" class="btn primary" data-act="importOk" id="im-ok" disabled>Importar</button></footer>');
  }
  async function leeImport() {
    const file = $('#im-file').files[0], box = $('#im-r'), ok = $('#im-ok'); plan = null; ok.disabled = true; ok.textContent = 'Importar'; if (!file) return;
    if (file.size > 3e6) { box.innerHTML = '<div class="callout warn">El archivo es muy grande. Descarga un periodo más corto.</div>'; return; }
    const b = await file.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { t = new TextDecoder('windows-1252').decode(b); }
    const r = F.leerCsv(t); if (r.error || !r.movs.length) { box.innerHTML = '<div class="callout warn">' + esc(r.error || 'No encontré movimientos en el archivo.') + '</div>'; return; }
    const id = $('#im-cuenta').value, c = cuenta(id); plan = { id, movs: F.planCsv(r.movs, id, ...todo()) };
    const nuevos = plan.movs.filter((m) => !m.ya), ya = plan.movs.length - nuevos.length, viejos = nuevos.filter((m) => m.fecha < c.desde).length;
    box.innerHTML = '<p><strong>' + nuevos.length + (nuevos.length === 1 ? ' movimiento nuevo' : ' movimientos nuevos') + '.</strong>' + (ya ? ' Se omiten ' + ya + ' que ya estaban, como cobros de facturas.' : '') + (r.malas ? ' ' + r.malas + ' renglones no se pudieron leer.' : '') + '</p>' + (r.unSigno ? '<p class="hint">El archivo no distingue cargos de abonos: todo entra como gasto.</p>' : '') + (viejos ? '<p class="hint">' + viejos + ' son anteriores al ' + esc(fmtFecha(c.desde)) + ': cuentan en tus reportes, pero no cambian el saldo.</p>' : '') +
      '<ul class="filas im">' + plan.movs.slice(0, 200).map((m, i) => '<li class="fila' + (m.ya ? ' ya' : '') + '"><label class="check"><input type="checkbox" data-im="' + i + '"' + (m.ya ? '' : ' checked') + '><span><strong>' + esc(m.nota || m.categoria) + '</strong><span class="muted">' + esc(corto(m.fecha)) + ' · ' + esc(m.ya || m.categoria) + '</span></span></label><span class="num amt">' + (m.tipo === 'ingreso' ? '+ ' : '− ') + esc(money(m.monto)) + '</span></li>').join('') + '</ul>' + (plan.movs.length > 200 ? '<p class="hint">Se muestran los primeros 200; los demás nuevos también se importan.</p>' : '');
    plan.movs.forEach((m) => { m.si = !m.ya; }); cuentaImport();
  }
  function cuentaImport() { const n = plan ? plan.movs.filter((m) => m.si).length : 0; $('#im-ok').disabled = !n; $('#im-ok').textContent = n ? 'Importar ' + n : 'Importar'; }
  async function importOk(b) {
    if (!plan) return; b.disabled = true; const rows = plan.movs.filter((m) => m.si).map((m) => ({ tipo: m.tipo, fecha: m.fecha, monto: m.monto, categoria: m.categoria, nota: m.nota, cuenta_id: plan.id, iva: 0 }));
    if (await U.guarded(() => Store.saveFinVarios('movimientos', rows), 'No se pudo importar')) { plan = null; U.closeModal(); ui.dSec = 'movs'; ui.dMes = null; U.render(); U.toast(rows.length + ' movimientos importados'); } else b.disabled = false;
  }

  // ---------------------------------------------------------------- acciones
  const borra = (tabla, msg) => async (b) => { if (!confirm(msg)) return; if ((await U.guarded(() => Store.delFin(tabla, b.dataset.id), 'No se pudo eliminar')) !== undefined) { U.closeModal(); U.render(); U.toast('Eliminado'); } };
  const ACT = {
    finActivar: async () => { if (await U.guarded(() => Store.saveSettings(Object.assign({}, S().settings, { finanzas: hoy() })))) U.render(); },
    dSec: (b) => { ui.dSec = b.dataset.v; ui.dMas = 60; U.render(); },
    verCat: (b) => { ui.dCat = b.dataset.v; ui.dMes = mesHoy(); ui.dQ = ''; ui.dSec = 'movs'; U.render(); root.scrollTo(0, 0); },
    masMovs: () => { ui.dMas += 60; $('#dn-lista').innerHTML = listaMovs(); },
    registrar: () => U.modal('<h2>¿Qué quieres registrar?</h2><div class="menu"><button class="btn primary" data-act="nuevoMov">Un gasto</button><button class="btn" data-act="nuevoMov" data-t="ingreso">Otro ingreso</button><button class="btn" data-act="nuevaFactura">Una factura</button></div>'),
    nuevoMov: (b) => openMov(null, b.dataset.t), traspaso: () => { if (D().cuentas.length < 2) U.toast('Necesitas al menos dos cuentas.'); else openMov(null, 'traspaso'); },
    verMov: (b) => { const m = F.todos(...todo()).find((x) => x.id === b.dataset.id); if (!m) return; if (m.auto === 'cobro') U.abrirFactura(m.ref); else if (m.auto === 'sat') { ui.mes = m.ref; U.go('declaracion'); } else if (m.tipo === 'ahorro') openAbonoEdit(m); else openMov(m); },
    ivaAuto: () => { $('#fm-iva').value = F.ivaDe(lee('fm-monto')) || ''; },
    delMov: async (b) => { const m = D().movimientos.find((x) => x.id === b.dataset.id), ruta = m && m.ticket; await borra('movimientos', '¿Eliminar este movimiento?' + (ruta ? ' También se borra la foto del ticket.' : ''))(b); if (ruta && !D().movimientos.includes(m)) Store.borrarTicket(ruta).catch((e) => console.error(e)); },
    tkElegir: () => $('#fm-foto').click(), tkQuitar: () => { tk = { ruta: tk.ruta, quitar: true }; pintaTicket(); $('#fm-tk button').focus(); },
    tkVer: async (b) => { b.disabled = true; b.textContent = 'Abriendo…'; const u = await U.guarded(() => Store.verTicket(tk.ruta), 'No se pudo abrir la foto'); if (u) tk.url = u; pintaTicket(); },
    nuevaCuenta: () => openCuenta(), editCuenta: (b) => openCuenta(cuenta(b.dataset.id)), delCuenta2: borra('cuentas', 'Se elimina la cuenta. Sus movimientos se conservan sin cuenta. ¿Continuar?'),
    nuevoFijo: (b) => openFijo(null, !!b.dataset.msi), editFijo: (b) => openFijo(D().fijos.find((x) => x.id === b.dataset.id)), delFijo: borra('fijos', 'Deja de aparecer en tus próximos pagos. Lo que ya pagaste se conserva. ¿Continuar?'),
    pagarFijo: (b) => openPago(b.dataset.id, b.dataset.mes), pagarTarjeta: (b) => openTarjeta(b.dataset.id),
    nuevoPres: () => openPres(), editPres: (b) => openPres(b.dataset.v), delPres: borra('presupuestos', '¿Quitar este presupuesto?'),
    nuevaMeta: () => openMeta(), editMeta: (b) => openMeta(D().metas.find((x) => x.id === b.dataset.id)), delMeta: borra('metas', 'Se borra la meta y lo que apartaste vuelve a contar en "Puedes gastar". ¿Continuar?'), abonar: (b) => openAbono(b.dataset.id),
    alcanza: openAlcanza, importCsv: openImport, importOk,
    movsCsv: () => U.download('movimientos-' + hoy() + '.csv', '\uFEFF' + F.csv(movsFiltrados(), D().cuentas), 'text/csv;charset=utf-8'),
    usarIva: async () => { await U.guarded(() => Store.saveMes(ui.mes, { iva_acreditable: F.ivaGastos(ui.mes, D()) })); U.render(); },
  };
  function openAbonoEdit(m) { U.modal('<h2>' + (m.monto < 0 ? 'Retiro de meta' : 'Ahorro') + '</h2><p>' + esc(money(Math.abs(m.monto))) + ' · ' + esc(fmtFecha(m.fecha)) + '</p><footer><div class="left"><button class="btn danger" data-act="delMov" data-id="' + esc(m.id) + '">Eliminar</button></div><button class="btn primary" data-act="closeModal">Cerrar</button></footer>'); }
  const SUBMIT = { 'f-mov': (f, e) => saveMov(f, !!(e.submitter && e.submitter.dataset.otro)), 'f-cuenta': saveCuenta, 'f-fijo': saveFijo, 'f-pagofijo': savePago, 'f-pres': savePres, 'f-meta': saveMeta, 'f-abono': saveAbono, 'f-alcanza': () => {} };
  /** Cambios en campos. Devuelve true si el evento era de esta sección. */
  function onChange(el) {
    const k = el.dataset.chg;
    if (k === 'dMes') { ui.dMes = el.value || null; ui.dMas = 60; $('#dn-lista').innerHTML = listaMovs(); return true; }
    if (k === 'dCat') { ui.dCat = el.value; ui.dMas = 60; $('#dn-lista').innerHTML = listaMovs(); return true; }
    if (el.name === 'fm-tipo') { restoMov({ tipo: el.value, fecha: $('#fm-fecha').value, nota: $('#fm-nota').value, cuenta_id: $('#fm-cuenta') ? $('#fm-cuenta').value : '', iva: 0 }); onInput($('#fm-nota')); return true; }
    if (el.dataset.cat !== undefined) { const n = $('#' + el.id + '-n'); n.hidden = el.value !== '__otra'; if (!n.hidden) n.focus(); if (el.id === 'fm-cat') $('#fm-resto').dataset.cat = '1'; return true; }
    if (el.id === 'fm-foto') { const x = el.files[0]; if (x) reduce(x).then((r) => { tk = Object.assign({ ruta: tk.ruta }, r); pintaTicket(); }).catch((e) => U.toast(e.message)); return true; }
    if (el.id === 'fq-tipo') { tipoCuenta(); return true; }
    if (el.id === 'fz-n') { pintaAlcanza(); return true; }
    if (el.id === 'im-file' || el.id === 'im-cuenta') { leeImport(); return true; }
    if (el.dataset.im !== undefined) { plan.movs[Number(el.dataset.im)].si = el.checked; cuentaImport(); return true; }
    return false;
  }
  function onInput(el) {
    if (el.id === 'dn-q') { ui.dQ = el.value; ui.dMas = 60; $('#dn-lista').innerHTML = listaMovs(); }
    else if (el.id === 'fz-monto') pintaAlcanza();
    else if (el.id === 'fm-nota' && $('#fm-cat') && !$('#fm-resto').dataset.cat) { const c = F.sugiere(el.value, D(), $('input[name=fm-tipo]:checked').value); if (c && [...$('#fm-cat').options].some((o) => o.value === c)) $('#fm-cat').value = c; }
  }

  /** En el teléfono las partes no caben todas: deja a la vista la que está abierta. */
  function alPintar() { const c = $('.dn-tabs'), a = c && $('[aria-pressed="true"]', c); if (a) c.scrollLeft = a.offsetLeft - c.offsetLeft - (c.clientWidth - a.offsetWidth) / 2; }

  // ---------------------------------------------------------------- datos de ejemplo
  function demo() {
    const m0 = mesHoy(), m1 = Calc.prevMes(m0), m2 = Calc.prevMes(m1), h = hoy(), mv = []; let i = 0;
    const add = (tipo, fecha, monto, categoria, nota, cuenta_id, x) => { if (fecha <= h) mv.push(Object.assign({ id: 'demo-m' + (++i), tipo, fecha, monto, categoria, nota, cuenta_id, destino_id: null, fijo_id: null, periodo: null, meta_id: null, iva: 0 }, x)); };
    const pago = (m, f, d) => add('gasto', m + d, f.monto, f.categoria, f.nombre, f.cuenta_id, { fijo_id: f.id, periodo: m });
    const fj = (id, nombre, monto, categoria, dia, cuenta_id, x) => Object.assign({ id, nombre, monto, categoria, dia, cada: 1, inicio: m2, fin: null, cuenta_id }, x);
    const fijos = [fj('demo-j1', 'Renta', 5200, 'Casa', 1, 'demo-b'), fj('demo-j2', 'Internet', 489, 'Servicios', 12, 'demo-t'), fj('demo-j3', 'Luz', 640, 'Servicios', 20, 'demo-b', { cada: 2 }), fj('demo-j4', 'Laptop a 12 meses', 1249, 'Trabajo', 22, 'demo-t', { fin: F.finDe(m2, 12, 1) })];
    [m2, m1].forEach((m, k) => { pago(m, fijos[0], '-01'); pago(m, fijos[1], '-12'); if (!k) pago(m, fijos[2], '-20'); pago(m, fijos[3], '-22'); });
    pago(m0, fijos[0], '-01');
    [[m2, 1], [m1, .92], [m0, 1.12]].forEach(([m, k]) => { const g = (d, v, c, n, q) => add('gasto', m + d, r2(v * k), c, n, q); g('-02', 1180, 'Despensa', 'Súper', 'demo-t'); g('-03', 620, 'Transporte', 'Gasolina', 'demo-t'); g('-04', 245, 'Comida fuera', 'Tacos', 'demo-e'); g('-06', 380, 'Comida fuera', 'Cena', 'demo-t'); g('-07', 199, 'Suscripciones', 'Música y series', 'demo-t'); g('-09', 540, 'Despensa', 'Mercado', 'demo-e'); g('-14', 860, 'Salud', 'Dentista', 'demo-b'); g('-17', 1050, 'Despensa', 'Súper', 'demo-t'); g('-19', 450, 'Diversión', 'Concierto', 'demo-t'); g('-24', 600, 'Transporte', 'Gasolina', 'demo-t'); });
    add('ahorro', m2 + '-15', 3000, 'Ahorro', '', null, { meta_id: 'demo-g1' }); add('ahorro', m1 + '-15', 3000, 'Ahorro', '', null, { meta_id: 'demo-g1' }); add('ahorro', m1 + '-16', 1500, 'Ahorro', '', null, { meta_id: 'demo-g2' });
    add('traspaso', m1 + '-25', 5000, 'Traspaso', '', 'demo-b', { destino_id: 'demo-t' }); add('traspaso', m1 + '-26', 1500, 'Traspaso', 'Cajero', 'demo-b', { destino_id: 'demo-e' });
    let y = m0; for (let k = 0; k < 8; k++) y = Calc.nextMes(y);
    const de = m2 + '-01';
    return { cuentas: [{ id: 'demo-b', nombre: 'Cuenta de nómina', tipo: 'debito', saldo_inicial: 9800, desde: de, dia_pago: null, recibe_cobros: true }, { id: 'demo-e', nombre: 'Efectivo', tipo: 'efectivo', saldo_inicial: 1600, desde: de, dia_pago: null, recibe_cobros: false }, { id: 'demo-t', nombre: 'Tarjeta azul', tipo: 'credito', saldo_inicial: 0, desde: de, dia_pago: 25, recibe_cobros: false }],
      movimientos: mv, fijos, metas: [{ id: 'demo-g1', nombre: 'Fondo de emergencia', objetivo: 30000, fecha: y + '-01' }, { id: 'demo-g2', nombre: 'Viaje a la playa', objetivo: 9000, fecha: null }], presupuestos: [{ categoria: 'Despensa', monto: 3200 }, { categoria: 'Comida fuera', monto: 800 }, { categoria: 'Transporte', monto: 1500 }] };
  }

  root.Dinero = { vDinero, vInicio, activo, demo, ACT, SUBMIT, onChange, onInput, alPintar, init: (u) => { U = u; } };
})(typeof self !== 'undefined' ? self : this);
