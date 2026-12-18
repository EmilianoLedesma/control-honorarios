import { Calc } from './logic';
import type { Tone } from '../components/ui';
import type { Factura, Mes } from '../types';

const MXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
export const money = (n: number) => MXN.format(Number(n) || 0);
const pad2 = (n: number) => String(n).padStart(2, '0');
export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
export const fmtFecha = (s?: string | null) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };

// Estado de una factura: cancelada, cobrada o pendiente (ámbar; rojo si pasan 45 días).
export type Estado = { txt: string; tone: Tone; k: 'cancelada' | 'cobrada' | 'pendiente' };
export function estado(f: Factura): Estado {
  if (f.cancelada) return { txt: 'Cancelada', tone: 'off', k: 'cancelada' };
  if (f.fecha_cobro) return { txt: 'Cobrada', tone: 'good', k: 'cobrada' };
  const d = Calc.diasEntre(f.fecha, todayStr());
  return { txt: d > 0 ? `Pendiente · ${d} d` : 'Pendiente', tone: d > 45 ? 'bad' : 'warn', k: 'pendiente' };
}

// Plazo de la declaración del mes (día 17 del mes siguiente).
export function plazo(mes: string): { txt: string; tone: Tone } {
  const d = Calc.diasEntre(todayStr(), Calc.limite17(mes).fecha);
  if (d < 0) return { txt: `Venció hace ${-d} d`, tone: 'bad' };
  if (d === 0) return { txt: 'Vence hoy', tone: 'bad' };
  return { txt: `Faltan ${d} d`, tone: d <= 5 ? 'warn' : 'off' };
}

// Monto capturado: vacío, no numérico o negativo → null (nunca NaN).
export function aMonto(t: string): number | null {
  const n = parseFloat(String(t).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Calc.r2(n) : null;
}

// Chip del plazo según el cumplimiento del mes: pagada, presentada sin pago, o el plazo normal.
export function plazoMes(mes: string, m: Mes): { txt: string; tone: Tone } {
  const e = Calc.estadoMes(m);
  if (e === 'pagada') return { txt: 'Pagada', tone: 'good' };
  if (e === 'presentada') return { txt: 'Presentada · falta pagar', tone: 'warn' };
  return plazo(mes);
}

// Meses ya terminados que siguen sin marcarse como declarados (más reciente primero, máx. 12).
export function mesesPendientes(facturas: Factura[], getMes: (m: string) => Mes): string[] {
  const fs = facturas.filter((f) => !f.cancelada);
  if (!fs.length) return [];
  const hoyMes = todayStr().slice(0, 7);
  let m = fs.map((f) => Calc.mesDe(f.fecha_cobro || f.fecha)).sort()[0];
  const out: string[] = [];
  while (m < hoyMes) { if (!getMes(m).declarada) out.push(m); m = Calc.nextMes(m); }
  return out.reverse().slice(0, 12);
}

export const sum = (arr: Factura[], k: 'subtotal' | 'total') => Calc.r2(arr.reduce((a, f) => a + (Number(f[k]) || 0), 0));
