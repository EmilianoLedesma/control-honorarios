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
console.log('ok - shared.test.js');
