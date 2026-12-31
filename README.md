<div align="center">

<img src="web/img/og.png" alt="Diecisiete: cobra, aparta, declara" width="100%">

# Diecisiete

**Facturas, cobros y el cálculo mensual de ISR e IVA en RESICO.**
Cobra. Aparta. Declara.

<p>
<a href="https://control-honorarios.emilianoledesmaledesma.workers.dev"><img src="https://img.shields.io/badge/Ver_sitio-cf4500?style=for-the-badge&logoColor=white" alt="Ver sitio"></a>
<a href="https://control-honorarios.emilianoledesmaledesma.workers.dev/app/?demo=1"><img src="https://img.shields.io/badge/Probar_demo-141413?style=for-the-badge" alt="Probar demo"></a>
</p>

<img src="https://img.shields.io/badge/HTML_·_CSS_·_JS-sin_framework-f37338?style=flat-square" alt="Sin framework">
<img src="https://img.shields.io/badge/Supabase-RLS_por_usuario-3ecf8e?style=flat-square&logo=supabase&logoColor=white" alt="Supabase">
<img src="https://img.shields.io/badge/Cloudflare-Workers-f38020?style=flat-square&logo=cloudflare&logoColor=white" alt="Cloudflare">
<img src="https://img.shields.io/badge/Android-Expo-000020?style=flat-square&logo=expo&logoColor=white" alt="Expo">
<img src="https://img.shields.io/badge/pruebas-13_✓-2ea043?style=flat-square" alt="Pruebas">

</div>

<br>

> [!NOTE]
> Es una herramienta de control y cálculo estimado. No timbra facturas ni presenta declaraciones: eso lo haces en el facturador gratuito y el portal del SAT. Confirma los números con tu contador o con el SAT.

<br>

<div align="center">
<img src="web/img/app-resumen.webp" width="220" alt="Resumen: cuánto apartar">
&nbsp;
<img src="web/img/app-facturas.webp" width="220" alt="Facturas con filtros">
&nbsp;
<img src="web/img/app-declaracion.webp" width="220" alt="Declaración mensual">
</div>

<br>

<img src="web/img/escritorio.webp" width="100%" alt="Versión de escritorio con barra lateral">

<sub>Móvil primero. En pantallas de 1024 px o más pasa a barra lateral y cuadrícula.</sub>

## Qué hace

| | |
|---|---|
| **Cuánto apartar** | El resumen te dice, con cada cobro, cuánto separar para ISR e IVA y cuántos días faltan para el 17. |
| **Retenciones por cliente** | ISR 1.25 % o ISR + 2/3 de IVA, según quién te paga. Nunca se asume. |
| **Tres formas de capturar** | Honorario antes de IVA, con IVA incluido, o el **neto que te depositan**: la app calcula el honorario que lo produce. |
| **Importa tu XML** | CFDI 3.3 y 4.0 (tipo I, MXN). Si hay XML, manda el XML y no las tasas de Ajustes. |
| **Declaración mensual** | ISR por tabla RESICO sobre lo cobrado, IVA, fecha límite (fin de semana pasa al día hábil) y aviso de folios repetidos. |
| **Borrador para el SAT** | Los datos listos para copiar al facturador gratuito. |
| **Tus datos, solo tuyos** | Cuenta con correo, RLS por usuario, respaldo JSON/CSV y borrar mi cuenta. |
| **Funciona como app** | PWA instalable; la interfaz abre sin conexión. |

## Un mes con Diecisiete

```mermaid
flowchart LR
    A[Registras la factura<br/>o importas el XML] --> B[Borrador SAT<br/>timbras en el facturador]
    B --> C[Te depositan<br/>registras el cobro]
    C --> D[Declaración<br/>ISR + IVA del mes]
    D --> E[Declaras en el portal<br/>antes del 17]
```

Si un mes no cobras nada, declara en ceros o presenta aviso de suspensión.

## Empezar

<details>
<summary><b>1 · Crear el proyecto en Supabase</b></summary>

1. Crea una cuenta en supabase.com y un proyecto nuevo (plan Free).
2. En **SQL Editor**, ejecuta todo `supabase/schema.sql`.
3. En **Authentication → Sign In / Providers** deja activo "Allow new users to sign up" y el proveedor Email.
4. En **Authentication → URL Configuration**, pon tu URL en *Site URL* y agrega `https://TU-DOMINIO/**` y `http://localhost:8000/**` en *Redirect URLs*.
5. En **Project Settings → API**, copia la *Project URL* y la clave **anon / publishable**.

El correo integrado de Supabase tiene límite de envíos por hora; configura un SMTP propio si crece el uso.
</details>

<details>
<summary><b>2 · Variables de entorno y desarrollo local</b></summary>

```bash
cp .env.example .env     # llena SUPABASE_URL y SUPABASE_ANON_KEY
npm run dev              # build + http://localhost:8000
```

La landing queda en `/` y la app en `/app/`. `scripts/build.js` inyecta las variables en `dist/js/config.js` y **rechaza** claves `service_role` o `secret`: usa solo la clave publishable.
</details>

<details>
<summary><b>3 · Publicar gratis</b></summary>

Despliegue actual: **Cloudflare Workers (static assets)**, con `wrangler.jsonc` apuntando a `dist/`.

- Build command: `node scripts/build.js`
- Variables: `SUPABASE_URL` y `SUPABASE_ANON_KEY`
- Cada push a `main` despliega solo.

Cada release (ver abajo) queda registrado en GitHub; el sitio se actualiza solo con cada push a `main`.
</details>

<details>
<summary><b>4 · Cuidados del plan Free de Supabase</b></summary>

- El proyecto **se pausa tras una semana sin actividad**. Para evitarlo, activa `.github/workflows/keepalive.yml` con los secrets `SUPABASE_URL` y `SUPABASE_ANON_KEY`.
- No hay respaldos automáticos: descarga el tuyo seguido desde la pestaña Facturas.
</details>

## Supuestos del cálculo

- ISR RESICO sobre lo **cobrado**, sin IVA y sin deducciones, con la tabla mensual editable en Ajustes (1.00 %, 1.10 %, 1.50 %, 2.00 %, 2.50 %).
- Resolución Miscelánea Fiscal 2027 (DOF 29-dic-2026): IVA opcional del 7 % (3.13.38 y 3.13.39, se marca en Declarar), devolución de ISR a favor (3.13.33), PUE y PPD (2.7.1.38) y complemento de pago (2.7.1.31). El ISR trimestral opcional (3.13.35) solo se menciona: la app calcula mes por mes.
- Retención de ISR de 1.25 % cuando paga una persona moral; IVA 16 %; retención de IVA de 2/3 (10.6667 %) si aplica. Verifica qué te retienen realmente.
- El IVA acreditable se captura a mano por mes (solo gastos de tu actividad con CFDI válido).
- No conoce días festivos.

## Estructura

```
web/index.html · web/css/landing.css     landing pública
web/privacidad/                      aviso de privacidad (borrador)
web/app/index.html · web/css/styles.css  la app
web/js/calc.js · web/js/cfdi.js          cálculo RESICO y parser CFDI (puros, reutilizables en móvil)
web/js/store.js · app.js · actions.js  datos (Supabase o memoria), vistas y eventos
supabase/schema.sql              tablas con RLS por user_id
web/sw.js · manifest.webmanifest     PWA
mobile/                          app Expo para Android (en desarrollo)
```

## Pruebas

```bash
npm test                                          # cálculo (13 pruebas)
NODE_PATH=<node_modules> node tests/ui.smoke.js   # interfaz con jsdom
```

## Privacidad y diseño

Los datos viven en tu proyecto de Supabase, aislados por usuario. Detalle en [privacidad](web/privacidad/index.html). El sistema visual ("Crema") está en [DESIGN.md](docs/DESIGN.md).

<div align="center">
<sub>Hecho por <a href="https://github.com/EmilianoLedesma">Emiliano Ledesma</a> · Querétaro, México</sub>
</div>

## Releases

1. Sube `version` en `mobile/app.json` y `mobile/package.json` si cambió la app.
2. `git tag vX.Y.Z && git push origin vX.Y.Z`: el workflow `release` crea el release con notas automáticas.
3. App: adjunta el APK con `gh release upload vX.Y.Z app.apk`. Para cambios solo de JS basta `eas update` (ver `mobile/README.md`).

## Dinero (finanzas personales)

Cuentas, gastos e ingresos, pagos fijos, presupuestos y metas. Para activarlo corre `supabase/finanzas.sql` en Supabase > SQL Editor (solo agrega tablas y se puede repetir).

- Los cobros de facturas y los pagos al SAT no se capturan otra vez: se leen de `facturas` y `meses`.
- "Puedes gastar" = efectivo y débito − tarjetas − SAT pendiente − pagos fijos por hacer − metas que no estén en una cuenta de ahorro.
- El saldo de una cuenta parte de su fecha `desde`: lo anterior cuenta en reportes, no en el saldo.
- La foto del ticket va al bucket privado `tickets` de Storage, en la carpeta de cada persona (JPEG reducido, máximo 1 MB). Se borra con el gasto y con la cuenta; no va en el respaldo JSON.
- No se guardan números de cuenta ni de tarjeta, ni hay conexión con bancos.
