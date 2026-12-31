/* GENERADO por scripts/sync-shared.js a partir de web/js/ticket.js. No editar aquí: cambia el original y corre "npm run sync". */
/* Lee los datos de un ticket a partir del texto que ya reconoció el teléfono. Lógica pura (sin DOM ni cámara). UMD, testeable en Node.
 * Entrada: renglones [{ t, x, y, h, a }]: texto, orilla izquierda, centro vertical, alto de la letra y, si se sabe, inclinación en grados.
 * Regla de oro: ante la duda devuelve null. Un total vacío se escribe en dos segundos; uno equivocado se guarda sin que nadie lo note. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc.js'));
  else root.Ticket = factory(root.Calc);
})(typeof self !== 'undefined' ? self : this, function (Calc) {
  'use strict';
  const { r2, sumaDias } = Calc;
  const plano = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/_/g, ' ').toUpperCase();
  const mediana = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

  /** Une en una fila lo que está a la misma altura: el lector suele separar el concepto de su precio. */
  function filas(lineas) {
    const ls = (lineas || []).filter((l) => l && String(l.t || '').trim());
    const g = mediana(ls.map((l) => l.a || 0)) * Math.PI / 180, sen = Math.sin(g), cos = Math.cos(g);
    const ps = ls.map((l) => ({ t: String(l.t).trim(), x: l.x * cos + l.y * sen, y: l.y * cos - l.x * sen, h: l.h || 1 })).sort((p, q) => p.y - q.y);
    const out = [];
    ps.forEach((p) => {
      const f = out[out.length - 1];
      if (f && Math.abs(p.y - f.y) < 0.55 * Math.min(p.h, f.h)) { f.ps.push(p); f.y = f.ps.reduce((a, q) => a + q.y, 0) / f.ps.length; } else out.push({ y: p.y, h: p.h, ps: [p] });
    });
    return out.map((f) => { const t = f.ps.sort((p, q) => p.x - q.x).map((p) => p.t).join(' '); return { t, p: plano(t), h: Math.max(...f.ps.map((p) => p.h)) }; });
  }

  // ---------------------------------------------------------------- importes
  /** Importes con centavos. Corrige las confusiones comunes (O por 0, l por 1) solo dentro de algo que ya parece número. */
  function importes(p) {
    const s = p.replace(/(?<![A-Z\d])[\dOQDILSB$][\dOQDILSB$.,]*[.,] ?[\dOQDILSB]{2}(?![\dA-Z])/g, (m) => (/\d/.test(m) ? m.replace(/^S(?=\d)/, '$').replace(/[OQD]/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/B/g, '8') : m));
    const out = [], re = /(^|[^\d.,/:-])(0|[1-9]\d{0,2}(?:[, ]\d{3})+|[1-9]\d{0,5})[.,] ?(\d{2})(?![\d%/:]|[.,]\d| ?%)/g; let m;
    while ((m = re.exec(s))) { out.push(Number(m[2].replace(/[, ]/g, '') + '.' + m[3])); re.lastIndex--; }
    return out;
  }
  const TOTAL = /\bT ?[O0] ?T ?A ?[L1I]\b|\bIMPORTE A PAGAR\b|\bNETO A PAGAR\b/;
  const NO_TOTAL = /SUB ?-?T[O0]TA[L1I]|T[O0]TA[L1I] (DE |EN )?(ART|PROD|PZ|PIEZ|UNID|IVA|I\.V|IEPS|IMP(TO|UES)|DESC|AHORR|PUNT|LITR|PARTID|LINEAS)|AHORR|PUNTOS|MONEDERO|SALDO|ANTES DE|SIN IVA|PROPINA|SUGERID|\bIVA\b|DESCUENTO/;
  const CON_PROPINA = /T[O0]TA[L1I] (CON|\+|INCLUY\w*) ?PROPINA/;

  // Muchos tickets repiten el total con letra ("DOS MIL ... PESOS 44/100"): sirve para confirmar el número, nunca por sí solo.
  const LETRA = { UN: 1, UNO: 1, DOS: 2, TRES: 3, CUATRO: 4, CINCO: 5, SEIS: 6, SIETE: 7, OCHO: 8, NUEVE: 9, DIEZ: 10, ONCE: 11, DOCE: 12, TRECE: 13, CATORCE: 14, QUINCE: 15, VEINTE: 20, VEINTI: 20, DIECI: 10, TREINTA: 30, CUARENTA: 40, CINCUENTA: 50, SESENTA: 60, SETENTA: 70, OCHENTA: 80, NOVENTA: 90, CIEN: 100, CIENTO: 100, DOSCIENTOS: 200, TRESCIENTOS: 300, CUATROCIENTOS: 400, QUINIENTOS: 500, SEISCIENTOS: 600, SETECIENTOS: 700, OCHOCIENTOS: 800, NOVECIENTOS: 900 };
  function conLetra(fs) {
    const m = fs.map((f) => f.p).join(' ').match(/([A-Z' ]{3,110})\bPES.{0,8}?([\dO]{2}) ?\/ ?[1I][0O]{2}/); if (!m) return null;
    let n = 0, hay = false; const ws = m[1].replace(/'/g, ' ').replace(/\b(VEINTI|DIECI)(?=[A-Z])/g, '$1 ').trim().split(/ +/), i = ws.length - 1 - ws.slice().reverse().findIndex((w) => !(w in LETRA || w === 'MIL' || w === 'Y'));
    ws.slice(i === ws.length ? 0 : i + 1).forEach((w) => { if (w === 'MIL') { n = (n || 1) * 1000; hay = true; } else if (w in LETRA) { n += LETRA[w]; hay = true; } });
    return hay ? r2(n + Number(m[2].replace(/O/g, '0')) / 100) : null;
  }

  function total(todas) {
    const fs = todas.map((f) => Object.assign({}, f, { p: f.p.replace(/\(?\b(IVA|I\.V\.A\.?|IMPUESTOS?) INCLU\w*\)?/g, '') })), sinCentavos = !fs.some((f) => importes(f.p).length);
    // El importe que sigue a la etiqueta (en una misma fila pueden venir "EFECTIVO: 100.00  CAMBIO: 35.00"); si la fila no trae ninguno, el de la siguiente cuando ahí solo hay un número.
    const valor = (i, re) => { const m = re && fs[i].p.match(re), v = importes(m ? fs[i].p.slice(m.index + m[0].length) : fs[i].p); if (v.length) return v[0]; if (importes(fs[i].p).length) return null; const e = sinCentavos && fs[i].p.match(/\$ ?(\d{1,3}(?:,\d{3})+|\d{1,6})$/); if (e) return Number(e[1].replace(/,/g, '')); const s = fs[i + 1]; if (!s || /[A-Z]{3}/.test(s.p.replace(/\bMXN\b/, ''))) return null; const w = importes(s.p); return w.length === 1 ? w[0] : null; };
    const de = (si, no) => fs.map((f, i) => (si.test(f.p) && !(no && no.test(f.p)) ? valor(i, si) : null)).filter((v) => v > 0);
    const tot = [...new Set(de(TOTAL, NO_TOTAL).concat(de(CON_PROPINA)))];
    const sub = de(/SUB ?-?T[O0]TA[L1I]/), imp = fs.filter((f) => /\b(IVA|I\.V\.A|[IT]EPS)\b/.test(f.p) && !/INCLU|SIN IVA|T[O0]TA[L1I] CON/.test(f.p)).map((f) => importes(f.p).pop()).filter((v) => v > 0);
    const efe = de(/\bEFECTIV[OA]\b|\bSU PAGO\b|\bRECIBIDO\b|\bPAGO CON\b/, TOTAL), cam = fs.map((f, i) => (/\bCAMBIO\b/.test(f.p) && !/TIPO DE|CAMBIOS|DEVOLU/.test(f.p) ? valor(i, /\bCAMBIO\b/) : null)).filter((v) => v != null);
    const tar = de(/TARJETA|VISA|MASTER ?CARD|\bAMEX\b|\bDEBITO\b|\bCREDITO\b|T\. ?(DEB|CRED)/, TOTAL);
    const igual = (a, b) => Math.abs(a - b) < 0.015;
    // Cuentas que confirman el total sin leer su renglón: lo pagado menos el cambio, lo cobrado en la tarjeta o subtotal más impuestos.
    const pago = efe.length && cam.length ? r2(efe[0] - cam[0]) : null;
    const letra = conLetra(fs), pruebas = [letra, pago > 0 ? pago : null, tar.length ? tar[0] : null, sub.length && imp.length ? r2(sub[0] + imp.reduce((a, b) => a + b, 0)) : null, sub.length && imp.length ? r2(sub[0] + imp[0]) : null].filter((v) => v > 0);
    const rebaja = fs.some((f) => /DESC|AHORR|PROMO|CUPON|BONIF|REDOND/.test(f.p));
    // El propio ticket lo desmiente: el desglose no suma eso, o algún producto cuesta más que el total.
    const desmiente = (t) => !rebaja && ((sub.length > 0 && imp.length > 0 && ![0, imp[0], imp.reduce((a, b) => a + b, 0)].some((x) => igual(r2(sub[0] + x), t)))
      || fs.slice(0, Math.max(0, fs.findIndex((f, i) => TOTAL.test(f.p) && !NO_TOTAL.test(f.p) && valor(i, TOTAL) === t))).some((f) => !/SALDO|PUNTOS|EFECTIVO|PAGO|LIMITE/.test(f.p) && importes(f.p).some((v) => v > t + 0.01)));
    // Con redondeo (centavos perdonados o donados), lo que salió de la cartera es lo pagado, no el renglón "Total".
    const red = fs.some((f) => /REDOND/.test(f.p)), cobrado = tar.length ? tar[0] : pago, real = (t) => (red && cobrado > 0 && Math.abs(cobrado - t) < 1 ? cobrado : t);
    const ok = tot.filter((v) => pruebas.some((p) => igual(p, v)));
    if (ok.length === 1) return !(letra && igual(letra, ok[0])) && desmiente(ok[0]) ? null : real(ok[0]);
    if (tot.length > 1) return null; // varios totales distintos y ninguna cuenta que diga cuál
    if (!tot.length) return pago > 0 && fs.some((f) => importes(f.p).some((v) => igual(v, pago))) ? pago : null;
    const t = tot[0];
    if (desmiente(t)) return null;
    if (pago != null && !tar.length && !igual(pago, real(t))) return null; // el efectivo y el cambio dicen otra cosa
    if (sub.length && sub[0] > t + 0.01 && !rebaja) return null; // un total menor al subtotal está mal leído
    return real(t);
  }

  // ---------------------------------------------------------------- fecha
  const MES = { ENE: 1, FEB: 2, MAR: 3, ABR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, SEP: 9, OCT: 10, NOV: 11, DIC: 12, JAN: 1, APR: 4, AUG: 8, DEC: 12 }, M3 = Object.keys(MES).join('|');
  const NO_FECHA = /CADUC|VENCE|VIGEN|VALID|HASTA|LIMITE|PROMO|SORTEO|RESOLUC|CERTIF|PERIODO|FACTURA(R|CION| TU| ANTES)|APROBAC/;
  function fecha(fs, hoy) {
    const min = sumaDias(hoy, -366), iso = (y, m, d) => { y = Number(y); if (y < 100) y += 2000; const f = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, x = new Date(f + 'T00:00:00Z'); return !isNaN(x) && x.toISOString().slice(0, 10) === f && f <= hoy && f >= min ? f : null; };
    const cs = [];
    fs.forEach((f) => {
      if (NO_FECHA.test(f.p)) return;
      const p = f.p.replace(/(\d)[O]|[O](\d)/g, (m) => m.replace('O', '0')), peso = (/\bFECHA\b/.test(p) ? 2 : 0) + (/\d{1,2}:\d{2}/.test(p) ? 1 : 0), pon = (v) => { if (v) cs.push({ v, peso }); return !!v; };
      let m, re = /(^|[^\d/.-])(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g;
      while ((m = re.exec(p))) pon(iso(m[2], m[3], m[4]));
      re = /(^|[^\d/.-])(\d{1,2}) ?([-/.]) ?(\d{1,2}) ?\3 ?(\d{4}|\d{2})(?!\d|[-/.]\d)/g; // en México va día/mes/año; otro orden solo si ese no puede ser
      while ((m = re.exec(p))) pon(iso(m[5], m[4], m[2])) || pon(iso(m[5], m[2], m[4])) || (m[5].length === 2 && pon(iso(m[2], m[4], m[5])));
      re = new RegExp(`(^|\\D)(\\d{1,2})[ /.-]*(?:DE )?(${M3})[A-Z]*[ /.,-]*(?:DEL? )?(\\d{4}|\\d{2})(?![\\d:])`, 'g');
      while ((m = re.exec(p))) pon(iso(m[4], MES[m[3]], m[2]));
      re = new RegExp(`\\b(${M3})[A-Z]*[ /.-]*(\\d{1,2})[ ,/.-]+(\\d{4})(?!\\d)`, 'g');
      while ((m = re.exec(p))) pon(iso(m[3], MES[m[1]], m[2]));
    });
    if (!cs.length) return null;
    const alto = Math.max(...cs.map((c) => c.peso)), v = [...new Set(cs.filter((c) => c.peso === alto).map((c) => c.v))];
    return v.length === 1 ? v[0] : null;
  }

  // ---------------------------------------------------------------- tienda
  const TIENDAS = [
    [/[O0]XX[O0]/, 'Oxxo'], [/\b7 ?-? ?ELEVEN\b/, '7-Eleven'], [/\bCIRCLE ?K\b/, 'Circle K'], [/AURRERA/, 'Bodega Aurrera'], [/\bSAM'?S\b/, "Sam's Club"], [/WAL ?-?\*?MART|WALMEX/, 'Walmart'], [/COSTCO/, 'Costco'],
    [/SORIANA/, 'Soriana'], [/CHEDRAUI/, 'Chedraui'], [/\bLA COMER\b|COMERCIAL CITY FRESKO/, 'La Comer'], [/\bCITY MARKET\b/, 'City Market'], [/\bH-?E-?B\b/, 'HEB'], [/TIENDAS 3B/, 'Tiendas 3B'], [/TIENDAS NETO/, 'Tiendas Neto'], [/CASA LEY/, 'Casa Ley'], [/CALIMAX/, 'Calimax'],
    [/FARMACIAS? GUADALAJARA/, 'Farmacias Guadalajara'], [/FARMACIAS? DEL AHORRO/, 'Farmacias del Ahorro'], [/FARMACIAS? (DE )?SIMILARES/, 'Farmacias Similares'], [/FARMACIAS? BENAVIDES/, 'Farmacias Benavides'], [/FARMACIAS? SAN PABLO/, 'Farmacia San Pablo'],
    [/STARBUCKS/, 'Starbucks'], [/MC ?DONALD/, "McDonald's"], [/BURGER KING/, 'Burger King'], [/\bKFC\b|KENTUCKY FRIED/, 'KFC'], [/DOMINO'?S PIZZA/, "Domino's"], [/LITTLE CAESARS/, 'Little Caesars'], [/\bVIPS\b/, 'Vips'], [/\bTOKS\b/, 'Toks'], [/SANBORNS/, 'Sanborns'],
    [/PEMEX/, 'Pemex'], [/CINEPOLIS/, 'Cinépolis'], [/CINEMEX/, 'Cinemex'], [/LIVERPOOL/, 'Liverpool'], [/SUBURBIA/, 'Suburbia'], [/COPPEL/, 'Coppel'], [/HOME DEPOT/, 'Home Depot'], [/OFFICE DEPOT/, 'Office Depot'], [/OFFICEMAX/, 'OfficeMax'], [/STEREN/, 'Steren'], [/\bPETCO\b/, 'Petco'],
  ];
  // Más abajo del encabezado, una marca solo cuenta si es la razón social o su página: "paga en Oxxo" no dice dónde compraste.
  const FIRMA = /\bS\.? ?A\b|\bS\.? ?DE ?R\b|DE C\.? ?[VU]\b|COMERCIAL|BENEFICIOS|\. ?C[O0][MN]\b|@/;
  const GIRO = /\b(CARNICERIA|PANADERIA|PASTELERIA|ABARROTES|FARMACIA|FERRETERIA|PAPELERIA|TAQUERIA|TORTILLERIA|RESTAURANTE?|FONDA|CAFETERIA|CAFE|MARISQUERIA|POLLERIA|FRUTERIA|CREMERIA|MISCELANEA|MINISUPER|SUPER|VETERINARIA|ZAPATERIA|REFACCIONARIA|TLAPALERIA|LAVANDERIA|GASOLINERA|ESTETICA|OPTICA|COCINA|PIZZERIA|HAMBURGUESAS|TACOS|ANTOJITOS)\b(?: +[A-Z&.'-]{3,}| +(?:EL|LA|DE|D|Y))+/;
  const NO_TIENDA = /\b(CALLE|AV|AVE|AVENIDA|BLVD|BOULEVARD|CARR(ETERA)?|COL|COLONIA|C\.? ?P|TEL(EFONO)?S?|R\.? ?F\.? ?C|SUC(URSAL)?|TICKET|FOLIO|BIENVENID[OA]S?|GRACIAS|REGIMEN|FECHA|HORA|CAJ(A|ERO|ERA)|VENTA|NOTA|CLIENTE|LE ATENDIO|ATENDIO|MESA|MESERO|ORDEN|DOMICILIO|MATRIZ|CENTRO|EXPEDID[OA]|LUGAR|MEXICO|QUERETARO|QRO|CDMX|COMPROBANTE|COPIA|ORIGINAL|FACTURA|CANT|DESCRIPCION|PRECIO|IMPORTE|TOTAL|PAGO|TARJETA|APROBADA|KM|LOCAL|PLAZA|TIENDA|NO|NUM)\b|WWW|HTTP|\.COM|@|\d{4,}|\d:\d/;
  const titulo = (t) => t.toLowerCase().replace(/(^|[\s"(.&-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/ (De|Del|La|Las|Los|El|Y|En) /g, (m) => m.toLowerCase()).replace(/ (De|Del|La|Las|Los|El|Y|En) /g, (m) => m.toLowerCase());
  const limpia = (t) => t.replace(/[,\s]*\b(S\.? ?A\.?( ?P\.? ?I\.?)?|S\.? ?DE ?R\.? ?L\.?)?[,\s]*(DE ?C\.? ?V\.?)[.\s]*$/i, '').replace(/^[^\p{L}\d]+|[^\p{L}\d.)]+$/gu, '').trim();
  const nombre = (t) => (t === t.toUpperCase() ? titulo(t) : t).slice(0, 40).trim();
  function tienda(fs, legible) {
    const precio = fs.findIndex((f) => importes(f.p).length), arriba = fs.slice(0, Math.min(10, precio < 0 ? 10 : precio)); // el encabezado termina donde empiezan los precios
    const c = TIENDAS.find(([re]) => arriba.some((f) => re.test(f.p))) || TIENDAS.find(([re]) => fs.some((f) => re.test(f.p) && FIRMA.test(f.p))); if (c) return c[1];
    if (!legible) return null; // si no se leyó ni el total ni la fecha, el nombre tampoco es de fiar
    // "En Carnicería X" en la despedida es más claro que un encabezado cuyo logotipo no se pudo leer.
    const conGiro = (l) => { const f = l.find((x) => GIRO.test(x.p) && !/-{2,}|={2,}/.test(x.t) && !importes(x.p).length && !/\d{3}/.test(x.p)); if (!f) return null; const m = f.p.match(GIRO); return f.p.length === f.t.length ? nombre(limpia(f.t.slice(m.index, m.index + m[0].length))) : nombre(limpia(m[0])); };
    const g = conGiro(arriba) || conGiro(fs.slice(Math.max(precio, 0)).filter((f, i, a) => i >= a.length - 12 && /\b(EN|A|DE|POR)\b/.test(f.p.split(/ (?=[A-Z]{6})/)[0]))); if (g) return g;
    // Una línea con coma o seguida del código postal es la dirección, no el nombre.
    const cs = arriba.slice(0, 5).map((f, i) => ({ h: f.h, t: limpia(f.t), p: f.p, dir: /,/.test(limpia(f.t)) || /-{3,}|={3,}/.test(f.t) || (i > 0 && /C\.? ?P\.? ?\d/.test((arriba[i + 1] || {}).p || '')) })).filter((f) => { const l = (f.t.match(/\p{L}/gu) || []).length; return !f.dir && l >= 5 && l / f.t.replace(/\s/g, '').length >= 0.75 && /\p{L}{4}/u.test(f.t) && !/^(\p{L}|\d+)\s/u.test(f.t) && !NO_TIENDA.test(f.p); });
    if (!cs.length) return null;
    const alto = Math.max(...cs.map((f) => f.h));
    return nombre(cs.find((f) => f.h >= alto * 0.8).t); // el nombre suele ser lo más grande de arriba
  }

  // ---------------------------------------------------------------- forma de pago
  function pago(fs) {
    const hay = (re, no) => fs.some((f, i) => re.test(f.p) && !(no && no.test(f.p)) && (importes(f.p).some((v) => v > 0) || /\*{2,}|X{4,}|\bAID\b|\bAUT/.test(f.p + ' ' + (fs[i + 1] ? fs[i + 1].p : ''))));
    const no = /PROMO|ACEPTAMOS|MESES|SALDO|NOTA DE/, cr = hay(/\bCRED[IL1]|T\. ?CRED|\bAMEX\b/, no), de = hay(/\bDEBITO\b|\bDEB[IL1]|T\. ?DEB/, no), t = hay(/TARJETA|\bVISA\b|MASTER ?CARD/, no), ef = hay(/\bEFECTIV[OA]\b/, /RETIRO|DISPON/);
    if (ef) return cr || de || t ? null : 'efectivo';
    return cr && !de ? 'credito' : de && !cr ? 'debito' : cr || de || t ? 'tarjeta' : null;
  }

  /** { total, fecha, tienda, pago }: null en lo que no se pudo leer con seguridad. */
  function leer(lineas, hoy) { const fs = filas(lineas), t = total(fs), f = fecha(fs, hoy); return { total: t, fecha: f, tienda: tienda(fs, t != null || f != null), pago: pago(fs) }; }
  /** Cuenta con la que se pagó, solo si no hay duda (una sola tarjeta, una sola cuenta de efectivo). */
  function cuenta(p, cuentas) {
    const tipos = { efectivo: ['efectivo'], credito: ['credito'], debito: ['debito'], tarjeta: ['credito', 'debito'] }[p]; if (!tipos) return null;
    const c = cuentas.filter((x) => tipos.includes(x.tipo)); return c.length === 1 ? c[0].id : null;
  }
  return { leer, cuenta, filas, importes };
});
