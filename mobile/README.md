# Diecisiete — app móvil (Expo)

App Android (Expo + TypeScript) del control de honorarios RESICO. Usa las mismas tablas y seguridad por fila (RLS) de Supabase que la web: cada persona solo ve sus datos. Diseño "Crema" (ver `../DESIGN.md`).

## Correr en desarrollo
```bash
cd mobile
npm install
cp .env.example .env     # llena las 3 variables (abajo)
npm run android          # o: npx expo start
```

## Variables (solo clave publishable, nunca la secret ni service_role)
| Variable | Qué es |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | URL del proyecto (`https://xxxx.supabase.co`) |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | clave publishable/anon (`sb_publishable_…`) |
| `EXPO_PUBLIC_WEB_URL` | web publicada: recuperar contraseña y redirección de correos |

`mobile/.env` está en `.gitignore`. Nada de claves va en `app.json` ni en git. Las variables `EXPO_PUBLIC_*` se incrustan en el paquete de la app y son visibles para quien la descompile: por eso solo la clave publishable, protegida por RLS.

## Variables en EAS (para compilar)
```bash
npx eas-cli@latest login
npx eas-cli@latest init                      # liga el proyecto (una vez)
npx eas-cli@latest env:set --name EXPO_PUBLIC_SUPABASE_URL --value https://xxxx.supabase.co --environment preview --visibility plaintext
npx eas-cli@latest env:set --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value sb_publishable_xxx --environment preview --visibility plaintext
npx eas-cli@latest env:set --name EXPO_PUBLIC_WEB_URL --value https://tu-web --environment preview --visibility plaintext
npx eas-cli@latest env:list --environment preview
```
Repite con `--environment production` para la tienda. (`env:create` es el nombre anterior del mismo comando.) Las `EXPO_PUBLIC_*` van como `plaintext` porque no pueden ser secretas: igual terminan dentro de la app.

## APK de prueba
```bash
npx eas-cli@latest build -p android --profile preview
```
Genera un APK interno que instalas en el teléfono desde el enlace que da EAS.

## Lógica compartida con la web
`src/shared/` contiene copias **generadas** de `calc.js`, `cfdi.js`, `recurrente.js` y `finanzas.js` de `../web/js/` (no se editan a mano).
```bash
npm run sync   # regenera src/shared (cfdi.js: children -> childNodes para xmldom)
npm test       # falla si src/shared está desfasado y prueba el parser con xmldom
```
Si cambias `../web/js/calc.js` o `../web/js/cfdi.js`, corre `npm run sync` y `node ../tests/calc.test.js`.

## Reglas del dominio
- La retención de IVA **no se asume**: es por cliente (`ret_isr`, `ret_iva`). Un XML timbrado manda sobre cualquier tasa de Ajustes.
- La recuperación de contraseña abre la web (sin deep links por ahora).

## Aviso de versión nueva
La app revisa al abrirse y al volver a ella (máximo una vez por hora) y muestra un aviso con botón:
- **Solo cambió el código**: `.github/workflows/publicar-app.yml` publica con EAS Update al integrar en `main`. La app la descarga y ofrece *Actualizar ahora*.
- **Cambió algo nativo**: sube `version` en `app.json`, compila y adjunta el APK al release `vX.Y.Z`. La app compara con el último release y ofrece *Descargar*.

Para la publicación automática hace falta el secreto `EXPO_TOKEN` en GitHub (Settings > Secrets and variables > Actions). Se crea en expo.dev > Access tokens. Sin él, el flujo termina sin publicar.

## Actualizaciones sin reinstalar (EAS Update)

- Cambios solo de código y pantallas (JS/TS): `npx eas-cli update --channel preview --message "texto"`. La app los descarga al abrirse y avisa.
- Cambios nativos (plugins, permisos, dependencias con código nativo) o subir `version`: compilar un APK nuevo con `npx eas-cli build -p android --profile preview` (`runtimeVersion` sigue a `version`, así un update nunca llega a un APK incompatible).
- Probar sin compilar: Expo Go por USB (`adb reverse tcp:8081 tcp:8081`, `npx expo start`, abrir `exp://localhost:8081`) o `npx expo start --tunnel`.
