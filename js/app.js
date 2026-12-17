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

  const ui = { tab: 'resumen', mes: null, fMes: '', fEstado: '', borr: null };

  function estado(f) {
    if (f.cancelada) return { txt: 'Cancelada', cls: 'off', k: 'cancelada' };
    if (f.fecha_cobro) return { txt: 'Cobrada', cls: 'good', k: 'cobrada' };
    const d = diasEntre(f.fecha, todayStr());
    return { txt: d > 0 ? 'Pendiente · ' + d + ' d' : 'Pendiente', cls: d > 45 ? 'bad' : 'warn', k: 'pendiente' };
  }
  const chip = (e) => '<span class="chip ' + e.cls + '">' + esc(e.txt) + '</span>';

  function plazoChip(mes) {
    const lim = limite17(mes);
    const d = diasEntre(todayStr(), lim.fecha);
    if (d < 0) return '<span class="chip bad">Venció hace ' + (-d) + ' d</span>';
    if (d === 0) return '<span class="chip bad">Vence hoy</span>';
    return '<span class="chip ' + (d <= 5 ? 'warn' : 'off') + '">Faltan ' + d + ' d</span>';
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
  function vResumen() {
    const c = cfg(), hoy = todayStr(), mes = hoy.slice(0, 7), anio = hoy.slice(0, 4), fs = facs();
    const st = S().settings;
    if (!fs.length) {
      const ok1 = !!(st.rfc && st.cp), ok2 = S().clientes.length > 0;
      const li = (ok, txt) => '<li><span class="dot ' + (ok ? 'done' : '') + '">' + (ok ? '✓' : '') + '</span><span>' + txt + '</span></li>';
      return '<section class="panel"><h2>Empieza aquí</h2><p class="muted">Todavía no hay facturas. Tres pasos y ya llevas tu control.</p>' +
        '<ul class="checklist">' +
        li(ok1, 'Completa tu RFC y C.P. en <a href="#ajustes">Ajustes</a>') +
        li(ok2, 'Agrega a quien te paga en <a href="#ajustes">Ajustes</a> (cliente)') +
        li(false, 'Registra tu primera factura en <a href="#facturas">Facturas</a>') + '</ul>' +
        '<div class="row"><button class="btn primary" data-act="nuevaFactura">Nueva factura</button></div></section>';
    }
    const dec = declaracion(mes, fs, c, { ivaAcreditable: Store.getMes(mes).iva_acreditable });
    const pend = fs.filter((f) => !f.cancelada && !f.fecha_cobro);
    const cobAnio = sum(fs.filter((f) => !f.cancelada && f.fecha_cobro && f.fecha_cobro.slice(0, 4) === anio), 'subtotal');
    const pct = Math.min(100, (cobAnio / c.limite) * 100);
    const pendMeses = mesesPendientes();

    const tiles = '<div class="tiles">' +
      '<div class="tile"><span class="lbl">Cobrado en ' + esc(mesLabel(mes)) + '</span><span class="big num">' + money(dec.ingresos) + '</span><span class="sub">Honorarios sin IVA · ' + dec.cobradas.length + ' cobro(s)</span></div>' +
      '<div class="tile"><span class="lbl">Por cobrar</span><span class="big num">' + money(sum(pend, 'total')) + '</span><span class="sub">' + pend.length + ' factura(s) pendiente(s), depósito neto</span></div>' +
      '<div class="tile"><span class="lbl">Para apartar este mes</span><span class="big num">' + money(dec.totalPagar) + '</span><span class="sub">ISR ' + money(dec.isrPagar) + ' + IVA ' + money(dec.ivaPagar) + ' (estimado)</span></div>' +
      '<div class="tile"><span class="lbl">Tope anual de RESICO ' + esc(anio) + '</span><span class="big num">' + pct.toFixed(1) + ' %</span>' +
      '<div class="bar-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct.toFixed(1) + '"><div class="bar-fill" style="width:' + pct.toFixed(1) + '%"></div></div>' +
      '<span class="sub">' + money(cobAnio) + ' de ' + money(c.limite) + '</span></div></div>';

    let decl = '<section class="panel"><header><h3>Declaraciones por presentar</h3></header>';
    if (!pendMeses.length) decl += '<p class="muted">Estás al corriente. La declaración de ' + esc(mesLabel(mes)) + ' se presenta hasta el ' + esc(fechaLarga(limite17(mes).fecha)) + '.</p>';
    else {
      decl += '<div class="scroll"><table><thead><tr><th>Mes</th><th>Fecha límite</th><th class="num">A pagar</th><th></th></tr></thead><tbody>';
      pendMeses.forEach((m) => {
        const d = declaracion(m, fs, c, { ivaAcreditable: Store.getMes(m).iva_acreditable });
        decl += '<tr><td>' + esc(mesLabel(m)) + (d.sinCobros ? '<br><span class="hint">Sin cobros: presenta en ceros o suspende actividades</span>' : '') + '</td>' +
          '<td>' + esc(fmtFecha(limite17(m).fecha)) + ' ' + plazoChip(m) + '</td><td class="num">' + money(d.totalPagar) + '</td>' +
          '<td><button class="btn small" data-act="abrirMes" data-mes="' + m + '">Abrir</button></td></tr>';
      });
      decl += '</tbody></table></div>';
    }
    decl += '</section>';

    let porCobrar = '';
    if (pend.length) {
      porCobrar = '<section class="panel"><header><h3>Por cobrar</h3><a href="#facturas">Ver todas</a></header><div class="scroll"><table><tbody>' +
        pend.slice(0, 5).map((f) => '<tr><td>' + esc(f.folio || '—') + '</td><td>' + esc(f.cliente_nombre) + '<br><span class="hint">' + esc(fmtFecha(f.fecha)) + '</span></td><td class="num">' + money(f.total) + '</td><td>' + chip(estado(f)) + '</td>' +
          '<td><button class="btn small" data-act="cobrar" data-id="' + esc(f.id) + '">Registrar cobro</button></td></tr>').join('') + '</tbody></table></div></section>';
    }
    return tiles + decl + porCobrar;
  }

  // ---------------------------------------------------------------- Facturas
  function vFacturas() {
    const fs = facs();
    const meses = [...new Set(fs.map((f) => mesDe(f.fecha)))].sort().reverse();
    const vis = fs.filter((f) => (!ui.fMes || mesDe(f.fecha) === ui.fMes) && (!ui.fEstado || estado(f).k === ui.fEstado));
    const vivas = vis.filter((f) => !f.cancelada);
    let h = '<section class="panel"><header><h2>Facturas</h2><div class="row">' +
      '<button class="btn primary" data-act="nuevaFactura">Nueva factura</button>' +
      '<button class="btn" data-act="importXml">Importar XML</button>' +
      '<button class="btn" data-act="csv">Exportar CSV</button></div></header>' +
      '<div class="row"><label class="field"><span>Mes de emisión</span><select data-chg="fMes"><option value="">Todos</option>' +
      meses.map((m) => '<option value="' + m + '"' + (m === ui.fMes ? ' selected' : '') + '>' + esc(mesLabel(m)) + '</option>').join('') + '</select></label>' +
      '<label class="field"><span>Estado</span><select data-chg="fEstado">' +
      [['', 'Todos'], ['pendiente', 'Pendientes'], ['cobrada', 'Cobradas'], ['cancelada', 'Canceladas']].map(([v, t]) => '<option value="' + v + '"' + (v === ui.fEstado ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label></div>';
    if (!vis.length) {
      h += '<div class="empty"><p>' + (fs.length ? 'No hay facturas con ese filtro.' : 'Aún no registras facturas.') + '</p>' +
        (fs.length ? '' : '<button class="btn primary" data-act="nuevaFactura">Registrar la primera</button>') + '</div></section>';
      return h;
    }
    h += '<div class="scroll"><table><thead><tr><th>Folio</th><th>Emisión</th><th>Cliente y concepto</th><th class="num">Honorario</th><th class="num">Retenciones</th><th class="num">Depósito</th><th>Estado</th><th></th></tr></thead><tbody>';
    vis.forEach((f) => {
      const e = estado(f);
      h += '<tr class="' + (f.cancelada ? 'cancelada' : '') + '"><td>' + esc(f.folio || '—') + (f.uuid_cfdi ? '<br><span class="chip good" title="Importada desde un XML timbrado">CFDI</span>' : '') + '</td>' +
        '<td class="num">' + esc(fmtFecha(f.fecha)) + '</td>' +
        '<td><strong>' + esc(f.cliente_nombre) + '</strong><br><span class="muted">' + esc(f.concepto) + '</span></td>' +
        '<td class="num">' + money(f.subtotal) + '</td><td class="num">' + money(f.ret_isr + f.ret_iva) + '</td><td class="num">' + money(f.total) + '</td>' +
        '<td>' + chip(e) + (f.fecha_cobro ? '<br><span class="hint">' + esc(fmtFecha(f.fecha_cobro)) + '</span>' : '') + '</td>' +
        '<td><div class="row">' +
        (e.k === 'pendiente' ? '<button class="btn small" data-act="cobrar" data-id="' + esc(f.id) + '">Cobro</button>' : '') +
        '<button class="btn small" data-act="editFactura" data-id="' + esc(f.id) + '">Editar</button>' +
        (!f.uuid_cfdi && !f.cancelada ? '<button class="btn small" data-act="borrador" data-id="' + esc(f.id) + '">Borrador SAT</button>' : '') +
        '</div></td></tr>';
    });
    h += '</tbody><tfoot><tr><td colspan="3">Total (sin canceladas)</td><td class="num">' + money(sum(vivas, 'subtotal')) + '</td><td class="num">' + money(sum(vivas, 'ret_isr') + sum(vivas, 'ret_iva')) + '</td><td class="num">' + money(sum(vivas, 'total')) + '</td><td colspan="2"></td></tr></tfoot></table></div></section>';
    return h;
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
      'IVA cobrado: ' + money(d.ivaCobrado) + ' | IVA retenido: ' + money(d.retIva) + ' | IVA acreditable: ' + money(d.ivaAcreditable),
      d.ivaFavor > 0 ? 'IVA a favor: ' + money(d.ivaFavor) : 'IVA a pagar: ' + money(d.ivaPagar),
      'TOTAL A PAGAR: ' + money(d.totalPagar),
      'Fecha límite: ' + fechaLarga(lim.fecha)].join('\n');
  }

  function vDeclaracion() {
    const c = cfg(), fs = S().facturas, lista = mesesDisponibles(), hoyMes = todayStr().slice(0, 7);
    if (!ui.mes || !lista.includes(ui.mes)) ui.mes = lista.find((m) => m <= hoyMes && fs.some((f) => !f.cancelada && f.fecha_cobro && mesDe(f.fecha_cobro) === m)) || hoyMes;
    const mes = ui.mes, md = Store.getMes(mes);
    const d = declaracion(mes, fs, c, { ivaAcreditable: md.iva_acreditable });
    const lim = limite17(mes);
    let h = '<section class="panel"><header><h2>Declaración mensual</h2><label class="field"><span>Mes de cobros</span><select data-chg="mes">' +
      lista.map((m) => '<option value="' + m + '"' + (m === mes ? ' selected' : '') + '>' + esc(mesLabel(m)) + '</option>').join('') + '</select></label></header>' +
      '<div class="row"><span>Se presenta a más tardar el <strong>' + esc(fechaLarga(lim.fecha)) + '</strong></span>' + plazoChip(mes) + '</div>' +
      (lim.movida ? '<p class="hint">El 17 cae en fin de semana, así que se recorre al lunes. Si además es día inhábil, pasa al siguiente día hábil.</p>' : '');
    if (d.sinCobros) h += '<div class="callout warn">No registraste cobros en este mes. Si sigues dado de alta, presenta la declaración en ceros o suspende actividades en el SAT.</div>';

    if (!d.sinCobros) {
      h += '<div class="scroll"><table><thead><tr><th>Cobro</th><th>Factura</th><th>Cliente</th><th class="num">Honorario</th><th class="num">IVA</th><th class="num">Retenciones</th></tr></thead><tbody>' +
        d.cobradas.map((f) => '<tr><td>' + esc(fmtFecha(f.fecha_cobro)) + '</td><td>' + esc(f.folio || '—') + '</td><td>' + esc(f.cliente_nombre) + '</td><td class="num">' + money(f.subtotal) + '</td><td class="num">' + money(f.iva) + '</td><td class="num">' + money(f.ret_isr + f.ret_iva) + '</td></tr>').join('') + '</tbody></table></div>';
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
      line('Menos: IVA que te retuvieron', '− ' + money(d.retIva)) +
      '<div class="line"><label for="ivaAcred">Menos: IVA acreditable de tus gastos</label><input id="ivaAcred" class="num" style="max-width:130px;text-align:right" type="number" min="0" step="0.01" value="' + (md.iva_acreditable || 0) + '" data-chg="ivaAcred"></div>' +
      line(d.ivaFavor > 0 ? 'IVA a favor' : 'IVA a pagar', money(d.ivaFavor > 0 ? d.ivaFavor : d.ivaPagar), 'total') + '</div></div></div>' +
      '<div class="tile"><span class="lbl">Total a pagar al SAT por ' + esc(mesLabel(mes)) + '</span><span class="big num">' + money(d.totalPagar) + '</span></div>' +
      '<label class="check"><input type="checkbox" data-chg="declarada"' + (md.declarada ? ' checked' : '') + '><span>Ya presenté y pagué esta declaración</span></label>' +
      '<div class="row"><button class="btn" data-act="copiarDecl" data-mes="' + mes + '">Copiar resumen</button></div>';
    if (d.isrFavor > 0) h += '<div class="callout">Te retuvieron más ISR del que causaste este mes. Ese saldo a favor se puede aplicar contra pagos siguientes; confirma en el portal cómo lo toma el SAT.</div>';
    h += '<div class="callout warn">IVA acreditable: solo cuenta el IVA de gastos de tu actividad con factura (CFDI) y que sí pagaste. Si tienes dudas, pregunta a un contador. Con RESICO no hay deducciones para el ISR.</div></section>';

    h += '<section class="panel"><h3>Cómo presentarla en el portal del SAT</h3><ol class="steps">' +
      '<li>Entra con tu RFC y contraseña al portal del SAT, sección Declaraciones.</li>' +
      '<li>Elige el pago provisional mensual de ISR de RESICO. El SAT precarga tus facturas emitidas: compara sus ingresos con la columna “Honorario” de arriba.</li>' +
      '<li>Presenta también la declaración de IVA del mismo mes.</li>' +
      '<li>Si sale cantidad a pagar, el portal te da una línea de captura para pagar en banca en línea. Guarda el acuse.</li>' +
      '<li>Regresa aquí y marca “Ya presenté y pagué”.</li></ol>' +
      '<p class="hint">Los nombres exactos del menú cambian de vez en cuando. Esta herramienta es un apoyo de control, no una asesoría fiscal.</p></section>';
    return h;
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
    const row = (k, v, copiar) => '<div class="sheetrow"><span class="k">' + esc(k) + '</span><span class="v">' + (v === '' || v == null ? '<span class="muted">(falta)</span>' : esc(v)) + '</span>' +
      (copiar !== false && v !== '' && v != null ? '<button class="btn small" data-act="copy" data-v="' + esc(v) + '">Copiar</button>' : '<span></span>') + '</div>';
    const tasa = (p) => (p / 100).toFixed(6);
    const forma = sat.formaPago || '03', metodo = sat.metodoPago || 'PUE';
    let h = '<section class="panel"><header><h2>Borrador para el facturador del SAT</h2><label class="field"><span>Factura</span><select data-chg="borr">' +
      candidatas.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === f.id ? ' selected' : '') + '>' + esc((x.folio || 's/f') + ' · ' + x.cliente_nombre + ' · ' + money(x.subtotal)) + '</option>').join('') + '</select></label></header>' +
      notaSat();
    if (!cl.cp || !cl.regimen || !cl.rfc) h += '<div class="callout warn">Al cliente le faltan datos fiscales (RFC, C.P. o régimen). Pídelos a quien te paga, que salen de su constancia, y complétalos en Ajustes.</div>';
    h += '<h3 class="sheetgroup">Receptor (tu cliente)</h3>' +
      row('RFC', cl.rfc || f.cliente_rfc) + row('Nombre o razón social', cl.nombre || f.cliente_nombre) + row('Código postal fiscal', cl.cp) + row('Régimen fiscal del receptor', cl.regimen) + row('Uso del CFDI', cl.uso_cfdi) +
      '<h3 class="sheetgroup">Comprobante</h3>' +
      row('Tipo de comprobante', 'Ingreso (I)', false) + row('Moneda', 'MXN', false) + row('Forma de pago', forma + ' ' + FORMAS[forma], false) + row('Método de pago', metodo + ' ' + METODOS[metodo], false) +
      row('Lugar de expedición (tu C.P.)', st.cp) + row('Folio interno', f.folio) +
      '<h3 class="sheetgroup">Concepto</h3>' +
      row('Descripción', f.concepto) + row('Clave de producto o servicio', sat.claveProd) + row('Clave de unidad', sat.claveUnidad || 'E48') + row('Cantidad', '1', false) +
      row('Valor unitario', f.subtotal.toFixed(2)) + row('Objeto de impuesto', '02 Sí objeto de impuesto', false) +
      '<h3 class="sheetgroup">Impuestos del concepto</h3>' +
      row('IVA trasladado, tasa ' + tasa(c.iva), f.iva.toFixed(2)) +
      (f.ret_isr_on ? row('Retención de ISR, tasa ' + tasa(c.retIsr), f.ret_isr.toFixed(2)) : '') +
      (f.ret_iva_on ? row('Retención de IVA, tasa ' + tasa(c.retIva), f.ret_iva.toFixed(2)) : '') +
      '<h3 class="sheetgroup">Totales que debe mostrar</h3>' +
      row('Subtotal', f.subtotal.toFixed(2)) + row('Total (lo que te depositan)', f.total.toFixed(2)) +
      '<div class="row"><button class="btn" data-act="editFactura" data-id="' + esc(f.id) + '">Editar datos</button><button class="btn primary" data-act="importXml">Ya la timbré: importar el XML</button></div>';
    if (metodo === 'PPD') h += '<div class="callout warn">Con PPD tendrás que emitir un complemento de pago cuando te paguen. Si te pagan en una sola exhibición, usa PUE.</div>';
    h += '</section>';
    return h;
  }
  function notaSat() {
    return '<div class="callout">El facturador gratuito del SAT no tiene conexión para apps. Hazlo así: copia estos datos al facturador, timbra, descarga el XML y súbelo aquí con “Importar XML”. Así tus montos quedan exactos y la factura queda ligada a su folio fiscal.</div>';
  }

  // ---------------------------------------------------------------- Ajustes
  function vAjustes() {
    const st = S().settings, c = cfg();
    const t = c.tabla;
    let h = '<section class="panel"><header><h2>Tus datos</h2></header><form id="f-ajustes" class="grid2">' +
      '<label class="field"><span>Nombre</span><input id="s-nombre" value="' + esc(st.nombre) + '" autocomplete="name"></label>' +
      '<label class="field"><span>Tu RFC</span><input id="s-rfc" value="' + esc(st.rfc) + '" autocapitalize="characters" maxlength="13"></label>' +
      '<label class="field"><span>Tu C.P. fiscal (lugar de expedición)</span><input id="s-cp" value="' + esc(st.cp) + '" inputmode="numeric" maxlength="5"></label>' +
      '<label class="field"><span>Tope anual de RESICO ($)</span><input id="s-limite" type="number" step="1" value="' + c.limite + '"></label>' +
      '<label class="field"><span>IVA (%)</span><input id="s-iva" type="number" step="0.01" value="' + c.iva + '"></label>' +
      '<label class="field"><span>Retención de ISR de personas morales (%)</span><input id="s-retisr" type="number" step="0.0001" value="' + c.retIsr + '"></label>' +
      '<label class="field"><span>Retención de IVA, % sobre el honorario</span><input id="s-retiva" type="number" step="0.0001" value="' + c.retIva + '"></label></form>' +
      '<div><h3>Tabla mensual de ISR RESICO</h3><p class="hint">Ingreso mensual cobrado hasta… y tasa. Cámbiala si el SAT la actualiza.</p>' +
      '<div class="grid2">' + t.map((r, i) => '<div class="row"><label class="field" style="flex:2"><span>Hasta ($)</span><input id="t-h-' + i + '" type="number" step="0.01" value="' + r[0] + '"></label><label class="field" style="flex:1"><span>Tasa (%)</span><input id="t-p-' + i + '" type="number" step="0.01" value="' + r[1] + '"></label></div>').join('') + '</div></div>' +
      '<div class="row"><button class="btn primary" data-act="saveAjustes">Guardar ajustes</button><button class="btn" data-act="resetTasas">Restablecer tasas RESICO</button></div></section>';

    h += '<section class="panel"><header><h2>Clientes</h2><button class="btn primary" data-act="nuevoCliente">Nuevo cliente</button></header>';
    const cl = clis();
    if (!cl.length) h += '<p class="muted">Agrega a quien te paga: empresa, escuela u organismo. Sus datos fiscales salen de su constancia de situación fiscal.</p>';
    else h += '<div class="scroll"><table><thead><tr><th>Nombre</th><th>RFC</th><th>C.P.</th><th>Retiene</th><th></th></tr></thead><tbody>' +
      cl.map((x) => '<tr><td>' + esc(x.nombre) + '</td><td>' + esc(x.rfc) + '</td><td>' + esc(x.cp) + '</td><td>' + [x.ret_isr ? 'ISR' : '', x.ret_iva ? 'IVA' : ''].filter(Boolean).join(' + ') + '</td><td><button class="btn small" data-act="editCliente" data-id="' + esc(x.id) + '">Editar</button></td></tr>').join('') + '</tbody></table></div>';
    h += '</section>';

    h += '<section class="panel"><header><h2>Respaldo y sesión</h2></header><p class="muted">El plan gratis de Supabase no hace respaldos por ti. Exporta tus datos después de cada declaración.</p>' +
      '<div class="row"><button class="btn" data-act="csv">Exportar facturas (CSV)</button><button class="btn" data-act="json">Respaldo completo (JSON)</button>' +
      (Store.mode === 'remote' ? '<button class="btn" data-act="logout">Cerrar sesión</button>' : '') + '</div>' +
      (Store.user && Store.user.email ? '<p class="hint">Sesión: ' + esc(Store.user.email) + '</p>' : '') + '</section>';
    return h;
  }

  root.App = { ui, esc, money, todayStr, fmtFecha, S, cfg, facs, clis, cliById, estado, textoDeclaracion, vResumen, vFacturas, vDeclaracion, vBorrador, vAjustes, FORMAS, METODOS, sum, mesesDisponibles };
})(typeof self !== 'undefined' ? self : this);
