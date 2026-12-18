# Control de honorarios (RESICO)

App web estática para llevar tus facturas, cobros y el cálculo mensual de ISR e IVA como persona física en RESICO. Sin build: HTML + CSS + JS, y Supabase como base de datos.

> Es una herramienta de control y cálculo estimado. No timbra facturas ni presenta declaraciones: eso lo haces en el facturador gratuito y el portal del SAT. Confirma los números con tu contador o con el SAT.

## Cómo se ve
Pensada para usarse desde el teléfono (barra inferior, hojas deslizables y tarjetas); en pantallas grandes se centra en una columna. Capturas con datos de ejemplo (el botón "Ver con datos de ejemplo" de la pantalla inicial las reproduce sin conectar nada). Detalles del diseño en [DESIGN.md](DESIGN.md).

<p>
<img src="docs/01-inicio.png" width="200" alt="Inicio: cuánto apartar para el SAT">
<img src="docs/02-facturas.png" width="200" alt="Facturas con filtros">
<img src="docs/03-declarar.png" width="200" alt="Declaración mensual ISR e IVA">
<img src="docs/04-sat.png" width="200" alt="Borrador para el facturador del SAT">
<img src="docs/05-ajustes.png" width="200" alt="Ajustes">
<img src="docs/06-nueva-factura.png" width="200" alt="Nueva factura">
</p>

Puedes añadirla a la pantalla de inicio del teléfono (Compartir → "Añadir a pantalla de inicio") y se abre como una app.

## 1. Crear el proyecto en Supabase
1. Crea una cuenta en supabase.com y un proyecto nuevo (plan Free).
2. En **SQL Editor**, pega y ejecuta todo `supabase/schema.sql`.
3. La app permite **crear cuenta** (correo y contraseña), **recuperar contraseña** y **borrar mi cuenta** (Ajustes). Cada persona solo ve sus datos (RLS). En **Authentication → Sign In / Providers** deja activo "Allow new users to sign up" y el proveedor Email.
4. En **Authentication → URL Configuration**, pon tu URL publicada en *Site URL* y en *Redirect URLs* (también `http://localhost:8000` para desarrollo): ahí regresan los enlaces de confirmar correo y recuperar contraseña. El correo integrado de Supabase tiene un límite de envíos por hora; configura un SMTP propio si crece el uso.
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


## Estructura web
- `/` es la landing; la app vive en `/app/`. En Supabase → Authentication → URL Configuration agrega `https://TU-DOMINIO/app/` (o el comodín `https://TU-DOMINIO/**`) en Redirect URLs.
- Escritorio (≥1024 px): barra lateral y cuadrícula. Móvil: barra inferior flotante.
