# Control de honorarios (RESICO)

App web estática para llevar tus facturas, cobros y el cálculo mensual de ISR e IVA como persona física en RESICO. Sin build: HTML + CSS + JS, y Supabase como base de datos.

> Es una herramienta de control y cálculo estimado. No timbra facturas ni presenta declaraciones: eso lo haces en el facturador gratuito y el portal del SAT. Confirma los números con tu contador o con el SAT.

## Cómo se ve
Capturas con datos de ejemplo (el botón "Ver con datos de ejemplo" de la pantalla inicial las reproduce sin conectar nada).

**Resumen:** lo cobrado del mes, lo que falta por cobrar, cuánto apartar para impuestos, el avance contra el tope anual y las declaraciones pendientes.
![Resumen](docs/01-resumen.png)

**Facturas:** lista con estado, cobros, importación de XML timbrado y exportación a CSV/JSON.
![Facturas](docs/02-facturas.png)

**Nueva factura:** al capturar el monto muestra al instante IVA, retenciones y cuánto te depositan.
![Nueva factura](docs/06-nueva-factura.png)

**Declaración mensual:** ISR RESICO e IVA del mes, con retenciones, IVA acreditable y la fecha límite.
![Declaración](docs/03-declaracion.png)

**Borrador SAT:** datos listos para copiar al facturador gratuito.
![Borrador SAT](docs/04-borrador-sat.png)

**Ajustes:** tus datos, clientes y las tasas (editables si cambian).
![Ajustes](docs/05-ajustes.png)

## 1. Crear el proyecto en Supabase
1. Crea una cuenta en supabase.com y un proyecto nuevo (plan Free).
2. En **SQL Editor**, pega y ejecuta todo `supabase/schema.sql`.
3. En **Authentication → Users**, crea tu usuario con correo y contraseña (marca "Auto confirm").
4. En **Authentication → Sign In / Providers**, desactiva "Allow new users to sign up" para que nadie más se registre.
5. En **Project Settings → API**, copia la *Project URL* y la clave **anon / publishable**.

## 2. Configurar con variables de entorno
Copia `.env.example` a `.env` y llena `SUPABASE_URL` y `SUPABASE_ANON_KEY`. **Nunca** uses la clave `service_role` ni `secret` (el build las rechaza): la clave anon es pública y la protegen las políticas RLS del esquema.

Local: `npm run dev` (genera `dist/` con tu configuración y lo sirve en http://localhost:8000).

El repo no guarda tus claves: `scripts/build.js` las inyecta en `dist/js/config.js` al hacer build.

## 3. Publicar gratis
Conecta el repositorio de GitHub a uno de estos, con Build command `node scripts/build.js` y carpeta de salida `dist`, y define `SUPABASE_URL` y `SUPABASE_ANON_KEY` en sus variables de entorno:
- **Vercel** (ya trae `vercel.json`): Hobby es para uso personal no comercial; revisa sus términos si facturas con tu actividad.
- **Cloudflare Pages** (alternativa sin esa restricción).

## 4. Cuidados del plan Free de Supabase
- El proyecto se **pausa tras una semana sin actividad**; se reactiva desde el panel. Si quieres evitarlo, activa `.github/workflows/keepalive.yml` (agrega los secrets `SUPABASE_URL` y `SUPABASE_ANON_KEY` en GitHub).
- El plan Free **no tiene respaldos**. Descarga seguido tu respaldo desde la pestaña Facturas (JSON y CSV).

## 5. Uso mensual
1. **Facturas → Nueva factura** (o importa el XML timbrado). 
2. En **Borrador SAT** copia los datos al facturador gratuito, timbra y descarga el XML; impórtalo para ligarlo.
3. Registra el cobro cuando te depositen.
4. En **Declaración** revisa el mes y declara en el portal a más tardar el día 17 del mes siguiente (si cae en fin de semana, pasa al lunes; la app no conoce días festivos).
5. Si un mes no cobras nada, declara en ceros o presenta aviso de suspensión.

## Supuestos del cálculo
- ISR RESICO sobre lo **cobrado**, sin IVA y sin deducciones, con la tabla mensual editable en Ajustes (1.00 %, 1.10 %, 1.50 %, 2.00 %, 2.50 %).
- Retención de ISR de 1.25 % cuando paga una persona moral; IVA 16 %; retención de IVA de 2/3 (10.6667 %) si aplica. Verifica con tu área administrativa qué te retienen realmente.
- El IVA acreditable se captura a mano por mes (solo gastos de tu actividad con CFDI válido).

## Pruebas
`node tests/calc.test.js` (cálculo). `tests/ui.smoke.js` requiere jsdom: `NODE_PATH=<ruta a node_modules> node tests/ui.smoke.js`.
