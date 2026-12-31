/* Vistas de la app. Cada vista devuelve HTML; los textos del usuario siempre pasan por esc(). */
(function (root) {
  'use strict';
  const { r2, montos, declaracion, mesDe, nextMes, prevMes, mesLabel, fechaLarga, diasEntre, limite17 } = Calc;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
  const money = (n) => MXN.format(Number(n) || 0);
  const pad2 = (n) => String(n).padStart(2, '0');
  const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  const fmtFecha = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return d + '/' + m + '/' + y; };

  const S = () => Store.data;
  const cfg = () => Calc.config(S().settings);
  const facs = () => S().facturas.slice().sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : String(b.folio).localeCompare(String(a.folio), 'es', { numeric: true })));
  const clis = () => S().clientes.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const cliById = (id) => S().clientes.find((c) => c.id === id);
  const sum = (arr, k) => r2(arr.reduce((a, f) => a + (Number(f[k]) || 0), 0));

  const ui = { tab: 'resumen', anio: null, mes: null, fMes: '', fEstado: '', borr: null };

  function estado(f) {
    if (f.cancelada) return { txt: 'Cancelada', cls: 'off', k: 'cancelada' };
    if (f.fecha_cobro) return { txt: 'Cobrada', cls: 'good', k: 'cobrada' };
    const d = diasEntre(f.fecha, todayStr());
    return { txt: d > 0 ? 'Pendiente · ' + d + ' d' : 'Pendiente', cls: d > 45 ? 'bad' : 'warn', k: 'pendiente' };
  }
  // Estado en texto plano con un punto de color (el texto siempre dice el estado; el color solo refuerza)
  const chip = (e) => '<span class="st ' + e.cls + '"><i aria-hidden="true"></i>' + esc(e.txt) + '</span>';

  function plazoChip(mes) {
    const est = Calc.estadoMes(Store.getMes(mes));
    if (est === 'pagada') return chip({ cls: 'good', txt: 'Pagada' });
    if (est === 'presentada') return chip({ cls: 'warn', txt: 'Presentada · falta pagar' });
    const lim = limite17(mes);
    const d = diasEntre(todayStr(), lim.fecha);
    if (d < 0) return chip({ cls: 'bad', txt: 'Venció hace ' + (-d) + (d === -1 ? ' día' : ' días') });
    if (d === 0) return chip({ cls: 'bad', txt: 'Vence hoy' });
    return chip({ cls: d <= 5 ? 'warn' : 'off', txt: 'Faltan ' + d + (d === 1 ? ' día' : ' días') });
  }

  function mesesPendientes() {
    const fs = S().facturas.filter((f) => !f.cancelada);
    if (!fs.length) return [];
    const hoyMes = todayStr().slice(0, 7);
    let m = fs.map((f) => mesDe(f.fecha_cobro || f.fecha)).sort()[0];
    const out = [];
    while (m < hoyMes) { if (!Store.getMes(m).declarada) out.push(m); m = nextMes(m); }
    return out.reverse().slice(0, 12);
  }

  // ---------------------------------------------------------------- Resumen
  const moneyBig = (n) => { const t = money(n), i = t.lastIndexOf('.'); return i < 0 ? esc(t) : esc(t.slice(0, i)) + '<small>' + esc(t.slice(i)) + '</small>'; };
  const itemBtn = (act, attrs, t1, t2, amt, chipHtml) =>
    '<button class="item-main" data-act="' + act + '" ' + attrs + '><span class="t1">' + t1 + '</span><span class="t2">' + t2 + '</span><span class="side"><span class="amt num">' + amt + '</span>' + (chipHtml || '') + '</span></button>';

  /** Barra "del SAT / tuyo" con lo depositado en el mes. */
  function vReparto(d) {
    const r = Calc.reparto(d); if (!(r.depositado > 0)) return '';
    const p = Math.min(100, Math.max(0, r.apartar / r.depositado * 100));
    return '<div class="reparto"><div class="reparto-b" aria-hidden="true"><i style="width:' + p.toFixed(2) + '%"></i></div>' +
      '<p>De ' + esc(money(r.depositado)) + ' que te depositaron, <strong>te quedan ' + esc(money(r.libre)) + '</strong>.</p></div>';
  }

  function vResumen() {
    const c = cfg(), hoy = todayStr(), mes = hoy.slice(0, 7), anio = hoy.slice(0, 4), fs = facs();
    const st = S().settings;
    if (!fs.length) {
      const ok1 = !!(st.rfc && st.cp), ok2 = S().clientes.length > 0;
      const hecho = [ok1, ok2].filter(Boolean).length;
      const paso = (n, ok, t, d, btn) => '<li class="onb-step' + (ok ? ' done' : '') + '"><span class="onb-n" aria-hidden="true">' + (ok ? '✓' : n) + '</span><div><h3>' + t + (ok ? '<span class="sr"> (listo)</span>' : '') + '</h3><p>' + d + '</p></div>' + (ok ? '' : btn) + '</li>';
      const ir = (txt, dest, pri) => '<a class="btn' + (pri ? ' primary' : '') + '" href="#' + dest + '">' + txt + '</a>';
      const sig = !ok1 ? 1 : !ok2 ? 2 : 3;
      return '<section class="hero onb-hero"><p class="eyebrow">Empieza aquí</p><h2>Configura Diecisiete en tres pasos</h2>' +
        '<p>Con esto ya sabrás cuánto apartar de cada pago y qué declarar cada mes.</p>' +
        '<div class="prog" role="progressbar" aria-label="Pasos completados" aria-valuemin="0" aria-valuemax="3" aria-valuenow="' + hecho + '"><i style="width:' + Math.round(hecho / 3 * 100) + '%"></i></div>' +
        '<p class="prog-t">' + hecho + ' de 3 listos</p></section>' +
        '<ol class="onb-steps">' +
        paso(1, ok1, 'Tus datos fiscales', 'Tu RFC y el código postal de tu domicilio fiscal. Van en el borrador para el SAT.', ir('Completar datos', 'ajustes', sig === 1)) +
        paso(2, ok2, 'Quién te paga', 'Agrega tu cliente: su RFC y si te retiene ISR e IVA, según su constancia de situación fiscal.', ir('Agregar cliente', 'clientes', sig === 2)) +
        paso(3, false, 'Tu primera factura', 'Registra lo que cobraste o vas a cobrar. También puedes importar el XML timbrado.', '<button class="btn' + (sig === 3 ? ' primary' : '') + '" data-act="nuevaFactura">Nueva factura</button>') +
        '</ol>' +
        '<section class="how" aria-label="Cómo funciona"><div><i aria-hidden="true">01</i><b>Cobra</b><p>Registra cada factura y marca cuándo te pagan. El ISR se calcula sobre lo que realmente cobras.</p></div>' +
        '<div><i aria-hidden="true">02</i><b>Aparta</b><p>Diecisiete te dice cuánto de cada depósito guardar para ISR e IVA, para que el día 17 no te falte.</p></div>' +
        '<div><i aria-hidden="true">03</i><b>Declara</b><p>Antes del día 17 presentas en el portal del SAT. Aquí tienes el resumen listo para copiar.</p></div></section>';
    }
    const dec = declaracion(mes, fs, c, { ivaAcreditable: Store.getMes(mes).iva_acreditable });
    const pend = fs.filter((f) => !f.cancelada && !f.fecha_cobro);
    const cobAnio = sum(fs.filter((f) => !f.cancelada && f.fecha_cobro && f.fecha_cobro.slice(0, 4) === anio), 'subtotal');
    const tope = Calc.topeAnual(c, todayStr().slice(0, 4));
    const pct = Math.min(100, (cobAnio / tope) * 100);
    const pendMeses = mesesPendientes();
    const hm = pendMeses.length ? pendMeses[0] : mes;
    const hd = hm === mes ? dec : declaracion(hm, fs, c, { ivaAcreditable: Store.getMes(hm).iva_acreditable });

    let h = '<section class="hero" aria-labelledby="hero-t"><h2 class="eyebrow" id="hero-t">Para apartar · ' + esc(mesLabel(hm)) + '</h2>' +
      '<div class="amount num" data-v="' + (Number(hd.totalPagar) || 0) + '">' + moneyBig(hd.totalPagar) + '</div>' +
      '<p>' + (hd.sinCobros ? 'No hay cobros en ese mes: presenta en ceros o suspende actividades.' : 'ISR ' + esc(money(hd.isrPagar)) + ' + IVA ' + esc(money(hd.ivaPagar)) + '. Se presenta a más tardar el ' + esc(fechaLarga(limite17(hm).fecha)) + '.') + '</p>' + vReparto(hd) +
      '<div class="row">' + plazoChip(hm) + '<button class="btn primary" data-act="abrirMes" data-mes="' + hm + '">Abrir declaración</button></div></section>';

    const toca = Recurrente.pendientes(fs, todayStr()).slice(0, 3);
    if (toca.length) {
      const mesCorto = (k) => mesLabel(k).split(' de ')[0];
      h += '<section class="toca" aria-label="Toca facturar">' + toca.map((p) => '<div class="toca-item"><div><span class="eyebrow">Toca facturar · ' + esc(mesCorto(mesDe(todayStr()))) + '</span>' +
        '<strong class="t1">' + esc(p.base.cliente_nombre) + '</strong>' +
        '<span class="muted">Igual que la de ' + esc(mesCorto(mesDe(p.base.fecha))) + ': ' + esc(money(p.base.subtotal)) + ' más IVA, te depositan ' + esc(money(p.base.total)) + '.</span></div>' +
        '<button class="btn primary" data-act="repetir" data-id="' + esc(p.base.id) + '">Preparar factura</button></div>').join('') + '</section>';
    }
    // Facturas timbradas a las que les falta algo según cómo pagaron (PUE sin cobrar en su mes, o complemento de una PPD).
    const cfdi = fs.map((f) => ({ f, a: Calc.avisoCfdi(f, todayStr()) })).filter((x) => x.a).slice(0, 3);
    if (cfdi.length) h += '<section class="toca" aria-label="Revisa tus facturas">' + cfdi.map(({ f, a }) => '<div class="toca-item"><div><span class="eyebrow">' + (a.tipo === 'reexpedir' ? 'Factura por sustituir' : 'Falta el complemento de pago') + '</span>' +
      '<strong class="t1">' + esc((f.folio ? '#' + f.folio + ' · ' : '') + f.cliente_nombre) + '</strong><span class="muted">' + textoCfdi(f, a) + '</span></div>' +
      '<button class="btn" data-act="editFactura" data-id="' + esc(f.id) + '">Ver factura</button></div>').join('') + '</section>';
    h += '<div class="stats">' +
      '<div class="stat"><span class="lbl">Cobrado en ' + esc(mesLabel(mes).split(' de ')[0]) + '</span><span class="big num">' + esc(money(dec.ingresos)) + '</span><span class="sub">' + dec.cobradas.length + ' cobro(s), sin IVA</span></div>' +
      '<div class="stat"><span class="lbl">Por cobrar</span><span class="big num">' + esc(money(sum(pend, 'total'))) + '</span><span class="sub">' + pend.length + ' factura(s), neto</span></div>' +
      '<div class="stat wide"><span class="lbl">Tope anual RESICO ' + esc(anio) + ' · ' + pct.toFixed(1) + ' %</span>' +
      '<div class="bar-track" role="progressbar" aria-label="Avance contra el tope anual" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct.toFixed(1) + '"><div class="bar-fill" style="width:' + pct.toFixed(1) + '%"></div></div>' +
      '<span class="sub">' + esc(money(cobAnio)) + ' de ' + esc(money(tope)) + '</span></div></div>';
    h += Dinero.vInicio();

    const otros = pendMeses.slice(1);
    if (otros.length) {
      h += '<div class="sec-h"><h3>También pendientes</h3></div><div class="list">' + otros.map((m) => {
        const d = declaracion(m, fs, c, { ivaAcreditable: Store.getMes(m).iva_acreditable });
        return '<div class="item">' + itemBtn('abrirMes', 'data-mes="' + m + '"', esc(mesLabel(m)), 'Límite ' + esc(fmtFecha(limite17(m).fecha)) + (d.sinCobros ? ' · sin cobros' : ''), esc(money(d.totalPagar)), plazoChip(m)) + '</div>';
      }).join('') + '</div>';
    }
    if (pend.length) {
      h += '<div class="sec-h"><h3>Por cobrar</h3><a class="btn small" href="#facturas">Ver todas</a></div><div class="list">' +
        pend.slice(0, 5).map((f) => '<div class="item has-actions">' + itemBtn('editFactura', 'data-id="' + esc(f.id) + '"', esc(f.cliente_nombre), esc((f.folio ? '#' + f.folio + ' · ' : '') + fmtFecha(f.fecha)), esc(money(f.total)), chip(estado(f))) +
          '<div class="item-actions"><button class="btn small dark" data-act="cobrar" data-id="' + esc(f.id) + '">Registrar cobro</button></div></div>').join('') + '</div>';
    }
    return h;
  }

  // ---------------------------------------------------------------- Facturas
  function vFacturas() {
    const fs = facs();
    const meses = [...new Set(fs.map((f) => mesDe(f.fecha)))].sort().reverse();
    const vis = fs.filter((f) => (!ui.fMes || mesDe(f.fecha) === ui.fMes) && (!ui.fEstado || estado(f).k === ui.fEstado));
    const vivas = vis.filter((f) => !f.cancelada);
    let h = '<div class="sec-h"><h2>Facturas</h2><div class="row"><a class="btn small" href="#clientes">Clientes</a><button class="btn small" data-act="importXml">Importar XML</button><button class="btn small" data-act="csv">CSV</button></div></div>' +
      '<div class="chips" role="group" aria-label="Filtrar por estado">' +
      [['', 'Todas'], ['pendiente', 'Pendientes'], ['cobrada', 'Cobradas'], ['cancelada', 'Canceladas']].map(([v, t]) => '<button class="fchip" data-act="fEstado" data-v="' + v + '" aria-pressed="' + (v === ui.fEstado) + '">' + t + '</button>').join('') + '</div>' +
      (meses.length > 1 ? '<label class="field"><span>Mes de emisión</span><select data-chg="fMes"><option value="">Todos los meses</option>' +
        meses.map((m) => '<option value="' + m + '"' + (m === ui.fMes ? ' selected' : '') + '>' + esc(mesLabel(m)) + '</option>').join('') + '</select></label>' : '');
    if (!vis.length) {
      if (fs.length) return h + '<div class="empty"><p>No hay facturas con ese filtro.</p></div>';
      return h + '<section class="start"><div class="start-card"><h3>Registrar a mano</h3><p>Captura cliente, concepto y monto. Diecisiete calcula el depósito neto y cuánto apartar.</p><button class="btn primary" data-act="nuevaFactura">Registrar la primera</button></div>' +
        '<div class="start-card"><h3>Importar un XML</h3><p>Si ya timbraste en el portal del SAT, sube el XML: se llena solo, con las retenciones reales.</p><button class="btn" data-act="importXml">Importar XML</button></div></section>';
    }
    h += '<div class="list">' + vis.map((f) => {
      const e = estado(f), acts = (e.k === 'pendiente' ? '<button class="btn small dark" data-act="cobrar" data-id="' + esc(f.id) + '">Registrar cobro</button>' : '') +
        (!f.uuid_cfdi && !f.cancelada ? '<button class="btn small" data-act="borrador" data-id="' + esc(f.id) + '">Borrador SAT</button>' : '');
      return '<div class="item ' + (f.cancelada ? 'cancelada ' : '') + (acts ? 'has-actions' : '') + '">' +
        itemBtn('editFactura', 'data-id="' + esc(f.id) + '"', esc(f.cliente_nombre), esc((f.folio ? '#' + f.folio + ' · ' : '') + fmtFecha(f.fecha) + (f.concepto ? ' · ' + f.concepto : '') + (f.uuid_cfdi ? ' · CFDI' : '')), esc(money(f.total)), chip(e)) +
        (acts ? '<div class="item-actions">' + acts + '</div>' : '') + '</div>';
    }).join('') + '</div>' +
      '<div class="totals"><div class="tot"><span>Honorarios (sin canceladas)</span><span class="num">' + esc(money(sum(vivas, 'subtotal'))) + '</span></div>' +
      '<div class="tot"><span>Depósito neto</span><span class="num">' + esc(money(sum(vivas, 'total'))) + '</span></div></div>';
    return h;
  }

  /** Qué hacer con una factura según Calc.avisoCfdi. */
  function textoCfdi(f, a) {
    return a.tipo === 'reexpedir'
      ? 'Es PUE y no te pagaron en ' + esc(mesLabel(mesDe(f.fecha)).split(' de ')[0]) + '. Cancélala en el SAT y emite otra como PPD con forma de pago 99, relacionada como sustitución. Después márcala aquí como cancelada e importa la nueva.'
      : 'Es PPD y ya te pagaron. Emite el complemento de pago en el SAT a más tardar el ' + esc(fechaLarga(a.limite)) + '.';
  }

  // ---------------------------------------------------------------- Declaración
  function mesesDisponibles() {
    const hoyMes = todayStr().slice(0, 7);
    const set = new Set([hoyMes, prevMes(hoyMes)]);
    S().facturas.forEach((f) => { if (f.fecha_cobro) set.add(mesDe(f.fecha_cobro)); });
    S().meses.forEach((m) => set.add(m.mes));
    return [...set].sort().reverse();
  }

  function textoDeclaracion(d) {
    const lim = limite17(d.mes);
    return ['Declaración de ' + mesLabel(d.mes) + ' (RESICO)',
      'Ingresos cobrados sin IVA: ' + money(d.ingresos),
      'Tasa de ISR: ' + d.tasa + ' % → ISR causado ' + money(d.isrCausado),
      'ISR retenido por tus clientes: ' + money(d.retIsr),
      d.isrFavor > 0 ? 'ISR a favor: ' + money(d.isrFavor) : 'ISR a pagar: ' + money(d.isrPagar),
      'IVA cobrado: ' + money(d.ivaCobrado) + ' | IVA retenido: ' + money(d.retIva) + (d.iva7 ? ' | Opción del 7 %: ' + money(d.ivaCausado) : ' | IVA acreditable: ' + money(d.ivaAcreditable)),
      d.ivaFavor > 0 ? 'IVA a favor: ' + money(d.ivaFavor) : 'IVA a pagar: ' + money(d.ivaPagar),
      'TOTAL A PAGAR: ' + money(d.totalPagar),
      'Fecha límite: ' + fechaLarga(lim.fecha)].join('\n');
  }

  /** Si hay gastos con factura capturados en Dinero, ofrece usar su IVA (nunca lo cambia solo). */
  function vIvaGastos(mes, md) {
    const v = Finanzas.ivaGastos(mes, S().fin); if (!v || v === (Number(md.iva_acreditable) || 0)) return '';
    return '<div class="line sub"><span>Tus gastos con factura suman ' + esc(money(v)) + ' de IVA</span><button class="btn small" data-act="usarIva">Usar</button></div>';
  }

  function vDeclaracion() {
    const c = cfg(), fs = S().facturas, lista = mesesDisponibles(), hoyMes = todayStr().slice(0, 7);
    if (!ui.mes || !lista.includes(ui.mes)) ui.mes = lista.find((m) => m <= hoyMes && fs.some((f) => !f.cancelada && f.fecha_cobro && mesDe(f.fecha_cobro) === m)) || hoyMes;
    const mes = ui.mes, md = Store.getMes(mes);
    const d = declaracion(mes, fs, c, { ivaAcreditable: md.iva_acreditable });
    const lim = limite17(mes);
    const cumplimiento = '<section class="panel"><h3>Cumplimiento</h3>' +
      '<label class="check"><input type="checkbox" data-chg="declarada"' + (md.declarada ? ' checked' : '') + '><span>Ya presenté esta declaración</span></label>' +
      (md.declarada ? '<label class="field"><span>Fecha de presentación</span><input type="date" data-chg="fpres" value="' + esc(md.fecha_presentacion || '') + '"></label>' +
        '<h3>Pago</h3><div class="grid2"><label class="field"><span>Fecha de pago</span><input type="date" id="pg-fecha" value="' + esc(md.fecha_pago || todayStr()) + '"></label>' +
        '<label class="field"><span>Monto pagado</span><input class="num" type="number" min="0" step="0.01" id="pg-monto" value="' + esc(String(md.monto_pagado != null ? md.monto_pagado : d.totalPagar.toFixed(2))) + '"></label></div>' +
        '<label class="field"><span>Número de operación (opcional)</span><input id="pg-op" value="' + esc(md.num_operacion || '') + '"></label>' +
        '<div class="row"><button class="btn primary" data-act="guardarPago">' + (md.fecha_pago ? 'Actualizar pago' : 'Guardar pago') + '</button>' +
        (md.fecha_pago ? '<button class="btn" data-act="quitarPago">Quitar pago</button>' : '') + '</div>' : '') + '</section>';
    const hist = S().meses.filter((m) => m.declarada).sort((a, b) => (a.mes < b.mes ? 1 : -1)).slice(0, 12);
    const historial = '<section class="panel"><h3>Historial</h3>' + (hist.length ? '<div class="list">' + hist.map((m) =>
      '<div class="item"><div class="item-main item-static"><span class="t1">' + esc(mesLabel(m.mes)) + '</span><span class="t2">' +
      (m.fecha_pago ? 'Pagada ' + esc(fmtFecha(m.fecha_pago)) : 'Presentada ' + esc(fmtFecha(m.fecha_presentacion))) + '</span></div>' +
      (m.monto_pagado != null ? '<span class="num">' + esc(money(m.monto_pagado)) + '</span>' : '') +
      '<button class="btn small" data-act="irMes" data-mes="' + esc(m.mes) + '">Abrir</button></div>').join('') + '</div>'
      : '<p class="hint">Aquí verás las declaraciones que marques como presentadas.</p>') + '</section>';
    let h = '<section class="panel"><header><h2>Declaración mensual</h2><label class="field"><span>Mes de cobros</span><select data-chg="mes">' +
      lista.map((m) => '<option value="' + m + '"' + (m === mes ? ' selected' : '') + '>' + esc(mesLabel(m)) + '</option>').join('') + '</select></label></header>' +
      '<div class="row"><span>Se presenta a más tardar el <strong>' + esc(fechaLarga(lim.fecha)) + '</strong></span>' + plazoChip(mes) + '</div>' +
      (lim.movida ? '<p class="hint">El 17 cae en fin de semana, así que se recorre al lunes. Si además es día inhábil, pasa al siguiente día hábil.</p>' : '');
    if (d.sinCobros) h += '<div class="callout warn">No registraste cobros en este mes. Si sigues dado de alta, presenta la declaración en ceros o suspende actividades en el SAT.</div>';

    if (!d.sinCobros) {
      h += '<div class="list">' + d.cobradas.map((f) => '<div class="item"><div class="item-main item-static"><span class="t1">' + esc(f.cliente_nombre) + '</span><span class="t2">Cobro ' + esc(fmtFecha(f.fecha_cobro)) + (f.folio ? ' · #' + esc(f.folio) : '') + ' · IVA ' + esc(money(f.iva)) + ' · ret. ' + esc(money(f.ret_isr + f.ret_iva)) + '</span><span class="side"><span class="amt num">' + esc(money(f.subtotal)) + '</span><span class="hint">sin IVA</span></span></div></div>').join('') + '</div>';
    }
    const line = (t, v, cls) => '<div class="line ' + (cls || '') + '"><span>' + t + '</span><span class="num">' + v + '</span></div>';
    h += '<div class="grid2"><div><h3>ISR (RESICO)</h3><div class="calc">' +
      line('Ingresos cobrados, sin IVA', money(d.ingresos)) +
      line('Tasa según tu ingreso del mes', d.tasa + ' %', 'sub') +
      line('ISR causado', money(d.isrCausado)) +
      line('Menos: ISR que te retuvieron', '− ' + money(d.retIsr)) +
      line(d.isrFavor > 0 ? 'ISR a favor' : 'ISR a pagar', money(d.isrFavor > 0 ? d.isrFavor : d.isrPagar), 'total') + '</div></div>' +
      '<div><h3>IVA</h3><div class="calc">' +
      line('IVA de lo cobrado', money(d.ivaCobrado)) +
      (d.iva7 ? line('Opción del 7 % sobre ' + money(d.base7), money(d.ivaCausado)) : '') +
      line('Menos: IVA que te retuvieron', '− ' + money(d.retIva)) +
      (d.iva7 ? '' :
      '<div class="line"><label for="ivaAcred">Menos: IVA acreditable de tus gastos</label><input id="ivaAcred" class="num" style="max-width:130px;text-align:right" type="number" min="0" step="0.01" value="' + (Number(md.iva_acreditable) || 0) + '" data-chg="ivaAcred"></div>' + vIvaGastos(mes, md)) +
      line(d.ivaFavor > 0 ? 'IVA a favor' : 'IVA a pagar', money(d.ivaFavor > 0 ? d.ivaFavor : d.ivaPagar), 'total') + '</div></div></div>' +
      '<div class="tile"><span class="lbl">Total a pagar al SAT por ' + esc(mesLabel(mes)) + '</span><span class="big num">' + money(d.totalPagar) + '</span></div>' +
      '<div class="row"><button class="btn" data-act="copiarDecl" data-mes="' + mes + '">Copiar resumen</button>' +
      '<button class="btn" data-act="ics">Agregar recordatorio al calendario</button></div>' + cumplimiento;
    if (d.isrFavor > 0) h += '<div class="callout">Te retuvieron más ISR del que causaste. Puedes pedir la devolución al mes siguiente, o juntar todo lo del año y pedirlo desde el 17 de enero (regla 3.13.33).</div>';
    if (d.iva7) h += '<div class="callout">Usas la opción del 7 % de IVA en ' + esc(mes.slice(0, 4)) + ', así que el IVA de tus gastos no se resta.' + (d.ivaExcedente ? ' Te retuvieron ' + esc(money(d.ivaExcedente)) + ' más que el 7 %; la ley no dice si se recupera, pregúntalo a un contador.' : '') + '</div></section>';
    else h += '<div class="callout warn">IVA acreditable: solo cuenta el IVA de gastos de tu actividad con factura (CFDI) y que sí pagaste. Si tienes dudas, pregunta a un contador. Con RESICO no hay deducciones para el ISR.</div></section>';

    h += '<section class="panel"><h3>Cómo presentarla en el portal del SAT</h3><ol class="steps">' +
      '<li>Entra con tu RFC y contraseña al portal del SAT, sección Declaraciones.</li>' +
      '<li>Elige el pago provisional mensual de ISR de RESICO. El SAT precarga tus facturas emitidas: compara sus ingresos con la columna “Honorario” de arriba.</li>' +
      (mes.slice(0, 4) === '2027' ? '<li>Al entrar a la de ISR, el SAT pregunta “¿Deseas aplicar la opción de declarar el IVA al 7%?”. ' + (d.iva7 ? 'Elige <strong>SI</strong>: el IVA va en esa misma declaración.' : 'Decide antes de contestar: si eliges SI, no puedes cambiar en todo el año.') + '</li>' : '') +
      (d.iva7 ? '' : '<li>Presenta también la declaración de IVA del mismo mes.</li>') +
      '<li>Si sale cantidad a pagar, el portal te da una línea de captura para pagar en banca en línea. Guarda el acuse.</li>' +
      '<li>Regresa aquí, marca la declaración como presentada y registra tu pago.</li></ol>' +
      (mes.slice(0, 4) === '2027' ? '<p class="hint">En 2027 también puedes declarar el ISR cada trimestre (regla 3.13.35), pero el IVA sigue siendo mensual. Esta app calcula mes por mes.</p>' : '') +
      '<p class="hint">Los nombres exactos del menú cambian de vez en cuando. Esta herramienta es un apoyo de control, no una asesoría fiscal.</p></section>';
    h += historial;
    h += vIva7();
    h += vAnual();
    return h;
  }


  // ---------------------------------------------------------------- IVA opcional del 7 % (solo 2027)
  function vIva7() {
    const hoy = todayStr(); if (hoy < '2026-12-01' || hoy > '2027-12-31') return '';
    const r = Anual.comparaIva7(S().facturas, S().meses, cfg()); if (!r) return '';
    const dif = r.diferencia, cuando = r.ejemplo ? 'Con una factura como la última que registraste' : 'Con lo que llevas cobrado en 2027 (' + r.meses + (r.meses === 1 ? ' mes' : ' meses') + ')';
    return '<section class="panel" id="iva7"><header><h2>IVA opcional del 7 % en 2027</h2></header>' +
      '<label class="check"><input type="checkbox" data-chg="iva7"' + (cfg().iva7 === '2027' ? ' checked' : '') + '><span>Ya elegí el 7 % en mi declaración del SAT de 2027</span></label>' +
      '<p>' + cuando + ', ' + (dif > 0 ? 'pagarías <strong>' + esc(money(dif)) + ' menos</strong> de IVA con la opción nueva.' : dif < 0 ? 'pagarías <strong>' + esc(money(-dif)) + ' más</strong> con la opción nueva.' : 'pagarías lo mismo con las dos formas.') + '</p>' +
      '<div class="calc"><div class="line"><span>IVA normal (16 % menos retenido y gastos)</span><span class="num">' + esc(money(r.normal)) + '</span></div>' +
      '<div class="line"><span>Opción del 7 % (menos retenido, sin restar gastos)</span><span class="num">' + esc(money(r.opcion)) + '</span></div></div>' +
      (r.excedente ? '<p class="hint">Te retienen ' + esc(money(r.excedente)) + ' más que el 7 %. La ley no dice si ese excedente se recupera: pregúntalo antes de elegir.</p>' : '') +
      (r.ejemplo ? '<p class="hint">El ejemplo no incluye IVA de tus gastos. Si tienes gastos con IVA, la ventaja baja.</p>' : '') +
      '<details><summary>Qué debes saber antes de elegir</summary><ul><li>Tus facturas no cambian: sigues cobrando el IVA del 16 %.</li><li>Se elige en la primera declaración de ISR del año, contestando SI a la pregunta del 7 %. No puedes cambiar durante 2027.</li><li>La Ley de Ingresos pide además un aviso dentro de los 30 días siguientes a tu primer cobro del año, y la regla no aclara si la declaración lo sustituye. Pregúntalo a tu contador y guarda el acuse.</li><li>Fundamento: Ley de Ingresos de la Federación 2027, artículo 25, fracción XVIII, y Resolución Miscelánea Fiscal 2027, reglas 3.13.38 y 3.13.39.</li></ul></details>' +
      '<p class="hint">Marca la casilla solo cuando ya lo hayas elegido en el SAT: cambia el cálculo de tus declaraciones de 2027 en la app.</p></section>';
  }

  // ---------------------------------------------------------------- Resumen del año
  function vAnual() {
    const fs = S().facturas, lista = Anual.anios(fs, todayStr());
    if (!ui.anio || !lista.includes(ui.anio)) ui.anio = lista[0];
    const r = Anual.resumen(ui.anio, fs, S().meses, cfg());
    const est = { pendiente: 'Sin presentar', presentada: 'Presentada', pagada: 'Pagada' };
    const cel = (v) => '<td class="num">' + (v ? esc(money(v)) : '—') + '</td>';
    const filas = r.filas.map((f) => '<tr' + (f.cobros ? '' : ' class="vacio"') + '><th scope="row">' + esc(mesLabel(f.mes).split(' ')[0]) + '</th><td class="num">' + (f.cobros || '—') + '</td>' +
      cel(f.ingresos) + cel(f.ivaCobrado) + cel(f.retIsr) + cel(f.retIva) + cel(f.ivaAcreditable) + cel(f.isrPagar) + cel(f.ivaPagar) + '<td>' + (f.cobros || f.estado !== 'pendiente' ? est[f.estado] : '—') + '</td></tr>').join('');
    const t = r.tot;
    return '<section class="panel anual" id="anual"><header><h2>Resumen del año</h2><label class="field no-print"><span>Año</span><select data-chg="anio">' +
      lista.map((a) => '<option value="' + a + '"' + (a === ui.anio ? ' selected' : '') + '>' + a + '</option>').join('') + '</select></label></header>' +
      '<p class="muted">Lo cobrado, el IVA y las retenciones de cada mes de ' + esc(ui.anio) + '. Es lo que suele pedir tu contador. En RESICO tus pagos mensuales son definitivos y no presentas anual por estos ingresos (regla 3.13.7); si además tienes sueldo u otros ingresos, revísalo aparte.</p>' +
      ((S().settings.nombre || S().settings.rfc) ? '<p class="solo-print">' + esc([S().settings.nombre, S().settings.rfc].filter(Boolean).join(' · ')) + '</p>' : '') +
      (r.hayCobros ? '<div class="tabla-wrap" role="region" aria-label="Resumen mensual de ' + esc(ui.anio) + '" tabindex="0"><table class="tabla-anual"><thead><tr><th scope="col">Mes</th><th scope="col" class="num">Cobros</th><th scope="col" class="num">Ingresos sin IVA</th><th scope="col" class="num">IVA cobrado</th><th scope="col" class="num">ISR retenido</th><th scope="col" class="num">IVA retenido</th><th scope="col" class="num">IVA acreditable</th><th scope="col" class="num">ISR a pagar</th><th scope="col" class="num">IVA a pagar</th><th scope="col">Declaración</th></tr></thead><tbody>' + filas +
        '</tbody><tfoot><tr><th scope="row">Total ' + esc(ui.anio) + '</th><td class="num">' + t.cobros + '</td>' + cel(t.ingresos) + cel(t.ivaCobrado) + cel(t.retIsr) + cel(t.retIva) + cel(t.ivaAcreditable) + cel(t.isrPagar) + cel(t.ivaPagar) + '<td></td></tr></tfoot></table></div>' +
        (t.isrFavor ? '<p class="hint">Llevas ' + esc(money(t.isrFavor)) + ' de ISR a favor en ' + esc(ui.anio) + '. Puedes pedir la devolución de todo junto desde el 17 de enero de ' + (Number(ui.anio) + 1) + ' (regla 3.13.33).</p>' : '') +
        (t.porCobrar ? '<p class="hint">Además tienes ' + esc(money(t.porCobrar)) + ' facturados en ' + esc(ui.anio) + ' que todavía no cobras. No cuentan para impuestos hasta que los cobres.</p>' : '') +
        '<div class="row no-print"><button class="btn" data-act="anualCsv">Descargar CSV</button><button class="btn" data-act="anualPrint">Imprimir o guardar PDF</button></div>'
        : '<div class="empty"><p>No hay cobros registrados en ' + esc(ui.anio) + '. Cuando registres cobros, aquí verás el año completo.</p></div>') + '</section>';
  }

  // ---------------------------------------------------------------- Borrador SAT
  const FORMAS = { '01': 'Efectivo', '03': 'Transferencia electrónica de fondos', '04': 'Tarjeta de crédito', '28': 'Tarjeta de débito', '99': 'Por definir' };
  const METODOS = { PUE: 'Pago en una sola exhibición', PPD: 'Pago en parcialidades o diferido' };

  function vBorrador() {
    const c = cfg(), st = S().settings;
    const candidatas = facs().filter((f) => !f.uuid_cfdi && !f.cancelada);
    if (!candidatas.length) {
      return '<section class="panel"><h2>Borrador para el facturador del SAT</h2><div class="empty"><p>No tienes facturas por timbrar. Registra una en Facturas y vuelve aquí.</p><button class="btn primary" data-act="nuevaFactura">Nueva factura</button></div>' + notaSat() + '</section>';
    }
    if (!ui.borr || !candidatas.some((f) => f.id === ui.borr)) ui.borr = candidatas[0].id;
    const f = candidatas.find((x) => x.id === ui.borr), cl = cliById(f.cliente_id) || {};
    const sat = f.sat || {};
    const L = [];
    const grupo = (t) => { L.push('', t.toUpperCase()); return '<h3 class="sheetgroup">' + esc(t) + '</h3>'; };
    const row = (k, v, copiar) => (L.push(k + ': ' + (v == null ? '' : v)), '') + '<div class="sheetrow"><span class="k">' + esc(k) + '</span><span class="v">' + (v === '' || v == null ? '<span class="muted">(falta)</span>' : esc(v)) + '</span>' +
      (copiar !== false && v !== '' && v != null ? '<button class="btn small" data-act="copy" data-v="' + esc(v) + '">Copiar</button>' : '<span></span>') + '</div>';
    const tasa = (p) => (p / 100).toFixed(6);
    const forma = sat.formaPago || '03', metodo = sat.metodoPago || 'PUE';
    let h = '<section class="panel"><header><h2>Borrador para el facturador del SAT</h2><label class="field"><span>Factura</span><select data-chg="borr">' +
      candidatas.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === f.id ? ' selected' : '') + '>' + esc((x.folio || 's/f') + ' · ' + x.cliente_nombre + ' · ' + money(x.subtotal)) + '</option>').join('') + '</select></label><button class="btn" data-act="copy" data-v="%%TODO%%">Copiar todo</button></header>' +
      notaSat();
    if (!cl.cp || !cl.regimen || !cl.rfc) h += '<div class="callout warn">Al cliente le faltan datos fiscales (RFC, C.P. o régimen). Pídelos a quien te paga, que salen de su constancia, y complétalos en Ajustes.</div>';
    h += '<div class="sheet-cols"><div class="sheet-group">' + grupo('Receptor (tu cliente)') +
      row('RFC', cl.rfc || f.cliente_rfc) + row('Nombre o razón social', cl.nombre || f.cliente_nombre) + row('Código postal fiscal', cl.cp) + row('Régimen fiscal del receptor', cl.regimen) + row('Uso del CFDI', cl.uso_cfdi) +
      '</div><div class="sheet-group">' + grupo('Comprobante') +
      row('Tipo de comprobante', 'Ingreso (I)', false) + row('Moneda', 'MXN', false) + row('Forma de pago', forma + ' ' + FORMAS[forma], false) + row('Método de pago', metodo + ' ' + METODOS[metodo], false) +
      row('Lugar de expedición (tu C.P.)', st.cp) + row('Folio interno', f.folio) +
      '</div><div class="sheet-group">' + grupo('Concepto') +
      row('Descripción', f.concepto) + row('Clave de producto o servicio', sat.claveProd) + row('Clave de unidad', sat.claveUnidad || 'E48') + row('Cantidad', '1', false) +
      row('Valor unitario', f.subtotal.toFixed(2)) + row('Objeto de impuesto', '02 Sí objeto de impuesto', false) +
      '</div><div class="sheet-group">' + grupo('Impuestos del concepto') +
      row('IVA trasladado, tasa ' + tasa(c.iva), f.iva.toFixed(2)) +
      (f.ret_isr_on ? row('Retención de ISR, tasa ' + tasa(c.retIsr), f.ret_isr.toFixed(2)) : '') +
      (f.ret_iva_on ? row('Retención de IVA, tasa ' + tasa(c.retIva), f.ret_iva.toFixed(2)) : '') +
      '</div><div class="sheet-group">' + grupo('Totales que debe mostrar') +
      row('Subtotal', f.subtotal.toFixed(2)) + row('Total (lo que te depositan)', f.total.toFixed(2)) +
      '</div></div><div class="row"><button class="btn" data-act="editFactura" data-id="' + esc(f.id) + '">Editar datos</button><button class="btn primary" data-act="importXml">Ya la timbré: importar el XML</button></div>';
    h += '<div class="callout">' + (metodo === 'PPD' ? 'Con PPD usa forma de pago 99. Cuando te paguen, emite el complemento de pago a más tardar el día 5 del mes siguiente.' : 'PUE es solo si te pagan completo antes de que termine el mes en que facturas. Si tu cliente suele tardar más, usa PPD.') + '</div>';
    h += '</section>';
    return h.replace('%%TODO%%', () => esc(L.join('\n').trim()));
  }
  function notaSat() {
    return '<div class="callout">El facturador gratuito del SAT no tiene conexión para apps. Hazlo así: copia estos datos al facturador, timbra, descarga el XML y súbelo aquí con “Importar XML”. Así tus montos quedan exactos y la factura queda ligada a su folio fiscal.</div>';
  }

  // ---------------------------------------------------------------- Clientes
  function vClientes() {
    const cl = clis();
    let h = '<div class="sec-h"><h2>Clientes</h2><div class="row"><a class="btn small" href="#facturas">Facturas</a><button class="btn primary" data-act="nuevoCliente">Nuevo cliente</button></div></div>';
    if (!cl.length) return h + '<section class="start"><div class="start-card"><h3>Agrega a quien te paga</h3><p>Una empresa, escuela u organismo. Con su cliente guardado, cada factura se llena en segundos.</p><button class="btn primary" data-act="nuevoCliente">Agregar mi primer cliente</button></div>' +
      '<div class="start-card"><h3>Qué datos necesitas</h3><p>Todos salen de su constancia de situación fiscal.</p><ul class="need"><li>RFC</li><li>Código postal</li><li>Régimen fiscal</li><li>Si te retiene ISR</li><li>Si también te retiene IVA</li></ul></div></section>';
    return h + '<div class="list">' + cl.map((x) => '<div class="item">' + itemBtn('editCliente', 'data-id="' + esc(x.id) + '"', esc(x.nombre), esc([x.rfc, x.cp, [x.ret_isr ? 'retiene ISR' : '', x.ret_iva ? 'retiene IVA' : ''].filter(Boolean).join(' + ')].filter(Boolean).join(' · ')), '', '') + '</div>').join('') + '</div>';
  }

  // ---------------------------------------------------------------- Ajustes
  function vAjustes() {
    const st = S().settings, c = cfg();
    const t = c.tabla;
    const remoto = Store.mode === 'remote', mail = Store.user && Store.user.email;
    let h = '<section class="panel"><header><h2>Cuenta</h2></header>' +
      (remoto ? '<p class="muted">Sesión iniciada como <strong>' + esc(mail || '') + '</strong>.</p><div class="row"><button class="btn" data-act="logout">Cerrar sesión</button><a class="btn" href="../privacidad/" target="_blank" rel="noopener">Aviso de privacidad</a></div>'
        : '<p class="muted">Estás viendo datos de ejemplo. Nada se guarda.</p><div class="row"><button class="btn primary" data-act="salirDemo">Crear cuenta o entrar</button><a class="btn" href="../privacidad/" target="_blank" rel="noopener">Aviso de privacidad</a></div>') + '</section>';
    h += '<section class="panel"><header><h2>Tus datos</h2></header><form id="f-ajustes" class="grid2">' +
      '<label class="field"><span>Nombre</span><input id="s-nombre" value="' + esc(st.nombre) + '" autocomplete="name"></label>' +
      '<label class="field"><span>Tu RFC</span><input id="s-rfc" value="' + esc(st.rfc) + '" autocapitalize="characters" maxlength="13"></label>' +
      '<label class="field"><span>Tu C.P. fiscal (lugar de expedición)</span><input id="s-cp" value="' + esc(st.cp) + '" inputmode="numeric" maxlength="5"></label>' +
      '<label class="field"><span>Tope anual de RESICO ($)</span><input id="s-limite" type="number" step="1" value="' + Calc.topeAnual(c, todayStr().slice(0, 4)) + '"></label>' +
      '<label class="field"><span>IVA (%)</span><input id="s-iva" type="number" step="0.01" value="' + c.iva + '"></label>' +
      '<label class="field"><span>Retención de ISR de personas morales (%)</span><input id="s-retisr" type="number" step="0.0001" value="' + c.retIsr + '"></label>' +
      '<label class="field"><span>Retención de IVA, % sobre el honorario</span><input id="s-retiva" type="number" step="0.0001" value="' + c.retIva + '"></label></form>' +
      '<div><h3>Tabla mensual de ISR RESICO</h3><p class="hint">Ingreso mensual cobrado hasta… y tasa. Cámbiala si el SAT la actualiza.</p>' +
      '<div class="grid2">' + t.map((r, i) => '<div class="row"><label class="field" style="flex:2"><span>Hasta ($)</span><input id="t-h-' + i + '" type="number" step="0.01" value="' + r[0] + '"></label><label class="field" style="flex:1"><span>Tasa (%)</span><input id="t-p-' + i + '" type="number" step="0.01" value="' + r[1] + '"></label></div>').join('') + '</div></div>' +
      '<div class="row"><button class="btn primary" data-act="saveAjustes">Guardar ajustes</button><button class="btn" data-act="resetTasas">Restablecer tasas RESICO</button></div></section>';


    const tema = (root.Tema && root.Tema.get()) || 'auto';
    h += '<section class="panel"><header><h2>Apariencia</h2></header><p class="muted">Elige cómo se ve la app en este dispositivo.</p><div class="chips seg" role="group" aria-label="Tema">' +
      [['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']].map(([v, t]) => '<button class="fchip" data-act="tema" data-v="' + v + '" aria-pressed="' + (v === tema) + '">' + t + '</button>').join('') + '</div></section>';
    h += '<section class="panel"><header><h2>Respaldo</h2></header><p class="muted">El plan gratis de Supabase no hace respaldos por ti. Exporta tus datos después de cada declaración. Las fotos de tus tickets no van en el respaldo: descárgalas desde cada gasto.</p>' +
      '<div class="row"><button class="btn" data-act="csv">Exportar facturas (CSV)</button><button class="btn" data-act="json">Respaldo completo (JSON)</button><button class="btn" data-act="restaurar">Restaurar respaldo</button>' +
      '</div></section>';
    if (Store.mode === 'remote') h += '<section class="panel"><header><h2>Borrar mi cuenta</h2></header><p class="muted">Elimina tu cuenta y todos tus datos de forma permanente.</p>' +
      '<div class="row"><button class="btn danger" data-act="borrarCuenta">Borrar mi cuenta</button></div></section>';
    return h;
  }

  root.App = { ui, esc, money, todayStr, fmtFecha, S, cfg, facs, clis, cliById, estado, textoDeclaracion, vResumen, vFacturas, vDeclaracion, vBorrador, vClientes, vAjustes, FORMAS, METODOS, sum, mesesDisponibles };
})(typeof self !== 'undefined' ? self : this);
