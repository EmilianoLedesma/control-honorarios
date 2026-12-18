# Release 1.1 — pulido, declaración presentada y pagada, recordatorio del día 17

Fecha: 2026-12-18. Estado: borrador para aprobación.

## Intención y por qué

La persona usuaria todavía no factura: se está preparando para cuando lo necesite. Por eso el release 1.1 incluye solo lo que tiene sentido **sin datos reales** y que da la razón de ser a la app ("Diecisiete" = el día 17 en que se presenta la declaración):

1. Pulido visual, empezando por el login.
2. Marcar la declaración del mes como presentada y pagada, con historial.
3. Recordatorio del día 17 (notificación en el móvil, archivo `.ics` en la web).

Las demás funciones pedidas (factura recurrente, IVA acreditable desde XML de gastos, recordatorio de cobro, resumen anual, reportes PDF/Excel) quedan para 1.2 y 1.3 (ver Fuera de alcance).

## Metas, no metas, antimetas

**Metas**
- Quien cumple su declaración deja de ver "Venció hace N d" en el resumen; el mes queda registrado con fecha, monto pagado y número de operación.
- Un recordatorio llega antes del 17 sin abrir la app.
- El login se siente de producto terminado y es coherente con el tema Crema (`docs/DESIGN.md`).

**No metas**
- No se implementan 1.2/1.3 ahora. No hay servidor propio de notificaciones (push remoto).
- No se rediseñan todas las pantallas: solo login y bloqueo reciben pulido completo; el resto, una pasada para arreglar lo claramente roto o inconsistente.
- No se cambia el cálculo RESICO (`web/js/calc.js`).

**Antimetas (fallaría aunque "funcione")**
- Que el APK 1.1 rompa a quien siga con el APK 1.0 o con la web actual.
- Que se pida el permiso de notificaciones al abrir la app por primera vez, sin contexto.
- Marcar un mes como pagado por error sin poder deshacerlo.

## Restricciones

- Mismas reglas de `CLAUDE.md`: pasos pequeños, texto por `esc()` en web, español de México, sin secretos, preguntar antes de cambiar `supabase/schema.sql`. **Este diseño pide ese cambio; aprobar el documento lo autoriza solo para las columnas descritas abajo.**
- Misma BD y RLS para web y móvil. Ambos escriben `meses` con `upsert` de `{...getMes(mes), ...patch}`: las columnas nuevas deben ser nulas por defecto para que los clientes viejos no las pisen.
- Cloudflare publica `dist/` desde `web/`; el despliegue no cambia.
- APK por EAS (`preview`); la firma y el `package` no cambian.
- Android 13+ exige el permiso `POST_NOTIFICATIONS` en tiempo de ejecución.

## Enfoques considerados

| Enfoque | Qué implica | Costo |
|---|---|---|
| **A. Cumplimiento primero (elegido)** | Presentada/pagada, recordatorio del 17 y pulido. Un solo cambio de esquema pequeño. | Bajo. No depende de tener facturas. |
| B. Captura primero | Factura recurrente e IVA desde XML de gastos. Tablas nuevas y parser de CFDI recibidos. | Medio-alto. Solo rinde con uso real. |
| C. Reportes primero | Resumen anual, reportes, PDF/Excel. Librerías nuevas. | Medio. Sin datos no hay qué reportar. |

La persona usuaria eligió A ("sí, ese orden y el login").

Para el recordatorio móvil se descartó el push remoto (necesita servidor y registro de dispositivos) a favor de **notificaciones locales programadas** con `expo-notifications`: funcionan sin servidor y sin conexión.

## Diseño

### 1. Pulido

**Login (`AuthScreen`)**, tema Crema:

```
        Diecisiete
  Sabe cuánto apartar antes del 17

  [ Correo              ]
  [ Contraseña       👁  ]
  [ Entrar ]  (spinner mientras carga)
  ¿Olvidaste tu contraseña?
  Crear cuenta · Entrar con huella
```

- Marca (nombre y lema) arriba; ojo para mostrar u ocultar la contraseña.
- El teclado avanza correo → contraseña → enviar (`returnKeyType`, foco encadenado).
- El error se muestra junto al campo o botón, en el rojo del tema, no como texto suelto.
- Botón con estado de carga; se desactiva mientras `busy`.
- "Entrar con huella" solo aparece si el bloqueo biométrico está activado y hay sesión guardada (no se guardan contraseñas).
- El timeout de 15 s en las peticiones (ya en 1.0.1) se mantiene y su mensaje se ve claramente.
- `LockScreen` hereda la misma marca y espaciado.

**Resto de pantallas**: recorrido de cada una (Inicio, Facturas, Declarar, SAT, Ajustes) para corregir espaciados, estados vacíos y contrastes inconsistentes. Sin cambios de estructura.

### 2. Declaración presentada y pagada

**Esquema** (único cambio). `public.meses` gana columnas nulas:

```sql
alter table public.meses
  add column if not exists fecha_presentacion date,
  add column if not exists fecha_pago        date,
  add column if not exists monto_pagado      numeric(14,2),
  add column if not exists num_operacion     text;
```

Significado:
- `declarada` (ya existe) = presentada. Se mantiene por compatibilidad con la web y el APK 1.0.
- `fecha_presentacion`: se llena al marcar presentada (hoy por defecto; editable).
- Pagada = `fecha_pago` no nula, con `monto_pagado` y `num_operacion` (línea de captura o folio del banco), opcionales.
- Desmarcar presentada limpia estos campos solo tras confirmación (antimeta: no perder datos por un toque).

**Lógica compartida** (`mobile/src/lib/format.ts` y equivalente web): `plazo()` y `mesesPendientes()` ya tratan `declarada` como cumplido. Se agrega un estado derivado por mes: `pendiente | presentada | pagada`, para chips y para el historial. El resumen deja de mostrar "Venció hace N d" cuando el mes está presentada; si está presentada pero **sin pago**, muestra "Presentada · falta pagar" en tono de aviso.

**UI móvil (`DeclararScreen`)**: el interruptor actual se reemplaza por una tarjeta "Cumplimiento" con dos pasos (Presentada, Pagada) y campos de fecha, monto y número de operación. Al pagar, el monto se precarga con el "Total a pagar" del cálculo y es editable (por redondeos o recargos).

**Historial**: lista de los últimos 12 meses con su estado, fecha y monto pagado; tocar un renglón abre el mes. En móvil va dentro de Declarar; en web, en la vista de declaración.

**Web**: mismo modelo de datos y misma tarjeta, con el patrón actual de `data-act` y `esc()`.

### 3. Recordatorio del día 17

**Móvil** (`expo-notifications`, notificaciones locales):
- Ajustes → interruptor "Recordarme el día 17". Al activarlo por primera vez se pide el permiso, explicando el motivo.
- Programa, para los próximos 3 días 17 aún no cumplidos, dos avisos: **5 días antes** y **el mismo día**, a las 9:00 locales. Texto: "Tu declaración de {mes} vence el 17. Para apartar: {monto}."
- Se reprograma al abrir la app y cada vez que cambia `meses`: si el mes ya está presentado se cancelan sus avisos; si el monto cambió, se actualiza.
- Parte pura y testeable: `avisosPendientes(hoy, meses, facturas, cfg)` devuelve la lista de `{fecha, titulo, cuerpo}`; el código que llama a la librería es mínimo.
- `app.json` gana el plugin `expo-notifications` y el permiso en Android; requiere un APK nuevo (no basta una actualización de JS).

**Web**: botón "Agregar recordatorio al calendario" en la vista de declaración que descarga un `.ics` con un evento recurrente mensual (`RRULE:FREQ=MONTHLY;BYMONTHDAY=17`, todo el día) y una alarma 5 días antes (`VALARM`, `TRIGGER:-P5D`). Sin dependencias, unas 25 líneas de JS en `web/js/actions.js`.

## Entrega

- Versión 1.1.0 (`mobile/app.json`, `mobile/package.json`). Release `v1.1.0` con el APK adjunto.
- **Orden de despliegue**: (1) correr el SQL anterior en Supabase; (2) publicar la web (push a `main`); (3) compilar y publicar el APK. El APK 1.0 y la web vieja siguen funcionando porque solo se añaden columnas nulas.
- Pruebas: unitarias nuevas para el estado derivado del mes y `avisosPendientes` (en `mobile/tests/`); `node tests/calc.test.js` debe seguir pasando; verificación manual en el teléfono del login, del marcado presentada/pagada y de la notificación (se prueba programando un aviso para dentro de 1 minuto con una opción de depuración local que no se publica).

## Decisiones mías (la persona usuaria puede revertirlas)

- Hora del aviso: 9:00 locales; anticipo: 5 días. Dos avisos por mes.
- Mantener `declarada` como "presentada" en vez de renombrarla, por compatibilidad.
- `fecha_pago`, `monto_pagado` y `num_operacion` son opcionales: se puede presentar sin registrar el pago.
- Acceso con huella solo como atajo de una sesión existente, no como guardado de contraseña.
- El pulido del resto de pantallas se limita a correcciones, sin rediseño.

## Fuera de alcance (releases siguientes)

- **1.2**: factura recurrente, IVA acreditable desde XML de gastos (tabla `gastos` y lectura de CFDI recibidos), recordatorio de cobro con mensaje para correo o WhatsApp.
- **1.3**: resumen anual, reportes por cliente y mensuales con gráficas, exportación PDF/Excel.
- Actualizaciones automáticas de la app (EAS Update) y push remoto.

## Pendiente del constructor

- Texto exacto de los avisos y estilos finos del login (dentro del tema Crema).
- Si el historial web va en la misma vista o en una pestaña aparte (la más simple que encaje).
