// Filas de las tablas de supabase/schema.sql (fechas 'AAAA-MM-DD', meses 'AAAA-MM').
export type Cliente = {
  id: string; nombre: string; rfc: string; cp: string; regimen: string; uso_cfdi: string;
  ret_isr: boolean; ret_iva: boolean; notas: string;
};

export type Factura = {
  id: string; cliente_id: string | null; cliente_nombre: string; cliente_rfc: string; folio: string; fecha: string; concepto: string;
  monto: number; iva_incluido: boolean; ret_isr_on: boolean; ret_iva_on: boolean;
  subtotal: number; iva: number; ret_isr: number; ret_iva: number; total: number;
  fecha_cobro: string | null; cancelada: boolean; uuid_cfdi: string | null; origen: 'manual' | 'xml'; notas: string;
  sat: { formaPago?: string; metodoPago?: string; claveProd?: string; claveUnidad?: string };
};

export type Mes = {
  mes: string; iva_acreditable: number; declarada: boolean;
  fecha_presentacion: string | null; fecha_pago: string | null; monto_pagado: number | null; num_operacion: string | null;
};

// Tablas de supabase/finanzas.sql
export type Cuenta = { id: string; nombre: string; tipo: 'efectivo' | 'debito' | 'ahorro' | 'credito'; saldo_inicial: number; desde: string; dia_pago: number | null; recibe_cobros: boolean };
export type Fijo = { id: string; nombre: string; monto: number; categoria: string; cuenta_id: string | null; dia: number; cada: number; inicio: string; fin: string | null };
export type Meta = { id: string; nombre: string; objetivo: number; fecha: string | null };
export type Movimiento = {
  id: string; tipo: 'gasto' | 'ingreso' | 'traspaso' | 'ahorro'; fecha: string; monto: number; categoria: string; nota: string;
  cuenta_id: string | null; destino_id: string | null; fijo_id: string | null; periodo: string | null; meta_id: string | null; iva: number; ticket?: string | null; created_at?: string;
};
export type Presupuesto = { categoria: string; monto: number };
export type Fin = { cuentas: Cuenta[]; movimientos: Movimiento[]; fijos: Fijo[]; metas: Meta[]; presupuestos: Presupuesto[] };
export type TablaFin = keyof Fin;
