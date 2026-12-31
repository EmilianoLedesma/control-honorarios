// node tests/ticket.test.js — lectura de tickets. Todos son inventados.
const assert = require('assert'), T = require('../web/js/ticket.js'), HOY = '2026-12-30';
// Un renglón por línea; "|" separa columnas, que el lector entrega como trozos aparte.
const L = (txt, a = 0) => { const g = a * Math.PI / 180, out = []; txt.trim().split('\n').forEach((r, i) => r.split('|').forEach((t, j) => { const x = j * 400, y = i * 40; if (t.trim()) out.push({ t: t.trim(), x: x * Math.cos(g) - y * Math.sin(g), y: x * Math.sin(g) + y * Math.cos(g), h: 24, a }); })); return out; };
const lee = (t, a) => T.leer(L(t, a), HOY);
let n = 0; const es = (r, e, m) => { Object.keys(e).forEach((k) => assert.strictEqual(r[k], e[k], `${m}: ${k}`)); n++; };

const SUPER = `
SORIANA HIPER
AV. INVENTADA 123 COL. CENTRO
RFC: XAX010101000
30/12/2026 18:42
LECHE ENTERA 1L|28.50
PAN BLANCO|45.90
SUBTOTAL|74.40
IVA|0.00
TOTAL|$74.40
EFECTIVO|100.00
CAMBIO|25.60
TOTAL DE ARTICULOS 2`;
es(lee(SUPER), { total: 74.4, fecha: HOY, tienda: 'Soriana', pago: 'efectivo' }, 'súper');
es(lee(SUPER, 6), { total: 74.4, fecha: HOY, pago: 'efectivo' }, 'chueco 6°'); es(lee(SUPER, -9), { total: 74.4 }, 'chueco -9°');
es(T.leer(L(SUPER).reverse(), HOY), { total: 74.4, tienda: 'Soriana' }, 'en desorden');
es(lee('CADENA COMERCIAL OXXO SA DE CV\nREFRESCO 600ML|22.00\nTotal|$ 22.OO\nT. DEB **** 1234|22.00\n28-DIC-26 09:10'), { total: 22, tienda: 'Oxxo', pago: 'debito', fecha: '2026-12-28' }, 'O por 0');
es(lee('FONDA LA INVENTADA\nMESA 4\n2 COMIDA CORRIDA|1,180.00\nTOTAL|1,180.00\nPROPINA SUGERIDA 10%|118.00\nPROPINA SUGERIDA 15%|177.00'), { total: 1180, tienda: 'Fonda la Inventada', pago: null }, 'propina sugerida');
es(lee('CAFE X\nTOTAL|500.00\nTOTAL CON PROPINA|550.00'), { total: null }, 'dos totales sin prueba');
es(lee('CAFE X\nTOTAL|500.00\nTOTAL CON PROPINA|550.00\nTARJETA VISA ****1111|550.00'), { total: 550, pago: 'tarjeta' }, 'dos totales, la tarjeta decide');
es(lee('TIENDA\nTOTAL|14.40\nEFECTIVO|100.00\nCAMBIO|25.60'), { total: null }, 'total mal leído contra el cambio');
es(lee('TIENDA\nT0TXL|74.40\nEFECTIVO|100.00\nCAMBIO|25.60'), { total: 74.4 }, 'total ilegible, lo confirma el cambio');
es(lee('TIENDA\nSUBTOTAL|412.50\nTOTAL|12.50'), { total: null }, 'total menor al subtotal');
es(lee('TIENDA\nSUBTOTAL|412.50\nDESCUENTO|-12.50\nTOTAL|400.00'), { total: 400 }, 'con descuento');
es(lee('TIENDA\nSUBTOTAL|100.00\nIVA 16%|16.00\nTOTAL|116.00\nTOTAL|118.00'), { total: 116 }, 'subtotal + IVA decide');
es(lee('TIENDA\nSUBTOTAL|805.31\nIVA|128.85\nTOTAL|334.16\nTARJETA|334.16'), { total: null }, 'el desglose lo desmiente'); es(lee('TIENDA\nPANTALLA|4,500.00\nTOTAL|500.00'), { total: null }, 'producto más caro que el total');
es(lee('TIENDA\nPAN|10.00\nLECHE|20.00'), { total: null, fecha: null, pago: null }, 'sin total');
es(lee('TIENDA\nTOTAL\n$85.00\nGRACIAS'), { total: 85 }, 'total en el renglón de abajo');
es(lee('TIENDA\nTOTAL (IVA INCLUIDO)|85.00'), { total: 85 }, 'IVA incluido'); es(lee('TIENDA\nTACOS|$60\nTOTAL|$1,085'), { total: 1085 }, 'ticket sin centavos'); es(lee('TIENDA\nTACOS|60.00\nTOTAL|$8500'), { total: null }, 'se perdió el punto');
es(lee('TIENDA\nTOTAL AHORRADO|30.00\nTOTAL PUNTOS|900.00\nTOTAL A PAGAR|85.00'), { total: 85 }, 'otros totales');
es(lee('GASOLINERA INVENTADA\nMAGNA 20.500 L\nPRECIO 23.99\nTOTAL $|491.80\nFECHA: 2026-12-29 07:05'), { total: 491.8, fecha: '2026-12-29' }, 'gasolina');
[['12/05/2026', '2026-05-12'], ['12/30/2026', HOY], ['31/12/2026', null], ['30/02/2026', null], ['2 DE ENERO DE 2026', '2026-01-02'], ['Dic 24, 2026', '2026-12-24'], ['01/01/2019', null], ['FECHA 29.12.26', '2026-12-29'], ['VIGENCIA 20/12/2026', null], ['TEL 442 123 45 67', null]].forEach(([t, f]) => es(lee('TIENDA\n' + t), { fecha: f }, t));
es(lee('TIENDA\n20/11/2026\nFECHA: 29/12/2026 10:00'), { fecha: '2026-12-29' }, 'manda la de "Fecha"'); es(lee('TIENDA\n20/11/2026\n21/11/2026'), { fecha: null }, 'dos fechas sin saber cuál');
es(lee('BIENVENIDO\nAV. REFORMA 10\nTEL 4421234567'), { tienda: null }, 'sin nombre'); es(lee('Panadería El Ejemplo S.A. de C.V.\nRFC XAX010101000\nTOTAL|20.00'), { tienda: 'Panadería El Ejemplo' }, 'razón social');
// Formatos vistos en tickets reales (aquí con datos inventados).
const CORTADO = `
123456789012 GALLETAS|55.00A
FARMACIA AUTOSERVICIO-----
123456789013 SHAMPOO|160.00A
SUBTOTAL|$ 1,200.00
IVA $16.0%|$ 150.00
IEPS $8.0%|$ 9.44
TOTAL|$ 1,359.44
MIL TRESCIENTOS CINCUENTA Y NUEVE PES
OS 44/100 M.N.
AHORRASTE $39.00
REDONDEO:$0.44
EFECTIVO:$1,400.00|CAMBIO:$41.00
WALMART BENEFICIOS
NUEVA WAL MART DE MEXICO S DE RL DE CV`;
es(lee(CORTADO), { total: 1359, tienda: 'Walmart', pago: 'efectivo', fecha: null }, 'foto cortada, con redondeo'); es(lee(CORTADO.replace('REDONDEO:$0.44', '')), { total: 1359.44 }, 'lo confirma la cantidad con letra');
es(lee(': LA LOMITA, SAN EJEMPLO\nQUERETARO C.P. 76000\nTEL: 4420000000\n*** VENTA ***\n27/dic./2026 13:38|Folio:A100\nCaja: CAJA 1\nVasos 50|34.00\n1 x 34.00\nTOTAL|$34.00\nEfectivo|50.00\nSu cambio|16.00\n¡MUCHAS GRACIAS!\nEN CARNICERIA PRUEBA\nVALORAMOS TU PREFERENCIA'), { total: 34, fecha: '2026-12-27', tienda: 'Carniceria Prueba', pago: 'efectivo' }, 'nombre en la despedida');
es(lee('XXX-010101-000\nLOMITA BJX\nRegimen de\nABC|1|27/12/2026 13:27\nPAN|1|65.00\nFol_Vta:65431|Total: $ 65.00\nID=12NE|IVA INCLUIDO: $ 0.00\nSESENTA Y CINCO PESOS 00/100 M.N.\nEfectivo M.N.: 100.00\nPago: $ 100.00|Cambio: $ 35.00\nCadena Comercial Oxxo, S.A. de C.V.'), { total: 65, fecha: '2026-12-27', tienda: 'Oxxo', pago: 'efectivo' }, 'razón social al final');
es(lee('PAPELERIA EL LAPIZ\nTOTAL|20.00\nPAGA TUS SERVICIOS EN OXXO'), { tienda: 'Papeleria el Lapiz' }, 'anuncio de otra tienda');
es(lee(''), { total: null, fecha: null, tienda: null, pago: null }, 'vacío'); es(T.leer(null, HOY), { total: null }, 'nada');
assert.deepStrictEqual([T.importes('16.00% 1,234.50 20.500 12:30 $ 9.99'), T.importes('COLES 10'), T.importes('LS.OO')], [[1234.5, 9.99], [], []]);
const cs = [{ id: 'a', tipo: 'efectivo' }, { id: 'b', tipo: 'debito' }, { id: 'c', tipo: 'credito' }];
assert.deepStrictEqual(['efectivo', 'credito', 'debito', 'tarjeta', null].map((p) => T.cuenta(p, cs)), ['a', 'c', 'b', null, null]);
console.log('ok - ticket.test.js (' + n + ' tickets)');
