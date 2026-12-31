# CLAUDE.md — Diecisiete (control de honorarios RESICO)

App personal para controlar facturas por honorarios en RESICO (ISR mensual sobre lo cobrado, IVA, retenciones).
Web estática (HTML/CSS/JS sin framework ni bundler) + Supabase (Postgres con RLS por `user_id`).
Objetivo en curso: multiusuario (cada persona solo ve sus datos) y app nativa React Native + Expo en `mobile/`, reutilizando `web/js/calc.js` y `web/js/cfdi.js`.

## Reglas
- **Secretos**: nunca claves `service_role` ni `secret` en el código. `.env` no se sube a git (solo `.env.example`). Solo la clave anon/publishable, protegida por RLS.
- **Retención de IVA**: no se asume. Es por cliente (`clientes.ret_isr`, `clientes.ret_iva`): unos retienen solo ISR 1.25 %, otros ISR + 2/3 de IVA. Si hay XML timbrado, manda el XML (`Cfdi.parse`), no la tasa de Ajustes.
- **Pasos pequeños** con commits claros (mensaje en español, imperativo, una idea por commit).
- **Cálculos**: tras tocar `web/js/calc.js` o `web/js/cfdi.js`, correr `node tests/calc.test.js`.
- **Preguntar antes de** borrar archivos o cambiar el esquema de la base (`supabase/schema.sql`).
- Texto de usuario siempre por `esc()` al armar HTML. UI en español de México.

## Mapa del proyecto
| Ruta | Qué es |
|---|---|
| `web/index.html` | Landing pública (indexable), estilos en `web/css/landing.css`; imágenes en `web/img/` |
| `web/app/index.html` | La app (una sola página, `noindex`); carga scripts en orden: config, supabase, calc, cfdi, store, app, actions. Enlaces de la landing: `app/?registro=1`, `app/?demo=1` |
| `web/js/calc.js` | Cálculo RESICO puro (UMD, testeable en Node): `montos`, `tasaIsr`, `declaracion`, `limite17`, fechas. Reutilizable en mobile |
| `web/js/cfdi.js` | Parser de CFDI 3.3/4.0 (`Cfdi.parse(xml, ParserCtor)`); solo tipo I en MXN. Reutilizable en mobile |
| `web/js/finanzas.js` | Finanzas personales, cálculo puro: saldos, disponible, pagos fijos, metas, CSV del banco. Reutilizable en mobile |
| `web/js/ticket.js` | Lee total, fecha, tienda y forma de pago del texto de un ticket (puro; ante la duda, null). Hoy lo usa la app; el texto lo reconoce `mobile/modules/leer-texto` (ML Kit, sin internet) |
| `web/js/dinero.js` | Sección Dinero: vistas, modales y acciones (se registran en `actions.js`) |
| `web/js/store.js` | Capa de datos: modo `remote` (Supabase) o `memory` (demo). La UI solo usa `Store.*` |
| `web/js/app.js` | Vistas (devuelven HTML): resumen, facturas, declaración, borrador SAT, ajustes |
| `web/js/actions.js` | Eventos (`data-act`), modales, acceso (login/registro/recuperar), importar XML, exportar |
| `web/js/config.js` | Placeholder; `scripts/build.js` lo regenera en `dist/` con las variables de entorno |
| `web/css/styles.css` | Tema "Crema" de la app (ver `docs/DESIGN.md`); móvil con barra inferior, ≥1024px barra lateral y cuadrícula |
| `supabase/schema.sql` | Tablas `settings`, `clientes`, `facturas`, `meses` con RLS "propios" + funciones SQL |
| `supabase/finanzas.sql` | Tablas de Dinero: `cuentas`, `fijos`, `metas`, `movimientos`, `presupuestos`. Se corre aparte de `schema.sql`; sin ellas la app funciona y Dinero avisa |
| `scripts/build.js` | Genera `dist/` e inyecta `SUPABASE_URL`/`SUPABASE_ANON_KEY`; rechaza claves secretas |
| `tests/calc.test.js` | Pruebas de cálculo (`npm test`); `tests/ui.smoke.js` requiere jsdom |
| `mobile/` | App Android Expo + TypeScript (ver `mobile/README.md`) |

## Comandos
- `npm run dev` — build + servidor en http://localhost:8000
- `node tests/calc.test.js` — pruebas de cálculo
- `node scripts/build.js` — genera `dist/` desde `web/` (Cloudflare publica `dist/` con `wrangler.jsonc`; no cambiar esa ruta)
