// Tokens del diseño "Crema" (ver DESIGN.md y css/styles.css en la raíz del repo).
export const color = {
  bg: '#f3f0ee',      // lienzo crema
  surface: '#fcfbfa', // tarjetas
  raise: '#ffffff',   // campos
  ink: '#141413',     // texto, botón primario, héroe
  muted: '#5c5c5c',   // texto secundario
  signal: '#cf4500',  // acento (puntos de etiqueta, barra, botón flotante)
  orbit: '#f37338',   // solo arcos decorativos del héroe
  link: '#9a3a0a',    // enlaces y botón peligroso
  field: '#7d7a76',   // borde de campos (≥3:1)
  good: '#1d6b35', goodSoft: '#dcebd4',
  warn: '#7a3300', warnSoft: '#fde3c8',
  bad: '#b3261e', badSoft: '#f9d9d0',
} as const;

export const radius = { card: 28, pill: 99, sheet: 32, hero: 40 } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

// Instrument Sans, pesos 400–700 (se cargan en App.tsx).
export const font = {
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
} as const;

// Cifras alineadas.
export const num = { fontVariant: ['tabular-nums'] as const };

// Etiqueta: mayúsculas, 700, 12 px, tracking .06em.
export const label = { fontFamily: font.bold, fontSize: 12, letterSpacing: 0.72, textTransform: 'uppercase' as const, color: color.ink };
