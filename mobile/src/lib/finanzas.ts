// Finanzas personales: tipos de la lógica compartida con la web (src/shared/finanzas.js).
import { Cfg } from './logic';
import type { Cuenta, Factura, Fijo, Fin, Mes, Meta, Movimiento, TablaFin } from '../types';

export type MovVista = Pick<Movimiento, 'id' | 'tipo' | 'fecha' | 'monto' | 'categoria' | 'nota' | 'cuenta_id' | 'iva'> & Partial<Movimiento> & { auto?: 'cobro' | 'sat'; ref?: string };
export type Proximo = { tipo: 'fijo' | 'tarjeta'; nombre: string; id: string; fecha: string; mes: string; monto: number; dias: number };
export type ResumenMes = { mes: string; ingresos: number; honorarios: number; sat: number; gastos: number; ahorro: number; queda: number; n: number; porCategoria: { categoria: string; monto: number; pct: number }[] };
type Args = [D: Fin, facturas: Factura[], meses: Mes[]];
type FinT = {
  TABLAS: TablaFin[]; TIPOS: Record<Cuenta['tipo'], string>; CAT_INGRESO: string[];
  vacio(): Fin; norm<T>(tabla: TablaFin, x: T): T;
  finDe(inicio: string, pagos: number, cada: number): string; pagosDe(f: Fijo): number | null; fijoMensual(D: Fin, mes: string): number;
  proximos(...a: [...Args, hoy: string, dias?: number]): Proximo[];
  todos(...a: Args): MovVista[]; saldos(...a: Args): Record<string, number>;
  satPendiente(f: Factura[], m: Mes[], c: Cfg, hoy: string): number;
  resumenMes(mes: string, ...a: [...Args, Cfg]): ResumenMes; tendencia(...a: [...Args, Cfg, string, number?]): ResumenMes[];
  metas(D: Fin, hoy: string): { meta: Meta; ahorrado: number; falta: number; pct: number; porMes: number | null; vencida: boolean }[];
  presupuestos(mes: string, D: Fin): { categoria: string; monto: number; gastado: number; resta: number; pct: number }[];
  disponible(...a: [...Args, Cfg, string]): { modo: 'cuentas' | 'mes'; partes: { t: string; v: number }[]; total: number; dias: number; porDia: number };
  alcanza(...a: [...Args, Cfg, string, monto: number, pagos: number]): { pagos: number; mensual: number; queda: number | null; porDia?: number; sobra?: number | null; ok: boolean | null };
  colchon(...a: [...Args, Cfg, string]): { hay: number; gasto: number; meses: number } | null;
  avisos(...a: [...Args, Cfg, string]): { k: 'pasado' | 'casi' | 'subio'; categoria: string; monto: number; pct: number }[];
  ivaGastos(mes: string, D: Fin): number; ivaDe(total: number): number;
  sugiere(nota: string, D: Fin, tipo?: string): string | null; categorias(D: Fin, tipo?: string): string[];
};
export const Finanzas: FinT = require('../shared/finanzas.js');
