// Lógica compartida con la web (copiada por `npm run sync`). Se carga con require porque son módulos UMD.
import { DOMParser } from '@xmldom/xmldom';
import type { Factura, Mes } from '../types';

export type Settings = { nombre?: string; rfc?: string; cp?: string; limite?: number; iva?: number; retIsr?: number; retIva?: number; tabla?: [number, number][]; iva7?: string; finanzas?: string };
export type Cfg = { iva: number; retIsr: number; retIva: number; limite: number; tabla: [number, number][]; iva7: string };
export type Montos = { subtotal: number; iva: number; retIsr: number; retIva: number; total: number };
export type Declaracion = {
  mes: string; cobradas: Factura[]; ingresos: number; ivaCobrado: number; retIsr: number; retIva: number; tasa: number;
  isrCausado: number; isrPagar: number; isrFavor: number; iva7: boolean; base7: number; ivaCausado: number; ivaExcedente: number; ivaAcreditable: number; ivaPagar: number; ivaFavor: number; totalPagar: number; sinCobros: boolean;
};
export type Aviso = { id: string; mes: string; tipo: 'antes' | 'dia'; cuando: string; total: number };
type CalcT = {
  r2(n: number): number; config(s?: Settings): Cfg; topeAnual(c: Cfg | undefined, anio: string | number): number;
  montos(monto: number, o: { ivaIncluido?: boolean; retIsrOn?: boolean; retIvaOn?: boolean }, c?: Cfg): Montos;
  desdeNeto(neto: number, o: { retIsrOn?: boolean; retIvaOn?: boolean }, c?: Cfg): Montos & { exacto: boolean };
  mesDe(f?: string | null): string; nextMes(k: string): string; prevMes(k: string): string; mesLabel(k: string): string; fechaLarga(s: string): string; diasEntre(a: string, b: string): number;
  limite17(mes: string): { fecha: string; movida: boolean };
  declaracion(mes: string, facturas: Factura[], cfg: Cfg, extra: { ivaAcreditable?: number }): Declaracion;
  sumaDias(fecha: string, n: number): string;
  reparto(d: Declaracion): { depositado: number; apartar: number; libre: number };
  apartarDe(f: Factura, fecha: string, facturas: Factura[], cfg: Cfg, extra: { ivaAcreditable?: number }): number;
  avisoCfdi(f: Factura, hoy: string): { tipo: 'reexpedir' } | { tipo: 'complemento'; limite: string } | null;
  estadoMes(m: Pick<Mes, 'declarada' | 'fecha_pago'>): 'pendiente' | 'presentada' | 'pagada';
  avisosPendientes(hoy: string, meses: Mes[], facturas: Factura[], cfg: Cfg, cuantos?: number): Aviso[];
  icsDeclaracion(): string;
};
export type CfdiResult = {
  error?: string; uuid: string; fecha: string; folio: string; subtotal: number; iva: number; retIsr: number; retIva: number; total: number; concepto: string; emisorRfc: string; metodoPago: string; formaPago: string;
  receptor: { rfc: string; nombre: string; cp: string; regimen: string; uso: string } | null;
};

export const Calc: CalcT = require('../shared/calc.js');
const CfdiMod: { parse(xml: string, P?: unknown): CfdiResult } = require('../shared/cfdi.js');

// Factura mensual: repetir la anterior, unir el XML con su borrador y el mensaje para el cliente.
export type Borrador = Pick<Factura, 'cliente_id' | 'fecha' | 'folio' | 'concepto' | 'monto' | 'iva_incluido' | 'ret_isr_on' | 'ret_iva_on' | 'fecha_cobro' | 'notas' | 'sat'>;
type RecurrenteT = {
  pendientes(facturas: Factura[], hoy: string, maxMeses?: number): { cliente_id: string; base: Factura }[];
  borradorDe(base: Factura, hoy: string, folio?: string | number): Borrador;
  borradorParaXml(facturas: Factura[], xml: Pick<CfdiResult, 'folio' | 'fecha' | 'subtotal'>, clienteId?: string | null, maxDias?: number): Factura | null;
  mensajeCliente(f: Factura, emisor: string | undefined, money: (n: number) => string): { asunto: string; cuerpo: string };
};
export const Recurrente: RecurrenteT = require('../shared/recurrente.js');

// El XML manda: se importan tal cual vienen sus impuestos.
export const parseCfdi = (xml: string): CfdiResult => {
  try { return CfdiMod.parse(xml, DOMParser); } catch { return { error: 'El archivo no es un XML válido.' } as CfdiResult; }
};
