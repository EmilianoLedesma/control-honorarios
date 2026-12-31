import { Calc, Settings } from './logic';
import { money } from './format';
import type { Factura, Mes } from '../types';

/** Cuánto guardar de un depósito según la fecha en que se cobró. */
export function textoApartar(f: Factura, fecha: string, data: { facturas: Factura[]; settings: Settings }, getMes: (m: string) => Mes) {
  const a = Calc.apartarDe(f, fecha, data.facturas, Calc.config(data.settings), { ivaAcreditable: getMes(Calc.mesDe(fecha)).iva_acreditable });
  return a > 0 ? `Aparta ${money(a)} para el SAT. Te quedan ${money(Calc.r2(f.total - a))}.` : 'No tienes que apartar nada de este depósito.';
}
