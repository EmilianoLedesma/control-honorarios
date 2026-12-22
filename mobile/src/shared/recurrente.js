/* GENERADO por scripts/sync-shared.js a partir de web/js/recurrente.js. No editar aquí: cambia el original y corre "npm run sync". */
/* Factura mensual recurrente: lógica pura (UMD, testeable en Node).
 * Toma la última factura de un cliente y arma el borrador del mes en curso:
 * mismo cliente, mismo honorario, mismas retenciones y el concepto con el mes y el año al día.
 * No guarda nada ni toca la base de datos: solo devuelve los valores con los que se llena el formulario. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Recurrente = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const NOMBRES = MESES.join('|');
  // "septiembre", "septiembre del 2026", "SEPTIEMBRE DE 2026"
  const RE_MES = new RegExp('\\b(' + NOMBRES + ')\\b(\\s+(?:del?)\\s+)?(\\d{4})?', 'gi');

  const mesDe = (fecha) => String(fecha || '').slice(0, 7);

  // Respeta cómo estaba escrito: MAYÚSCULAS, Capitalizado o minúsculas.
  function conEstilo(orig, nuevo) {
    if (orig === orig.toUpperCase()) return nuevo.toUpperCase();
    if (orig[0] === orig[0].toUpperCase()) return nuevo[0].toUpperCase() + nuevo.slice(1);
    return nuevo;
  }

  /** Meses distintos que menciona un texto, en minúsculas. */
  const mesesEn = (texto) => [...new Set(Array.from(String(texto || '').matchAll(RE_MES), (m) => m[1].toLowerCase()))];

  /** Cambia el mes (y el año que lo acompaña) de un texto al mes `mes` ('AAAA-MM'). Si no hay mes escrito, o hay más de uno, lo deja igual. */
  function moverMes(texto, mes) {
    const [anio, m] = String(mes).split('-');
    const nombre = MESES[Number(m) - 1];
    if (!nombre || !texto) return texto || '';
    if (mesesEn(texto).length !== 1) return String(texto); // "enero a marzo": no se adivina, lo cambia la persona
    return String(texto).replace(RE_MES, (_, mm, de, yy) => conEstilo(mm, nombre) + (de || '') + (yy ? anio : ''));
  }

  /** Borrador sin timbrar al que corresponde un XML: mismo folio o mismo honorario, del mismo cliente.
   * Por monto solo acepta fechas a `maxDias` o menos: con un pago fijo mensual, un borrador lejano es de otro mes. */
  function borradorParaXml(facturas, xml, clienteId, maxDias) {
    if (!clienteId) return null;
    const dias = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5, tope = maxDias == null ? 20 : maxDias;
    const libres = (facturas || []).filter((f) => !f.uuid_cfdi && !f.cancelada && f.cliente_id === clienteId);
    return (xml.folio && libres.find((f) => f.folio === xml.folio)) ||
      libres.filter((f) => Math.abs(f.subtotal - xml.subtotal) < 0.01 && dias(f.fecha, xml.fecha) <= tope)
        .sort((a, b) => dias(a.fecha, xml.fecha) - dias(b.fecha, xml.fecha))[0] || null;
  }

  /** La factura viva más reciente de un cliente (por fecha de emisión). */
  function ultimaDelCliente(facturas, clienteId) {
    const vivas = (facturas || []).filter((f) => !f.cancelada && f.cliente_id === clienteId && f.fecha);
    vivas.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
    return vivas[0] || null;
  }

  /**
   * Clientes a los que ya les toca facturar este mes: tienen una factura anterior,
   * ninguna emitida en el mes en curso y su última factura no es de hace más de `maxMeses` meses.
   * Devuelve [{ cliente_id, base }] con la factura base de cada uno, la más reciente primero.
   */
  function pendientes(facturas, hoy, maxMeses) {
    const mes = mesDe(hoy), tope = maxMeses == null ? 3 : maxMeses;
    const ids = [...new Set((facturas || []).filter((f) => !f.cancelada && f.cliente_id).map((f) => f.cliente_id))];
    const out = [];
    for (const id of ids) {
      const base = ultimaDelCliente(facturas, id);
      if (!base || mesDe(base.fecha) >= mes) continue;
      const [y1, m1] = mesDe(base.fecha).split('-').map(Number), [y2, m2] = mes.split('-').map(Number);
      if ((y2 - y1) * 12 + (m2 - m1) > tope) continue;
      out.push({ cliente_id: id, base });
    }
    return out.sort((a, b) => (a.base.fecha < b.base.fecha ? 1 : -1));
  }

  /** Valores del formulario de la factura de este mes, a partir de la anterior. */
  function borradorDe(base, hoy, folio) {
    return {
      cliente_id: base.cliente_id,
      fecha: hoy,
      folio: folio == null ? '' : String(folio),
      concepto: moverMes(base.concepto, mesDe(hoy)),
      monto: base.subtotal,          // siempre el honorario sin IVA: da el mismo neto que la anterior
      iva_incluido: false,
      ret_isr_on: !!base.ret_isr_on,
      ret_iva_on: !!base.ret_iva_on,
      fecha_cobro: null,
      notas: '',
      sat: Object.assign({}, base.sat || {}),
    };
  }

  /** Asunto y texto del correo para mandar la factura al cliente. */
  function mensajeCliente(f, emisor, money) {
    const mes = mesDe(f.fecha), [y, m] = mes.split('-');
    // El periodo es el del concepto si nombra un solo mes (se puede facturar en octubre lo de septiembre); si no, el de emisión.
    const enConcepto = mesesEn(f.concepto), i = enConcepto.length === 1 ? MESES.indexOf(enConcepto[0]) : Number(m) - 1;
    const anio = i > Number(m) - 1 ? Number(y) - 1 : y;
    const periodo = MESES[i] ? MESES[i] + ' de ' + anio : '';
    const asunto = 'Factura ' + (f.folio ? f.folio + ' · ' : '') + (emisor || 'Honorarios') + (periodo ? ' · ' + periodo : '');
    const lineas = ['Buen día,', '', 'Adjunto la factura (XML y PDF)' + (periodo ? ' correspondiente a ' + periodo : '') + '.'];
    if (f.concepto) lineas.push('', 'Concepto: ' + f.concepto);
    lineas.push('Total: ' + money(f.total));
    if (f.uuid_cfdi) lineas.push('Folio fiscal: ' + f.uuid_cfdi);
    lineas.push('', 'Quedo atento a cualquier observación.', 'Saludos' + (emisor ? ',' : '.'));
    if (emisor) lineas.push(emisor);
    return { asunto, cuerpo: lineas.join('\n') };
  }

  return { MESES, moverMes, mesesEn, borradorParaXml, ultimaDelCliente, pendientes, borradorDe, mensajeCliente };
});
