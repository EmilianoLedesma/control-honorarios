# Diecisiete

Control de honorarios para personas físicas en **RESICO**: lleva tus facturas, tus cobros y el cálculo mensual de ISR e IVA, y sabe cuánto apartar antes del día 17.

Web estática (HTML + CSS + JS, sin framework ni bundler) con Supabase como base de datos. Hay una landing pública en `/` y la app en `/app/`. La app móvil nativa (React Native + Expo, Android) vive aparte en `mobile/`.

> Es una herramienta de control y cálculo estimado. No timbra facturas ni presenta declaraciones: eso lo haces en el facturador gratuito y el portal del SAT. Confirma los números con tu contador o con el SAT.

## Cómo se ve
<p>
<img src="img/app-resumen.webp" width="200" alt="Resumen: cuánto apartar para el SAT">
<img src="img/app-facturas.webp" width="200" alt="Facturas con filtros">
<img src="img/app-declaracion.webp" width="200" alt="Declaración mensual ISR e IVA">
</p>

Móvil primero: barra inferior flotante, hojas deslizables y tarjetas. En pantallas grandes (≥ 1024 px) pasa a barra lateral y cuadrícula. El botón "Ver con datos de ejemplo" abre la app sin conectar nada (`app/?demo=1`). Detalles del diseño en [DESIGN.md](DESIGN.md).

Se puede añadir a la pantalla de inicio (PWA) y tiene un service worker que abre la interfaz sin conexión; los datos sí requieren internet.

## Qué hace
- Registro de facturas y cobros, con clientes y retenciones **por cliente** (ISR 1.25 %, IVA 2/3). La retención de IVA nunca se asume.
- Tres formas de capturar el importe: honorario antes de IVA, con IVA incluido, o **monto neto a depositar** (la app calcula el honorario que lo produce).
- Importar el XML timbrado (CFDI 3.3/4.0, tipo I en MXN): si hay XML, manda el XML y no las tasas de Ajustes.
- Declaración mensual de ISR e IVA, con fecha límite del 17 (si cae en fin de semana pasa al día hábil siguiente), y aviso si repites un folio.
- Borrador de datos para copiar al facturador del SAT.
- Respaldo en JSON y CSV desde la pestaña Facturas.

## 1. Crear el proyecto en Supabase
1. Crea una cuenta en supabase.com y un proyecto nuevo (plan Free).
2. En **SQL Editor**, pega y ejecuta todo `supabase/schema.sql`.
3. La app permite **crear cuenta** (correo y contraseña), **recuperar contraseña** y **borrar mi cuenta** (Ajustes). Cada persona solo ve sus datos (RLS). En **Authentication → Sign In / Providers** deja activo "Allow new users to sign up" y el proveedor Email.
4. En **Authentication → URL Configuration**, pon tu URL publicada en *Site URL* y en *Redirect URLs*: agrega `https://TU-DOMINIO/app/` (o el comodín `https://TU-DOMINIO/**`) y `http://localhost:8000/**` para desarrollo. Ahí regresan los enlaces de confirmar correo y recuperar contraseña. El correo integrado de Supabase tiene un límite de envíos por hora; configura un SMTP propio si crece el uso.
5. En **Project Settings → API**, copia la *Project URL* y la clave **anon / publishable**.

## 2. Configurar con variables de entorno
Copia `.env.example` a `.env` y llena `SUPABASE_URL` y `SUPABASE_ANON_KEY`. **Nunca** uses la clave `service_role` ni `secret` (el build las rechaza): la clave anon es pública y la protegen las políticas RLS.

Local: `npm run dev` (genera `dist/` con tu configuración y lo sirve en http://localhost:8000). La landing queda en `/` y la app en `/app/`.

El repo no guarda tus claves: `scripts/build.js` las inyecta en `dist/js/config.js` al hacer build.

## 3. Publicar gratis
Despliegue actual: **Cloudflare Workers (static assets)**, con `wrangler.jsonc` apuntando a `dist/`. Conecta el repo en Cloudflare con:
- Build command: `node scripts/build.js`
- Variables de entorno: `SUPABASE_URL` y `SUPABASE_ANON_KEY` (solo la clave publishable).
- Cada push a `main` despliega solo.

Alternativas: Cloudflare Pages, o Vercel (trae `vercel.json`; el plan Hobby es para uso personal no comercial, revisa sus términos si facturas con tu actividad).

## 4. Cuidados del plan Free de Supabase
- El proyecto se **pausa tras una semana sin actividad**; se reactiva desde el panel. Para evitarlo, activa `.github/workflows/keepalive.yml` (agrega los secrets `SUPABASE_URL` y `SUPABASE_ANON_KEY` en GitHub).
- El plan Free **no tiene respaldos**. Descarga seguido tu respaldo desde la pestaña Facturas.

## 5. Uso mensual
1. **Facturas → Nueva factura** (o importa el XML timbrado).
2. En **Borrador SAT** copia los datos al facturador gratuito, timbra y descarga el XML; impórtalo para ligarlo.
3. Registra el cobro cuando te depositen.
4. En **Declaración** revisa el mes y declara en el portal a más tardar el día 17 del mes siguiente (la app no conoce días festivos).
5. Si un mes no cobras nada, declara en ceros o presenta aviso de suspensión.

## Supuestos del cálculo
- ISR RESICO sobre lo **cobrado**, sin IVA y sin deducciones, con la tabla mensual editable en Ajustes (1.00 %, 1.10 %, 1.50 %, 2.00 %, 2.50 %).
- Retención de ISR de 1.25 % cuando paga una persona moral; IVA 16 %; retención de IVA de 2/3 (10.6667 %) si aplica. Verifica con tu área administrativa qué te retienen realmente.
- El IVA acreditable se captura a mano por mes (solo gastos de tu actividad con CFDI válido).

## Estructura
| Ruta | Qué es |
|---|---|
| `index.html`, `css/landing.css` | Landing pública |
| `privacidad/` | Aviso de privacidad (borrador, pendiente de revisión legal) |
| `app/index.html`, `css/styles.css` | La app |
| `js/calc.js`, `js/cfdi.js` | Cálculo RESICO y parser de CFDI (puros, reutilizables en móvil) |
| `js/store.js`, `js/app.js`, `js/actions.js` | Datos (Supabase o memoria), vistas y eventos |
| `supabase/schema.sql` | Tablas con RLS por `user_id` y funciones SQL |
| `sw.js`, `manifest.webmanifest` | PWA |
| `mobile/` | App Expo (Android), en desarrollo |

## Pruebas
`npm test` (o `node tests/calc.test.js`) corre las pruebas de cálculo. `tests/ui.smoke.js` requiere jsdom: `NODE_PATH=<ruta a node_modules> node tests/ui.smoke.js`.

## Privacidad
Los datos viven en tu proyecto de Supabase, aislados por usuario. Detalle en [`/privacidad/`](privacidad/index.html).
