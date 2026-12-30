/* GENERADO por scripts/sync-shared.js a partir de web/js/calc.js. No editar aquí: cambia el original y corre "npm run sync". */
/* Cálculos de RESICO (personas físicas) y utilidades de fechas.
 * Todo es configurable desde Ajustes: la ley y las tasas pueden cambiar.
 * Las fechas son cadenas 'AAAA-MM-DD' y los meses 'AAAA-MM'. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Calc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const num = (n) => Number(n) || 0;
  const pad = (n) => String(n).padStart(2, '0');

  // Valores de partida (RESICO personas físicas, art. 113-E a 113-J LISR).
  const DEFAULTS = {
    iva: 16,          // % de IVA trasladado
    retIsr: 1.25,     // % de ISR que retiene una persona moral a un RESICO
    retIva: 10.6667,  // % sobre el honorario (dos terceras partes del 16%)
    limite: 3500000,  // tope anual de ingresos en RESICO (hasta 2026; ver topeAnual)
    // [ingreso mensual hasta, tasa %]
    tabla: [[25000, 1], [50000, 1.1], [83333.33, 1.5], [208333.33, 2], [291666.67, 2.5]],
  };

  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
    'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  function config(settings) {
    const s = settings || {};
    const pick = (k) => (s[k] === undefined || s[k] === null || s[k] === '' ? DEFAULTS[k] : Number(s[k]));
    const tabla = Array.isArray(s.tabla) && s.tabla.length ? s.tabla.map((r) => [Number(r[0]), Number(r[1])]) : DEFAULTS.tabla;
    return { iva: pick('iva'), retIsr: pick('retIsr'), retIva: pick('retIva'), limite: pick('limite'), tabla, iva7: s.iva7 ? String(s.iva7) : '' };
  }

  /** Tope anual de RESICO para un año. Desde 2027 son 5 millones (art. 113-E LISR, DOF 13-nov-2026).
   *  Un tope que la persona haya cambiado en Ajustes se respeta. */
  function topeAnual(cfg, anio) {
    const l = (cfg || DEFAULTS).limite;
    return l === DEFAULTS.limite && Number(anio) >= 2027 ? 5000000 : l;
  }

  /** Montos de una factura a partir del monto capturado. */
  function montos(monto, opts, cfg) {
    const o = opts || {};
    const c = cfg || DEFAULTS;
    const m = num(monto);
    const subtotal = o.ivaIncluido ? r2(m / (1 + c.iva / 100)) : r2(m);
    const iva = r2(subtotal * c.iva / 100);
    const retIsr = o.retIsrOn ? r2(subtotal * c.retIsr / 100) : 0;
    const retIva = o.retIvaOn ? r2(subtotal * c.retIva / 100) : 0;
    const total = r2(subtotal + iva - retIsr - retIva);
    return { subtotal, iva, retIsr, retIva, total };
  }

  /**
   * Cálculo inverso: dado lo que te depositan (neto), obtiene el honorario sin IVA.
   * Usa las mismas retenciones que `montos` y ajusta centavos para que el total coincida.
   * Devuelve los mismos campos que `montos` más `exacto` (false si ningún subtotal da ese neto al centavo).
   */
  function desdeNeto(neto, opts, cfg) {
    const o = opts || {};
    const c = cfg || DEFAULTS;
    const n = num(neto);
    const factor = 1 + (c.iva - (o.retIsrOn ? c.retIsr : 0) - (o.retIvaOn ? c.retIva : 0)) / 100;
    const base = r2(n / factor);
    let mejor = null;
    for (let d = -5; d <= 5; d++) {
      const m = montos(r2(base + d / 100), { retIsrOn: o.retIsrOn, retIvaOn: o.retIvaOn }, c);
      const dif = Math.abs(m.total - n);
      if (!mejor || dif < mejor.dif - 1e-9) mejor = { m, dif };
      if (dif < 0.005) break;
    }
    return Object.assign({}, mejor.m, { exacto: mejor.dif < 0.005 });
  }

  /** Tasa mensual de ISR RESICO según el ingreso cobrado del mes. */
  function tasaIsr(ingresos, tabla) {
    const t = tabla || DEFAULTS.tabla;
    for (const [hasta, pct] of t) if (ingresos <= hasta) return pct;
    return t[t.length - 1][1];
  }

  const mesDe = (fecha) => String(fecha || '').slice(0, 7);
  function nextMes(k) {
    let [y, m] = k.split('-').map(Number);
    m += 1; if (m > 12) { m = 1; y += 1; }
    return y + '-' + pad(m);
  }
  function prevMes(k) {
    let [y, m] = k.split('-').map(Number);
    m -= 1; if (m < 1) { m = 12; y -= 1; }
    return y + '-' + pad(m);
  }
  const mesLabel = (k) => { const [y, m] = k.split('-'); return MESES[Number(m) - 1] + ' de ' + y; };
  const fechaLarga = (s) => { const [y, m, d] = s.split('-').map(Number); return d + ' de ' + MESES[m - 1] + ' de ' + y; };
  const diasEntre = (a, b) => {
    const [ya, ma, da] = a.split('-').map(Number); const [yb, mb, db] = b.split('-').map(Number);
    return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
  };

  /** Fecha límite de la declaración del mes: día 17 del mes siguiente.
   *  Si cae en fin de semana se recorre al lunes. No conoce días inhábiles. */
  function limite17(mes) {
    const [y, m] = nextMes(mes).split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1, 17));
    let movida = false;
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) { d.setUTCDate(d.getUTCDate() + 1); movida = true; }
    const fecha = d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
    return { fecha, movida };
  }

  /** Declaración mensual (base de flujo de efectivo: cuenta lo COBRADO). */
  function declaracion(mes, facturas, cfg, extra) {
    const c = cfg || DEFAULTS;
    const e = extra || {};
    const cobradas = facturas
      .filter((f) => !f.cancelada && f.fecha_cobro && mesDe(f.fecha_cobro) === mes)
      .sort((a, b) => (a.fecha_cobro < b.fecha_cobro ? -1 : 1));
    const suma = (k) => r2(cobradas.reduce((a, f) => a + num(f[k]), 0));
    const ingresos = suma('subtotal');
    const ivaCobrado = suma('iva');
    const retIsr = suma('ret_isr');
    const retIva = suma('ret_iva');
    const tasa = ingresos > 0 ? tasaIsr(ingresos, c.tabla) : 0;
    const isrCausado = r2(ingresos * tasa / 100);
    const isrPagar = Math.max(0, r2(isrCausado - retIsr));
    const isrFavor = Math.max(0, r2(retIsr - isrCausado));
    // Opción del 7 % (LIF 2027, art. 25, fr. XVIII; RMF 2027, 3.13.38 y 3.13.39): solo el año elegido, sobre lo cobrado
    // gravado, sin acreditar gastos y restando el IVA retenido del mismo mes. La ley no trata el excedente como saldo a favor.
    const iva7 = !!c.iva7 && c.iva7 === mes.slice(0, 4);
    const base7 = r2(cobradas.reduce((a, f) => a + (num(f.iva) > 0 ? num(f.subtotal) : 0), 0));
    const ivaCausado = iva7 ? r2(base7 * 0.07) : ivaCobrado;
    const ivaAcreditable = iva7 ? 0 : r2(num(e.ivaAcreditable));
    const ivaNeto = r2(ivaCausado - retIva - ivaAcreditable);
    const ivaPagar = Math.max(0, ivaNeto);
    const ivaFavor = iva7 ? 0 : Math.max(0, -ivaNeto);
    const ivaExcedente = iva7 ? Math.max(0, -ivaNeto) : 0;
    return {
      mes, cobradas, ingresos, ivaCobrado, retIsr, retIva, tasa, isrCausado, isrPagar, isrFavor,
      iva7, base7, ivaCausado, ivaExcedente, ivaAcreditable, ivaPagar, ivaFavor, totalPagar: r2(isrPagar + ivaPagar),
      sinCobros: cobradas.length === 0,
    };
  }

  /** Qué falta con el CFDI según cómo y cuándo pagaron (RMF 2027, reglas 2.7.1.31 y 2.7.1.38). null si nada.
   *  - 'reexpedir': es PUE y no se cobró en el mes en que se expidió: se cancela y se sustituye por una PPD.
   *  - 'complemento': es PPD y ya se cobró: complemento de pago a más tardar el día 5 del mes siguiente al cobro. */
  function avisoCfdi(f, hoy) {
    if (!f || f.cancelada || !f.uuid_cfdi) return null;
    const metodo = (f.sat || {}).metodoPago, cobro = f.fecha_cobro || null;
    if (cobro && diasEntre(cobro, hoy) > 45) return null; // ya pasó: no se insiste con lo viejo
    if (metodo === 'PUE' && mesDe(f.fecha) < mesDe(cobro || hoy)) return { tipo: 'reexpedir' };
    if (metodo === 'PPD' && cobro) return { tipo: 'complemento', limite: nextMes(mesDe(cobro)) + '-05' };
    return null;
  }

  /** De lo que te depositaron en el mes, cuánto es del SAT y cuánto te queda. `d` es el resultado de `declaracion`. */
  function reparto(d) {
    const depositado = r2(d.cobradas.reduce((a, f) => a + num(f.total), 0));
    return { depositado, apartar: d.totalPagar, libre: r2(depositado - d.totalPagar) };
  }

  /** Cuánto sube lo que hay que apartar del mes por un cobro (fecha 'AAAA-MM-DD'), con los demás cobros del mes. */
  function apartarDe(f, fecha, facturas, cfg, extra) {
    const mes = mesDe(fecha), otras = facturas.filter((x) => x.id !== f.id);
    const total = (fs) => declaracion(mes, fs, cfg, extra).totalPagar;
    return Math.max(0, r2(total(otras.concat(Object.assign({}, f, { fecha_cobro: fecha }))) - total(otras)));
  }

  /** Cuenta de un mes típico para la calculadora pública: un solo pago, sin gastos, forma normal y opción del 7 %. */
  function simula(monto, opts) {
    const o = opts || {}, m = montos(Math.max(0, num(monto)), { retIsrOn: o.retIsr, retIvaOn: o.retIsr && o.retIva });
    const f = { subtotal: m.subtotal, iva: m.iva, ret_isr: m.retIsr, ret_iva: m.retIva, total: m.total, fecha_cobro: '2027-01-15' };
    const caso = (iva7) => { const d = declaracion('2027-01', [f], config({ iva7 })); return Object.assign({ isr: d.isrPagar, isrFavor: d.isrFavor, tasa: d.tasa, iva: d.ivaPagar }, reparto(d)); };
    return { montos: m, normal: caso(''), siete: caso('2027') };
  }

  /** Suma n días (negativo resta) a una fecha 'AAAA-MM-DD'. */
  function sumaDias(fecha, n) {
    const [y, m, d] = fecha.split('-').map(Number);
    const x = new Date(Date.UTC(y, m - 1, d + n));
    return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate());
  }

  /** Estado de cumplimiento de un mes: pendiente, presentada o pagada. */
  function estadoMes(m) {
    if (!m || !m.declarada) return 'pendiente';
    return m.fecha_pago ? 'pagada' : 'presentada';
  }

  /** Avisos del día 17 para los próximos `cuantos` meses (desde el mes anterior al de `hoy`).
   *  Dos por mes: 5 días antes y el día límite (el de limite17). Sin avisos para meses presentados ni ya pasados. */
  function avisosPendientes(hoy, meses, facturas, cfg, cuantos) {
    const out = [];
    let mes = prevMes(mesDe(hoy));
    for (let i = 0; i < (cuantos || 3); i++, mes = nextMes(mes)) {
      const m = (meses || []).find((x) => x.mes === mes) || {};
      if (m.declarada) continue;
      const dia = limite17(mes).fecha;
      const total = declaracion(mes, facturas, cfg, { ivaAcreditable: m.iva_acreditable }).totalPagar;
      [['antes', sumaDias(dia, -5)], ['dia', dia]].forEach(([tipo, cuando]) => {
        if (cuando >= hoy) out.push({ id: mes + '-' + tipo, mes, tipo, cuando, total });
      });
    }
    return out;
  }

  /** Calendario iCalendar: evento mensual el día 17 con alarma 5 días antes. */
  function icsDeclaracion() {
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Diecisiete//RESICO//ES',
      'BEGIN:VEVENT', 'UID:declaracion-17@diecisiete', 'DTSTAMP:20260101T000000Z',
      'DTSTART;VALUE=DATE:20260117', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=17',
      'SUMMARY:Declaración mensual (día 17)',
      'DESCRIPTION:Presenta y paga tu declaración de RESICO. Si el 17 cae en fin de semana se recorre al lunes.',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Declaración mensual en 5 días', 'TRIGGER:-P5D', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR', '',
    ].join('\r\n');
  }

  return { r2, DEFAULTS, MESES, config, topeAnual, montos, avisoCfdi, reparto, apartarDe, simula, desdeNeto, tasaIsr, mesDe, nextMes, prevMes, mesLabel, fechaLarga, diasEntre, limite17, declaracion, sumaDias, estadoMes, avisosPendientes, icsDeclaracion };
});
