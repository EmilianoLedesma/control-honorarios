// node tests/shared.test.js — la lógica compartida funciona con xmldom (como en React Native) y calc.js no cambió.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { DOMParser } = require('@xmldom/xmldom');
const Cfdi = require('../src/shared/cfdi.js'), Calc = require('../src/shared/calc.js');

// calc.js se copia tal cual (salvo la cabecera).
const orig = fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'js', 'calc.js'), 'utf8');
assert.ok(fs.readFileSync(path.join(__dirname, '..', 'src', 'shared', 'calc.js'), 'utf8').endsWith(orig), 'calc.js distinto del original');

// CFDI 4.0 sintético: solo ISR retenido 1.25 % (cliente sin retención de IVA) y con IVA trasladado.
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="4.0" Serie="A" Folio="7" Fecha="2026-12-01T10:00:00" SubTotal="1000.00" Total="1147.50" Moneda="MXN" TipoDeComprobante="I">
  <cfdi:Emisor Rfc="AAA010101AAA"/>
  <cfdi:Receptor Rfc="BBB010101BBB" Nombre="Cliente" DomicilioFiscalReceptor="76000" RegimenFiscalReceptor="603" UsoCFDI="G03"/>
  <cfdi:Conceptos><cfdi:Concepto Descripcion="Honorarios"><cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado Impuesto="002" Importe="160.00"/></cfdi:Traslados></cfdi:Impuestos></cfdi:Concepto></cfdi:Conceptos>
  <cfdi:Impuestos>
    <cfdi:Retenciones><cfdi:Retencion Impuesto="001" Importe="12.50"/></cfdi:Retenciones>
    <cfdi:Traslados><cfdi:Traslado Impuesto="002" Importe="160.00"/></cfdi:Traslados>
  </cfdi:Impuestos>
  <cfdi:Complemento><tfd:TimbreFiscalDigital UUID="00000000-0000-0000-0000-000000000001"/></cfdi:Complemento>
</cfdi:Comprobante>`;
const r = Cfdi.parse(xml, DOMParser);
assert.ifError(r.error);
assert.strictEqual(r.uuid, '00000000-0000-0000-0000-000000000001');
assert.strictEqual(r.folio, 'A7');
assert.strictEqual(r.subtotal, 1000);
assert.strictEqual(r.iva, 160);       // solo el traslado global, no el del concepto
assert.strictEqual(r.retIsr, 12.5);
assert.strictEqual(r.retIva, 0);      // el XML manda: no hay retención de IVA
assert.strictEqual(Calc.r2(r.subtotal + r.iva - r.retIsr - r.retIva), 1147.5);
assert.strictEqual(typeof Calc.estadoMes, 'function');       // el sync trae las funciones de cumplimiento
assert.strictEqual(typeof Calc.avisosPendientes, 'function');
// Factura mensual: misma lógica que la web, con las fechas y conceptos de la app.
const R = require('../src/shared/recurrente.js');
const f = (id, fecha, o) => ({ id, fecha, folio: '', cliente_id: 'c1', concepto: 'Servicios de noviembre de 2026', subtotal: 1000, total: 1147.5, ret_isr_on: true, ret_iva_on: false, uuid_cfdi: null, cancelada: false, sat: { claveProd: '80101500' }, ...o });
const [p] = R.pendientes([f('a', '2026-11-05')], '2026-12-22');
assert.deepStrictEqual([p.base.id, R.borradorDe(p.base, '2026-12-22', 2).concepto, R.borradorDe(p.base, '2026-12-22', 2).sat.claveProd], ['a', 'Servicios de diciembre de 2026', '80101500']);
assert.strictEqual(R.pendientes([f('a', '2026-11-05'), f('b', '2026-12-01')], '2026-12-22').length, 0);
assert.strictEqual(R.borradorParaXml([f('a', '2026-09-05')], r, 'c1'), null, 'el XML no se une con el borrador de otro mes');
assert.strictEqual(R.borradorParaXml([f('a', '2026-09-05'), f('b', '2026-12-03')], r, 'c1').id, 'b');
assert.ok(R.mensajeCliente(f('a', '2026-11-05'), 'Emisor', String).asunto.includes('noviembre de 2026'));
console.log('ok - shared.test.js');
