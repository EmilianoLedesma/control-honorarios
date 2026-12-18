-- Diecisiete (control de honorarios RESICO): esquema para Supabase (Postgres).
-- Pégalo completo en Supabase > SQL Editor > New query > Run.
-- Cada tabla tiene seguridad por fila (RLS): una persona solo ve y cambia sus propios datos.

create table if not exists public.settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data    jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.clientes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre     text not null,
  rfc        text not null default '',
  cp         text not null default '',
  regimen    text not null default '',
  uso_cfdi   text not null default 'G03',
  ret_isr    boolean not null default false,
  ret_iva    boolean not null default false,
  notas      text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.facturas (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cliente_id     uuid references public.clientes(id) on delete set null,
  cliente_nombre text not null default '',
  cliente_rfc    text not null default '',
  folio          text not null default '',
  fecha          date not null,
  concepto       text not null default '',
  monto          numeric(14,2) not null default 0,   -- lo que capturaste
  iva_incluido   boolean not null default false,
  ret_isr_on     boolean not null default false,
  ret_iva_on     boolean not null default false,
  subtotal       numeric(14,2) not null default 0,   -- honorario sin IVA
  iva            numeric(14,2) not null default 0,
  ret_isr        numeric(14,2) not null default 0,
  ret_iva        numeric(14,2) not null default 0,
  total          numeric(14,2) not null default 0,   -- lo que te depositan
  fecha_cobro    date,
  cancelada      boolean not null default false,
  uuid_cfdi      text,
  origen         text not null default 'manual',     -- manual | xml
  notas          text not null default '',
  sat            jsonb not null default '{}'::jsonb, -- datos del borrador para el facturador
  created_at     timestamptz not null default now()
);
create unique index if not exists facturas_uuid_unico on public.facturas (user_id, uuid_cfdi) where uuid_cfdi is not null;
create index if not exists facturas_user_fecha on public.facturas (user_id, fecha);
create index if not exists facturas_user_cobro on public.facturas (user_id, fecha_cobro);

create table if not exists public.meses (
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mes            text not null check (mes ~ '^[0-9]{4}-[0-9]{2}$'),
  iva_acreditable numeric(14,2) not null default 0,
  declarada      boolean not null default false,
  primary key (user_id, mes)
);

-- Cumplimiento del mes: cuándo se presentó y cuándo se pagó (todo opcional).
alter table public.meses
  add column if not exists fecha_presentacion date,
  add column if not exists fecha_pago        date,
  add column if not exists monto_pagado      numeric(14,2),
  add column if not exists num_operacion     text;

-- Seguridad por fila
alter table public.settings enable row level security;
alter table public.clientes enable row level security;
alter table public.facturas enable row level security;
alter table public.meses    enable row level security;

do $$
declare t text;
begin
  foreach t in array array['settings','clientes','facturas','meses'] loop
    execute format('drop policy if exists "propios" on public.%I', t);
    execute format(
      'create policy "propios" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Nadie sin sesión puede tocar nada.
revoke all on public.settings, public.clientes, public.facturas, public.meses from anon;
grant select, insert, update, delete on public.settings, public.clientes, public.facturas, public.meses to authenticated;

-- Borrar mi cuenta: cada persona puede borrar SOLO su propio usuario.
-- Al borrar auth.users, "on delete cascade" elimina sus ajustes, clientes, facturas y meses.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'No hay sesión';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
