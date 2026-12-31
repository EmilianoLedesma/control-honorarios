#!/usr/bin/env node
// Copia la lógica compartida de la web (../web/js) a src/shared sin editar los originales.
//  - calc.js, recurrente.js, finanzas.js y ticket.js: copia exacta.
//  - cfdi.js: igual, salvo `comp.children` -> childNodes filtrado a elementos (React Native/xmldom no tiene .children).
// Uso: node scripts/sync-shared.js          (escribe src/shared)
//      node scripts/sync-shared.js --check  (falla si src/shared está desfasado)
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', '..', 'web', 'js'), dst = path.join(__dirname, '..', 'src', 'shared');

const CHILDREN = "Array.from(comp.children).find((c) => c.localName === 'Impuestos')";
const CHILD_NODES = "Array.from(comp.childNodes).find((c) => c.nodeType === 1 && c.localName === 'Impuestos')";

function build() {
  const head = (f) => `/* GENERADO por scripts/sync-shared.js a partir de web/js/${f}. No editar aquí: cambia el original y corre "npm run sync". */\n`;
  const calc = fs.readFileSync(path.join(src, 'calc.js'), 'utf8');
  let cfdi = fs.readFileSync(path.join(src, 'cfdi.js'), 'utf8');
  if (!cfdi.includes(CHILDREN)) throw new Error('web/js/cfdi.js cambió: no encuentro `' + CHILDREN + '`. Actualiza scripts/sync-shared.js.');
  cfdi = cfdi.replace(CHILDREN, CHILD_NODES);
  const finanzas = fs.readFileSync(path.join(src, 'finanzas.js'), 'utf8');
  const recurrente = fs.readFileSync(path.join(src, 'recurrente.js'), 'utf8');
  const ticket = fs.readFileSync(path.join(src, 'ticket.js'), 'utf8');
  return { 'calc.js': head('calc.js') + calc, 'cfdi.js': head('cfdi.js') + cfdi, 'recurrente.js': head('recurrente.js') + recurrente, 'finanzas.js': head('finanzas.js') + finanzas, 'ticket.js': head('ticket.js') + ticket };
}

const files = build();
if (process.argv.includes('--check')) {
  const bad = Object.keys(files).filter((f) => { try { return fs.readFileSync(path.join(dst, f), 'utf8') !== files[f]; } catch (e) { return true; } });
  if (bad.length) { console.error('src/shared desfasado: ' + bad.join(', ') + '. Corre "npm run sync".'); process.exit(1); }
  console.log('src/shared al día');
} else {
  fs.mkdirSync(dst, { recursive: true });
  for (const f of Object.keys(files)) fs.writeFileSync(path.join(dst, f), files[f]);
  console.log('Sincronizado: ' + Object.keys(files).join(', '));
}
