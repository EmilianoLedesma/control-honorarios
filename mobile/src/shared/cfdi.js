/* GENERADO por scripts/sync-shared.js a partir de web/js/cfdi.js. No editar aquí: cambia el original y corre "npm run sync". */
/* Lee un CFDI 4.0 / 3.3 (XML timbrado por el SAT) y devuelve los datos que usa la app.
 * Solo importa comprobantes de ingreso (TipoDeComprobante = "I") en pesos. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Cfdi = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

  function parse(texto, ParserCtor) {
    const Parser = ParserCtor || (typeof DOMParser !== 'undefined' ? DOMParser : null);
    if (!Parser) return { error: 'Este navegador no puede leer XML.' };
    const doc = new Parser().parseFromString(texto, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) return { error: 'El archivo no es un XML válido.' };

    const all = (root, name) => Array.from(root.getElementsByTagNameNS('*', name));
    const comp = all(doc, 'Comprobante')[0];
    if (!comp) return { error: 'No parece un CFDI: falta el nodo Comprobante.' };

    const tipo = comp.getAttribute('TipoDeComprobante');
    if (tipo && tipo !== 'I') return { error: 'Es un comprobante de tipo ' + tipo + '. Solo se importan los de ingreso (I).' };
    const moneda = comp.getAttribute('Moneda');
    if (moneda && moneda !== 'MXN') return { error: 'La moneda es ' + moneda + '. Solo se importan facturas en pesos (MXN).' };

    const timbre = all(doc, 'TimbreFiscalDigital')[0];
    const uuid = timbre ? timbre.getAttribute('UUID') : null;
    if (!uuid) return { error: 'Este XML no trae timbre del SAT, así que todavía no es una factura válida.' };

    const emisor = all(doc, 'Emisor')[0];
    const receptor = all(doc, 'Receptor')[0];

    // Impuestos globales: hijo directo de Comprobante (los de cada concepto quedan fuera).
    const imp = Array.from(comp.childNodes).find((c) => c.nodeType === 1 && c.localName === 'Impuestos');
    let iva = 0, retIsr = 0, retIva = 0;
    if (imp) {
      all(imp, 'Traslado').forEach((n) => { if (n.getAttribute('Impuesto') === '002') iva += Number(n.getAttribute('Importe')) || 0; });
      all(imp, 'Retencion').forEach((n) => {
        const v = Number(n.getAttribute('Importe')) || 0;
        const i = n.getAttribute('Impuesto');
        if (i === '001') retIsr += v; else if (i === '002') retIva += v;
      });
    }

    const subtotal = r2((Number(comp.getAttribute('SubTotal')) || 0) - (Number(comp.getAttribute('Descuento')) || 0));
    const total = r2(Number(comp.getAttribute('Total')) || 0);
    const conceptos = all(doc, 'Concepto').map((c) => c.getAttribute('Descripcion')).filter(Boolean);
    const serie = comp.getAttribute('Serie') || '';
    const folioN = comp.getAttribute('Folio') || '';

    return {
      uuid,
      fecha: String(comp.getAttribute('Fecha') || '').slice(0, 10),
      folio: (serie + folioN) || '',
      subtotal, iva: r2(iva), retIsr: r2(retIsr), retIva: r2(retIva), total,
      metodoPago: comp.getAttribute('MetodoPago') || '', formaPago: comp.getAttribute('FormaPago') || '',
      concepto: conceptos.join('; '),
      emisorRfc: emisor ? emisor.getAttribute('Rfc') : '',
      receptor: receptor ? {
        rfc: receptor.getAttribute('Rfc') || '',
        nombre: receptor.getAttribute('Nombre') || '',
        cp: receptor.getAttribute('DomicilioFiscalReceptor') || '',
        regimen: receptor.getAttribute('RegimenFiscalReceptor') || '',
        uso: receptor.getAttribute('UsoCFDI') || '',
      } : null,
    };
  }

  return { parse };
});
