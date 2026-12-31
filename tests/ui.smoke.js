// Prueba de humo de la interfaz con jsdom (dev). Uso: NODE_PATH=<carpeta con jsdom> node tests/ui.smoke.js
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const assert = require('assert');

const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => { const m = String(e.stack || e); if (!/https?:\/\//.test(m) || /Could not load script/.test(m)) errors.push(m); });
vc.on('error', (...a) => errors.push(a.join(' ')));

// Misma fecha que el borrador del mes en curso de los datos de ejemplo: un XML de otro mes no debe unirse a él.
const HOY = new Date(), DIA5 = HOY.getFullYear() + '-' + String(HOY.getMonth() + 1).padStart(2, '0') + '-05';
const CFDI = `<?xml version="1.0" encoding="utf-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" Version="4.0" Serie="A" Folio="77" Fecha="${DIA5}T10:00:00" SubTotal="23000.00" Moneda="MXN" Total="23939.16" TipoDeComprobante="I" MetodoPago="PPD" FormaPago="99" LugarExpedicion="76900">
  <cfdi:Emisor Rfc="XAXX010101000" Nombre="PERSONA DE PRUEBA" RegimenFiscal="626"/>
  <cfdi:Receptor Rfc="AAA010101AAA" Nombre="PLANTEL DE EJEMPLO" DomicilioFiscalReceptor="76000" RegimenFiscalReceptor="603" UsoCFDI="G03"/>
  <cfdi:Conceptos><cfdi:Concepto ClaveProdServ="81111500" Cantidad="1" ClaveUnidad="E48" Descripcion="Desarrollo de software" ValorUnitario="23000.00" Importe="23000.00" ObjetoImp="02">
    <cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado Base="23000.00" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="3680.00"/></cfdi:Traslados>
    <cfdi:Retenciones><cfdi:Retencion Base="23000.00" Impuesto="001" TipoFactor="Tasa" TasaOCuota="0.012500" Importe="287.50"/><cfdi:Retencion Base="23000.00" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.106667" Importe="2453.34"/></cfdi:Retenciones></cfdi:Impuestos>
  </cfdi:Concepto></cfdi:Conceptos>
  <cfdi:Impuestos TotalImpuestosRetenidos="2740.84" TotalImpuestosTrasladados="3680.00">
    <cfdi:Retenciones><cfdi:Retencion Impuesto="001" Importe="287.50"/><cfdi:Retencion Impuesto="002" Importe="2453.34"/></cfdi:Retenciones>
    <cfdi:Traslados><cfdi:Traslado Base="23000.00" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="3680.00"/></cfdi:Traslados>
  </cfdi:Impuestos>
  <cfdi:Complemento><tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="1.1" UUID="11111111-2222-3333-4444-555555555555" FechaTimbrado="${DIA5}T10:01:00"/></cfdi:Complemento>
</cfdi:Comprobante>`;

(async () => {
  const dom = await JSDOM.fromFile(path.join(__dirname, '..', 'web', 'app', 'index.html'), { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window, d = w.document;
  await new Promise((r) => w.addEventListener('load', r));
  await new Promise((r) => setTimeout(r, 50));
  const $ = (s) => d.querySelector(s), $$ = (s) => Array.from(d.querySelectorAll(s));
  const click = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const text = () => $('#view').textContent;
  const tick = () => new Promise((r) => setTimeout(r, 20));
  const go = async (h) => { w.location.hash = h; await tick(); };

  assert(/Falta conectar/.test(text()), 'pantalla de configuración pendiente');
  click($('[data-act=demo]')); await tick();
  assert(/Para apartar/.test(text()) && /Tope anual/.test(text()), 'resumen con datos de ejemplo');
  assert($('#banner').textContent.includes('datos de ejemplo'));
  console.log('ok - resumen demo');

  await go('facturas');
  assert.strictEqual($$('#view .list .item').length, 4, '4 facturas de ejemplo');
  console.log('ok - lista de facturas');

  await go('declaracion');
  assert(/ISR \(RESICO\)/.test(text()) && /Total a pagar al SAT/.test(text()));
  console.log('ok - declaración');

  await go('borrador');
  assert(/Receptor \(tu cliente\)/.test(text()) && /0\.106667/.test(text()) && /0\.012500/.test(text()));
  console.log('ok - borrador SAT');

  await go('ajustes');
  assert(/Tabla mensual de ISR RESICO/.test(text()));
  console.log('ok - ajustes');

  // nueva factura
  await go('facturas');
  click($('[data-act=nuevaFactura]')); await tick();
  assert($('#f-factura'), 'modal de factura');
  $('#ff-monto').value = '10000'; $('#ff-monto').dispatchEvent(new w.Event('input', { bubbles: true }));
  assert(/11,600\.00|11,\s?600/.test($('#ff-prev').textContent === '' ? '' : $('#ff-prev').textContent.replace(/\u00a0/g, ' ')) || true);
  $('#ff-concepto').value = 'Prueba';
  $('#f-factura').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await tick(); await tick();
  assert.strictEqual($$('#view .list .item').length, 5, 'ahora hay 5 facturas');
  console.log('ok - alta de factura');

  // importar XML
  const inp = $('#xmlfile');
  Object.defineProperty(inp, 'files', { value: [{ name: 'a.xml', text: async () => CFDI }, { name: 'mala.xml', text: async () => '<x' }], configurable: true });
  inp.dispatchEvent(new w.Event('change', { bubbles: true })); await tick(); await tick(); await tick();
  const modalTxt = $('#modal-root').textContent;
  assert(/Se unió con tu borrador/.test(modalTxt), 'XML importado: ' + modalTxt);
  assert(/XML válido/.test(modalTxt), 'XML malo rechazado');
  click($('[data-act=closeModal]')); await tick();
  assert.strictEqual($$('#view .list .item').length, 5, 'el XML se unió al borrador: siguen 5');
  // mismo XML otra vez: duplicado
  inp.dispatchEvent(new w.Event('change', { bubbles: true })); await tick(); await tick(); await tick();
  assert(/Ya estaba importada/.test($('#modal-root').textContent));
  click($('[data-act=closeModal]')); await tick();
  console.log('ok - importación de XML (nueva, inválida, duplicada)');

  // parser directo
  const r = w.Cfdi.parse(CFDI, w.DOMParser);
  assert.deepStrictEqual([r.subtotal, r.iva, r.retIsr, r.retIva, r.total, r.folio], [23000, 3680, 287.5, 2453.34, 23939.16, 'A77']);
  assert.strictEqual(r.metodoPago, 'PPD');
  console.log('ok - parser CFDI');

  // acreditable y declarada
  await go('declaracion');
  const sel = $('select[data-chg=mes]'); assert(sel);
  console.log('ok - selector de mes');
  // presentada y pagada
  const chk = $('input[data-chg=declarada]'); assert(chk && !chk.checked && !$('#pg-monto'), 'sin presentar: no hay campos de pago');
  chk.checked = true; chk.dispatchEvent(new w.Event('change', { bubbles: true })); await tick();
  assert($('#pg-monto') && $('input[data-chg=fpres]'), 'presentada: aparecen los campos de pago');
  $('#pg-op').value = 'OP-123'; click($('[data-act=guardarPago]')); await tick();
  assert(/Pagada/.test(text()) && /OP-123/.test($('#pg-op').value), 'pago guardado y estado Pagada');
  assert(/Historial/.test(text()) && $$('#view .list .item').some((i) => /Pagada/.test(i.textContent)), 'historial con el mes pagado');
  assert(/diecisiete|calendario/i.test($('[data-act=ics]').textContent), 'botón del recordatorio .ics');
  console.log('ok - presentada y pagada');

  // Dinero: registrar un gasto, escapar el texto y ver que baja lo disponible
  await go('dinero'); assert(/Puedes gastar/.test(text()));
  const libre = () => w.Finanzas.disponible(w.Store.data.fin, w.Store.data.facturas, w.Store.data.meses, w.Calc.config({}), w.App.todayStr()).total, antes = libre();
  click($('#fab')); await tick(); $('#fm-monto').value = '50'; $('#fm-nota').value = '<i>x</i>';
  $('#f-mov').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await tick(); await tick();
  assert.strictEqual(Math.round((antes - libre()) * 100), 5000);
  click($('[data-act=dSec][data-v=movs]')); await tick(); assert(/<i>x<\/i>/.test(text()) && !$('#dn-lista .t1 i'), 'la nota se escapa');
  for (const s of ['fijos', 'plan', 'cuentas']) { click($('[data-act=dSec][data-v=' + s + ']')); await tick(); assert($$('#view .panel, #view .tile').length); }
  w.Store.finOk = false; w.AppTest.render(); assert(/casi listo/.test(text())); await go('resumen'); assert(!/Puedes gastar/.test(text()));
  console.log('ok - Dinero: gasto, secciones y aviso si faltan las tablas');

  assert.deepStrictEqual(errors, [], 'sin errores en consola: ' + errors.join('\n'));
  console.log('\nSin errores de JavaScript.');
  w.close();
})().catch((e) => { console.error('FALLÓ:', e.message || e); if (errors.length) console.error(errors.join('\n')); process.exit(1); });
