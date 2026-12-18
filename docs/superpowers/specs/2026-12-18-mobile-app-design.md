# App nativa (Expo) — diseño

Aprobado por el usuario el 2026-12-18. Trabajo en la rama `worktree-mobile-app`; el equipo web trabaja en `main` y yo solo escribo dentro de `mobile/` (más este documento).

## Intención
App Android (Expo + TypeScript) en `mobile/`: mismas tablas y RLS de Supabase que la web, tema Crema (DESIGN.md), para llevar facturas, cobros y declaración RESICO desde el teléfono.

## Objetivos
- Pantallas: Acceso (entrar / crear cuenta / recuperar), Inicio, Facturas, Declarar, SAT, Ajustes (incluye borrar cuenta).
- Importar XML timbrado con `expo-document-picker`; el XML manda sobre la tasa de Ajustes.
- Retención de IVA por cliente (`clientes.ret_isr`, `clientes.ret_iva`), nunca asumida.
- APK de prueba con EAS (`preview`), solo tras preguntar al usuario.

## No objetivos
iOS, deep links, notificaciones, cambios de esquema, claves secretas en cualquier parte.

## Decisiones
1. **Lógica compartida:** `npm run sync` (en `mobile/`) copia `web/js/calc.js` y `web/js/cfdi.js` a `mobile/src/shared/` (commiteadas) y una prueba falla si difieren. Descartado `watchFolders` de Metro: frágil con EAS.
2. **`web/js/cfdi.js`:** no se edita (archivo del equipo web). `sync` lo copia aplicando en la copia `comp.children` → `childNodes` filtrando `nodeType === 1`. Parser inyectado: `@xmldom/xmldom`. `mobile/` no toca ningún archivo web; `node tests/calc.test.js` debe seguir pasando.
3. **Navegación:** estado de pestañas y barra píldora propia. Sin expo-router ni react-navigation.
4. **Sesión:** adaptador de `expo-secure-store` que parte el valor en trozos (límite ~2 KB por valor).
5. **Variables:** `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_WEB_URL` (= https://control-honorarios.emilianoledesmaledesma.workers.dev/). Solo en `mobile/.env` (ignorado) y en EAS (`eas env:create`); nada en `app.json`.
6. **Recuperar contraseña:** el botón abre la web con `Linking`. `emailRedirectTo` del registro apunta a la web.
7. **Dependencias:** `@supabase/supabase-js`, `react-native-url-polyfill`, `expo-secure-store`, `@xmldom/xmldom`, `expo-document-picker`, `expo-file-system`, `expo-clipboard`, `expo-font`, `@expo-google-fonts/instrument-sans`. Arcos del héroe con `View`, sin `react-native-svg`.
8. `store.ts` propio (el `web/js/store.js` web usa `window`).

## Commits previstos
scaffold → cliente Supabase y adaptador → sync + cfdi → tema Crema → acceso → store → Inicio → Facturas → Declarar → SAT → Ajustes → importar XML → README y EAS.

## Del constructor
Detalles visuales finos (espaciados, animaciones) siguiendo docs/DESIGN.md.
