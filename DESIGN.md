# DESIGN.md — Control de honorarios

Sistema visual "Crema". Móvil primero (uso principal: teléfono); se adapta a pantallas grandes con una columna centrada.
Inspiración: tokens públicos de Mastercard en getdesign.md (lienzo crema, tinta, naranja señal, píldoras y marcos tipo estadio). Fuente: Instrument Sans (abierta, sustituye a la tipografía propietaria de la marca). No usa ningún logotipo ni activo de Mastercard.

## Principios
1. **Una sola cifra manda**: "Para apartar" (ISR + IVA del mes pendiente) en la tarjeta negra. Todo lo demás es secundario.
2. **Píldoras y curvas grandes**: botones, campos, chips y filas de lista son píldoras; tarjetas 28px; héroe 40px; hojas 32px.
3. **Un solo acento**: naranja señal `#cf4500` (puntos de etiqueta, barra de progreso, botón flotante). Los arcos `#f37338` solo decoran el héroe.
4. **Pulgar primero**: barra inferior flotante, botón "+ Factura" flotante, formularios en hojas que suben desde abajo, objetivos táctiles de 44–48 px.
5. **Sin sombras pesadas**: solo la barra flotante y las tarjetas llevan una sombra suave.

## Tokens (css/styles.css, `:root`)
| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#f3f0ee` | lienzo crema |
| `--surface` / `--raise` | `#fcfbfa` / `#fff` | tarjetas / campos |
| `--ink` | `#141413` | texto, botón primario, héroe |
| `--muted` | `#5c5c5c` | texto secundario (5.9:1 sobre crema) |
| `--signal` / `--orbit` | `#cf4500` / `#f37338` | acento / arcos decorativos |
| `--link` | `#9a3a0a` | enlaces y botón peligroso |
| `--good` `--warn` `--bad` (+ `-soft`) | verde, ámbar, rojo | estados de factura y plazos |
| `--field` | `#7d7a76` | borde de campos (≥3:1) |

Radios: `--r-card 28`, `--r-btn/field/chip 99`, `--r-sheet 32`, `--r-hero 40`.
Tipografía: Instrument Sans 400–700; etiquetas en mayúsculas, 700, 12 px, tracking `.06em`, con punto naranja. Cifras con `tabular-nums`.

## Componentes
- **Héroe** (`.hero`): tarjeta negra, cifra a 15vw (máx. 4.2rem) con decimales más pequeños, arcos naranjas, chip de plazo y botón "Abrir declaración".
- **Estadísticas** (`.stat`): tarjetas crema con etiqueta + punto naranja.
- **Lista** (`.list/.item`): filas píldora (fila con acciones = 32px de radio); nunca tablas.
- **Chips de filtro** (`.fchip`, `aria-pressed`): contorno tinta; activo = relleno tinta.
- **Barra inferior** (`.nav`): píldora blanca flotante, pestaña activa = píldora tinta.
- **Hoja modal** (`.sheet`): sube desde abajo, tirador, pie fijo con acciones; en ≥640px se centra.
- **Toast**: tinta, sobre la barra inferior.

## Accesibilidad (WCAG 2.1 AA)
- Contraste verificado: texto ≥ 4.5:1 en todas las combinaciones usadas; bordes de campo y barras ≥ 3:1.
- Modal con `aria-labelledby`, foco atrapado con Tab, Escape cierra, devuelve el foco al elemento que lo abrió y bloquea el scroll del fondo.
- Al cambiar de pestaña el foco pasa a `#view`; sin `aria-live` global en `main`.
- Respeta `prefers-reduced-motion` y las áreas seguras (`env(safe-area-inset-*)`).
- Pendiente de prueba manual: lector de pantalla real (VoiceOver/TalkBack).

## Instalación en el teléfono
`manifest.webmanifest` + `icons/`: "Añadir a pantalla de inicio" abre la app a pantalla completa con ícono propio.
