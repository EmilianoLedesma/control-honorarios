// Lectura del ticket en el teléfono. Reconoce el texto el módulo nativo; qué es cada cosa lo decide src/shared/ticket.js.
import LeerTexto, { type Renglon } from '../../modules/leer-texto';
import type { Cuenta } from '../types';
import { todayStr } from './format';

export type Lectura = { total: number | null; fecha: string | null; tienda: string | null; pago: 'efectivo' | 'credito' | 'debito' | 'tarjeta' | null };
type TicketT = { leer(l: Renglon[], hoy: string): Lectura; cuenta(p: Lectura['pago'], cuentas: Cuenta[]): string | null };
export const Ticket: TicketT = require('../shared/ticket.js');

export const sabeLeer = !!LeerTexto;
export async function leerTicket(uri: string): Promise<Lectura | null> {
  if (!LeerTexto) return null;
  return Ticket.leer(await LeerTexto.leer(uri), todayStr());
}
