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
