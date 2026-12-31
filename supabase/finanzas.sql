-- Diecisiete: finanzas personales (cuentas, movimientos, pagos fijos, metas y presupuestos).
-- Pégalo completo en Supabase > SQL Editor > New query > Run. Solo agrega tablas nuevas: no toca facturas,
-- clientes, meses ni ajustes, y se puede correr más de una vez.
-- No guarda números de cuenta ni de tarjeta: solo el nombre que tú le pongas.

create table if not exists public.cuentas (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre        text not null check (length(nombre) between 1 and 60),
  tipo          text not null default 'debito' check (tipo in ('efectivo','debito','ahorro','credito')),
  saldo_inicial numeric(14,2) not null default 0,      -- lo que había en "desde"; en crédito, negativo = lo que debes
  desde         date not null default current_date,
  dia_pago      int check (dia_pago between 1 and 31), -- tarjetas: día límite de pago
  recibe_cobros boolean not null default false,        -- aquí caen tus honorarios y de aquí pagas al SAT
  created_at    timestamptz not null default now()
);

create table if not exists public.fijos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre     text not null check (length(nombre) between 1 and 80),
  monto      numeric(14,2) not null check (monto > 0),
  categoria  text not null default 'Otros',
  cuenta_id  uuid references public.cuentas(id) on delete set null,
  dia        int not null default 1 check (dia between 1 and 31),
  cada       int not null default 1 check (cada between 1 and 12),           -- cada cuántos meses
  inicio     text not null check (inicio ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),    -- primer mes
  fin        text check (fin ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),                -- último mes (meses sin intereses)
  created_at timestamptz not null default now()
);

create table if not exists public.metas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre     text not null check (length(nombre) between 1 and 80),
  objetivo   numeric(14,2) not null check (objetivo > 0),
  fecha      date,
  created_at timestamptz not null default now()
);

create table if not exists public.movimientos (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo           text not null check (tipo in ('gasto','ingreso','traspaso','ahorro')),
  fecha          date not null,
  monto          numeric(14,2) not null,
  categoria      text not null default 'Otros',
  nota           text not null default '' check (length(nota) <= 200),
  cuenta_id      uuid references public.cuentas(id) on delete set null,
  destino_id     uuid references public.cuentas(id) on delete set null, -- traspasos
  fijo_id        uuid references public.fijos(id) on delete set null,
  periodo        text check (periodo ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),    -- mes del pago fijo que cubre
  meta_id        uuid references public.metas(id) on delete cascade,
  iva            numeric(14,2) not null default 0 check (iva >= 0),      -- IVA acreditable (gasto de tu actividad con factura)
  created_at     timestamptz not null default now(),
  check (monto > 0 or (tipo = 'ahorro' and monto <> 0))                  -- ahorro negativo = retiro de la meta
);
create index if not exists movimientos_user_fecha on public.movimientos (user_id, fecha);
-- Un pago fijo se paga una sola vez por mes, aunque se toque dos veces el botón o se use en dos teléfonos.
create unique index if not exists movimientos_fijo_unico on public.movimientos (user_id, fijo_id, periodo) where fijo_id is not null;

create table if not exists public.presupuestos (
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  categoria text not null check (length(categoria) between 1 and 40),
  monto     numeric(14,2) not null check (monto > 0),
  primary key (user_id, categoria)
);

-- Seguridad por fila: cada persona solo ve y cambia lo suyo. Nadie sin sesión puede tocar nada.
do $$
declare t text;
begin
  foreach t in array array['cuentas','fijos','metas','movimientos','presupuestos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "propios" on public.%I', t);
    execute format(
      'create policy "propios" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Foto del ticket de un gasto. El archivo vive en Storage, en un espacio privado: cada persona solo entra a su carpeta.
alter table public.movimientos add column if not exists ticket text;
do $$ begin
  alter table public.movimientos add constraint movimientos_ticket_propio check (ticket is null or ticket like user_id::text || '/%');
exception when duplicate_object then null; end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tickets', 'tickets', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "tickets propios: ver" on storage.objects;
create policy "tickets propios: ver" on storage.objects for select to authenticated
  using (bucket_id = 'tickets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "tickets propios: subir" on storage.objects;
create policy "tickets propios: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'tickets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "tickets propios: borrar" on storage.objects;
create policy "tickets propios: borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'tickets' and (storage.foldername(name))[1] = (select auth.uid())::text);
