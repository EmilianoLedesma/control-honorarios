const assert = require('assert');
const C = require('../web/js/calc.js'), F = require('../web/js/finanzas.js');
let n = 0; const t = (nombre, fn) => { fn(); n++; console.log('ok - ' + nombre); };
const cfg = C.config({}), D = (o) => Object.assign(F.vacio(), o);
const mov = (o) => Object.assign({ id: Math.random() + '', tipo: 'gasto', fecha: '2027-01-10', monto: 100, categoria: 'Despensa', nota: '', cuenta_id: null, destino_id: null, fijo_id: null, periodo: null, meta_id: null, iva: 0 }, o);
const fac = (o) => Object.assign({ id: 'f1', fecha: '2027-01-05', fecha_cobro: '2027-01-15', subtotal: 20000, iva: 3200, ret_isr: 250, ret_iva: 0, total: 22950, cancelada: false, cliente_nombre: 'Plantel' }, o);
const fijo = (o) => Object.assign({ id: 'r', nombre: 'Renta', monto: 5000, categoria: 'Casa', dia: 1, cada: 1, inicio: '2027-01', fin: null }, o);

t('fijos: cada cuántos meses, fin y día 31 en meses cortos', () => {
  const luz = fijo({ cada: 2 });
  assert.deepStrictEqual(['2026-12', '2027-01', '2027-02', '2027-03'].map((m) => F.tocaEnMes(luz, m)), [false, true, false, true]);
  const msi = fijo({ inicio: '2027-01', fin: F.finDe('2027-01', 6, 1) });
  assert.strictEqual(msi.fin, '2027-06'); assert.strictEqual(F.pagosDe(msi), 6); assert.strictEqual(F.tocaEnMes(msi, '2027-07'), false);
  assert.strictEqual(F.finDe('2026-11', 3, 1), '2027-01'); assert.strictEqual(F.finDe('2027-01', 1, 1), '2027-01'); assert.strictEqual(F.finDe('2027-01', 3, 2), '2027-05');
  assert.strictEqual(F.diaEn('2027-02', 31), '2027-02-28');
});
t('fijos pendientes: arrastra el mes pasado y se quita al pagar ese mes', () => {
  const d = D({ fijos: [fijo({})] });
  assert.deepStrictEqual(F.fijosPendientes(d, '2027-02-03').map((p) => [p.mes, p.dias]), [['2027-01', -33], ['2027-02', -2]]);
  d.movimientos.push(mov({ fijo_id: 'r', periodo: '2027-01', fecha: '2027-02-02', monto: 5000 })); // pagó enero en febrero
  assert.deepStrictEqual(F.fijosPendientes(d, '2027-02-03').map((p) => p.mes), ['2027-02']);
});
t('saldos: gasto, ingreso, traspaso, tarjeta; lo anterior a "desde" no cuenta', () => {
  const cu = (id, tipo, s, o) => Object.assign({ id, nombre: id, tipo, saldo_inicial: s, desde: '2027-01-10' }, o);
  const d = D({ cuentas: [cu('b', 'debito', 1000, { recibe_cobros: true }), cu('t', 'credito', -500), cu('e', 'efectivo', 0)], movimientos: [
    mov({ cuenta_id: 'b', monto: 50, fecha: '2027-01-09' }), mov({ cuenta_id: 'b', monto: 100, fecha: '2027-01-10' }), mov({ cuenta_id: 't', monto: 300 }),
    mov({ tipo: 'traspaso', cuenta_id: 'b', destino_id: 't', monto: 400, fecha: '2027-01-12' }), mov({ tipo: 'traspaso', cuenta_id: 'b', destino_id: 'e', monto: 200, fecha: '2027-01-12' })] });
  assert.deepStrictEqual(F.saldos(d, [], []), { b: 300, t: -400, e: 200 });
  assert.strictEqual(F.saldos(d, [fac()], []).b, 23250);                                   // el cobro cae solo
  assert.strictEqual(F.saldos(d, [fac({ fecha_cobro: '2027-01-10' })], []).b, 300);         // mismo día: ya estaba en el saldo
  assert.strictEqual(F.saldos(d, [fac({ cancelada: true })], []).b, 300);
  assert.strictEqual(F.saldos(d, [fac()], [{ mes: '2027-01', declarada: true, fecha_pago: '2027-02-10', monto_pagado: 3200 }]).b, 20050); // y el SAT sale solo
});
t('resumen del mes: el SAT se resta una vez y no es gasto; traspasos no cuentan', () => {
  const d = D({ movimientos: [mov({ monto: 500 }), mov({ monto: 250.5, categoria: 'Casa' }), mov({ tipo: 'traspaso', monto: 9999 }), mov({ tipo: 'ahorro', monto: 1000 }), mov({ tipo: 'ingreso', monto: 300 })] });
  const r = F.resumenMes('2027-01', d, [fac()], [{ mes: '2026-12', declarada: true, fecha_pago: '2027-01-12', monto_pagado: 777 }], cfg);
  assert.deepStrictEqual([r.ingresos, r.honorarios, r.sat, r.gastos, r.ahorro, r.queda], [23250, 22950, 3200, 750.5, 1000, 18299.5]);
  assert.deepStrictEqual(r.porCategoria.map((c) => c.categoria), ['Despensa', 'Casa']);
});
t('disponible con cuentas: resta tarjeta, SAT, fijos y metas; la cuenta de ahorro cubre las metas', () => {
  const base = { cuentas: [{ id: 'b', tipo: 'debito', saldo_inicial: 30000, desde: '2027-01-20' }, { id: 't', tipo: 'credito', saldo_inicial: -2000, desde: '2027-01-20' }], fijos: [fijo({ dia: 28 })], metas: [{ id: 'g', nombre: 'Viaje', objetivo: 9000 }], movimientos: [mov({ tipo: 'ahorro', meta_id: 'g', monto: 3000 })] };
  const a = F.disponible(D(base), [fac()], [], cfg, '2027-01-22');
  assert.strictEqual(a.modo, 'cuentas'); assert.strictEqual(a.total, 30000 - 2000 - 3200 - 5000 - 3000); assert.strictEqual(a.dias, 10); assert.strictEqual(a.porDia, 1680);
  base.cuentas.push({ id: 'h', tipo: 'ahorro', saldo_inicial: 2500, desde: '2027-01-20' });
  assert.strictEqual(F.disponible(D(base), [fac()], [], cfg, '2027-01-22').total, 30000 - 2000 - 3200 - 5000 - 500);
  const pagado = [{ mes: '2027-01', declarada: true, fecha_pago: '2027-02-10', monto_pagado: 3200 }];
  assert.strictEqual(F.satPendiente([fac()], pagado, cfg, '2027-02-11'), 0); assert.strictEqual(F.satPendiente([fac()], [], cfg, '2027-02-11'), 3200);
  assert.strictEqual(F.satPendiente([fac()], [], cfg, '2027-01-14'), 0); // cobro con fecha futura
});
t('disponible sin cuentas: usa lo que entró en el mes; en negativo no propone gasto diario', () => {
  const d = D({ movimientos: [mov({ monto: 500 })], fijos: [fijo({})] });
  const a = F.disponible(d, [fac()], [], cfg, '2027-01-31'); assert.deepStrictEqual([a.modo, a.total, a.dias, a.porDia], ['mes', 14250, 1, 14250]);
  const b = F.disponible(d, [], [], cfg, '2027-01-31'); assert.deepStrictEqual([b.total, b.porDia], [-5500, 0]);
  assert.strictEqual(F.disponible(D({}), [], [], cfg, '2027-01-31').total, 0);
});
t('metas y presupuestos', () => {
  const d = D({ metas: [{ id: 'g', objetivo: 1000, fecha: '2027-04-30' }, { id: 'h', objetivo: 100, fecha: '2027-01-01' }], movimientos: [mov({ tipo: 'ahorro', meta_id: 'g', monto: 500 }), mov({ tipo: 'ahorro', meta_id: 'g', monto: -100 }), mov({ monto: 900 })], presupuestos: [{ categoria: 'Despensa', monto: 800 }, { categoria: 'Ropa', monto: 100 }] });
  const [g, h] = F.metas(d, '2027-01-15'); assert.deepStrictEqual([g.ahorrado, g.falta, g.pct, g.porMes, g.vencida, h.vencida], [400, 600, 40, 200, false, true]);
  const p = F.presupuestos('2027-01', d); assert.deepStrictEqual(p.map((x) => [x.categoria, x.gastado, x.resta]), [['Despensa', 900, -100], ['Ropa', 0, 100]]);
});
t('próximos: atrasados primero, tarjeta solo si debes, y mira el mes que sigue', () => {
  const d = D({ cuentas: [{ id: 't', nombre: 'Tarjeta', tipo: 'credito', saldo_inicial: -800, desde: '2027-01-01', dia_pago: 3 }, { id: 'u', nombre: 'Otra', tipo: 'credito', saldo_inicial: 0, desde: '2027-01-01', dia_pago: 3 }], fijos: [fijo({ dia: 5 }), fijo({ id: 'n', nombre: 'Netflix', dia: 20 })] });
  assert.deepStrictEqual(F.proximos(d, [], [], '2027-01-25', 15).map((p) => [p.nombre, p.fecha]), [['Renta', '2027-01-05'], ['Netflix', '2027-01-20'], ['Tarjeta', '2027-02-03'], ['Renta', '2027-02-05']]);
});
t('IVA de gastos y sugerencia de categoría', () => {
  assert.strictEqual(F.ivaDe(1160), 160);
  const d = D({ movimientos: [mov({ iva: 160 }), mov({ iva: 40, fecha: '2027-02-01' }), mov({ nota: 'Tacos Don Beto', categoria: 'Familia' })] });
  assert.strictEqual(F.ivaGastos('2027-01', d), 160);
  assert.deepStrictEqual(['tacos don beto', 'UBER al trabajo', 'Café', 'zzz', 'ab', 'Recibo CFE'].map((x) => F.sugiere(x, d)), ['Familia', 'Transporte', 'Comida fuera', null, null, 'Servicios']);
  assert.ok(F.categorias(D({ movimientos: [mov({ categoria: 'Boda' })] })).includes('Boda'));
});
t('CSV: comillas y fórmulas neutralizadas', () => {
  const l = F.csv([mov({ nota: '=HYPERLINK("x")', cuenta_id: 'b' })], [{ id: 'b', nombre: 'Banco' }]).split('\r\n')[1];
  assert.ok(l.includes('"\'=HYPERLINK(""x"")"') && l.includes('"Banco"') && l.includes('"100"'));
});
t('¿me alcanza?: de contado contra lo disponible, a plazos contra lo que sobra al mes', () => {
  const d = D({ movimientos: [mov({ tipo: 'ingreso', monto: 10000 }), mov({ tipo: 'ingreso', monto: 8000, fecha: '2026-12-10' }), mov({ monto: 6000, fecha: '2026-12-11' })] });
  const a = F.alcanza(d, [], [], cfg, '2027-01-22', 9000, 1); assert.deepStrictEqual([a.ok, a.queda, a.porDia], [true, 1000, 100]);
  assert.strictEqual(F.alcanza(d, [], [], cfg, '2027-01-22', 10000.01, 1).ok, false);
  const m = F.alcanza(d, [], [], cfg, '2027-01-22', 12000, 12); assert.deepStrictEqual([m.mensual, m.sobra, m.queda, m.ok], [1000, 2000, 1000, true]);
  assert.strictEqual(F.alcanza(D({}), [], [], cfg, '2027-01-22', 1200, 12).ok, null); // sin historia no se inventa
});
t('colchón: meses que cubres con lo que hay, sin contar lo del SAT', () => {
  const d = D({ cuentas: [{ id: 'b', tipo: 'debito', saldo_inicial: 23200, desde: '2027-02-01' }], movimientos: [mov({ monto: 8000, fecha: '2027-01-10' })] });
  assert.deepStrictEqual(F.colchon(d, [fac()], [], cfg, '2027-02-05'), { hay: 20000, gasto: 8000, meses: 2.5 }); assert.strictEqual(F.colchon(D({}), [], [], cfg, '2027-02-05'), null);
});
t('avisos: presupuesto casi agotado o pasado, y subidas contra el mismo día del mes', () => {
  const g = (fecha, monto, categoria) => mov({ fecha, monto, categoria });
  const d = D({ presupuestos: [{ categoria: 'Ropa', monto: 100 }, { categoria: 'Casa', monto: 100 }], movimientos: [g('2027-01-05', 150, 'Ropa'), g('2027-01-05', 85, 'Casa'), g('2027-01-06', 1000, 'Despensa'), g('2026-12-06', 500, 'Despensa'), g('2026-12-28', 9000, 'Despensa'), g('2026-11-06', 500, 'Despensa')] });
  assert.deepStrictEqual(F.avisos(d, [], [], cfg, '2027-01-10').map((a) => [a.k, a.categoria, a.monto]), [['pasado', 'Ropa', 50], ['casi', 'Casa', 15], ['subio', 'Despensa', 500]]);
});
t('CSV del banco: cargo/abono, monto con signo, separadores, fechas y renglones basura', () => {
  const a = F.leerCsv('Banco X\nCuenta terminación 1234\nFecha,Concepto,Cargo,Abono,Saldo\n05/01/2027,"OXXO, SUC 1",$85.50,,1\n06/01/2027,SPEI RECIBIDO,,"22,950.00",2\nTotal,,,,\n');
  assert.deepStrictEqual(a.movs, [{ fecha: '2027-01-05', nota: 'OXXO, SUC 1', monto: 85.5, tipo: 'gasto' }, { fecha: '2027-01-06', nota: 'SPEI RECIBIDO', monto: 22950, tipo: 'ingreso' }]); assert.strictEqual(a.malas, 1);
  assert.deepStrictEqual(F.leerCsv('date;description;amount\n2027-01-03;Uber;-120,50\n7/ene/27;Pago;1.300,00').movs.map((m) => [m.fecha, m.monto, m.tipo]), [['2027-01-03', 120.5, 'gasto'], ['2027-01-07', 1300, 'ingreso']]);
  assert.strictEqual(F.leerCsv('Fecha\tDescripción\tImporte\n01/02/2027\tCine\t200').movs[0].tipo, 'gasto'); // una columna sin signos
  assert.ok(F.leerCsv('hola,mundo\n1,2').error); assert.strictEqual(F.leerCsv('Fecha,Monto\n31/02/2027,5').movs.length, 0);
});
t('plan del CSV: no duplica lo capturado, el cobro de la factura ni el SAT', () => {
  const d = D({ movimientos: [mov({ cuenta_id: 'b', fecha: '2027-01-05', monto: 50 })] }), m = (fecha, monto, tipo) => ({ fecha, monto, tipo, nota: 'uber' });
  const p = F.planCsv([m('2027-01-05', 50, 'gasto'), m('2027-01-05', 50, 'gasto'), m('2027-01-17', 22950, 'ingreso'), m('2027-02-10', 3200, 'gasto')], 'b', d, [fac()], [{ mes: '2027-01', fecha_pago: '2027-02-09', monto_pagado: 3200 }]);
  assert.deepStrictEqual(p.map((x) => x.ya), ['Ya capturado', '', 'Es el cobro de una factura', 'Es tu pago al SAT']); assert.strictEqual(p[1].categoria, 'Transporte');
});
console.log('\n' + n + ' pruebas pasaron');
