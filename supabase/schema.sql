-- Esquema opcional para calificaciones entre pares y solicitudes de contacto.
-- Ejecuta en Supabase (SQL editor). Todas las tablas con RLS activado.
create extension if not exists pgcrypto;

create table perfiles (            -- vincula usuario autenticado con id publico del directorio
  user_id uuid primary key references auth.users on delete cascade,
  persona_id text unique not null,
  creado timestamptz default now()
);
create table colaboraciones (
  id uuid primary key default gen_random_uuid(),
  a_persona text not null, b_persona text not null,
  descripcion text not null check (char_length(descripcion) between 10 and 500),
  confirmada_a boolean default false, confirmada_b boolean default false,
  creado timestamptz default now(),
  check (a_persona <> b_persona)
);
create table calificaciones (
  id uuid primary key default gen_random_uuid(),
  colaboracion_id uuid references colaboraciones on delete cascade,
  de_persona text not null, a_persona text not null,
  estrellas int not null check (estrellas between 1 and 5),
  comentario text check (char_length(comentario) <= 400),
  moderado boolean default false,
  creado timestamptz default now(),
  unique (colaboracion_id, de_persona)
);
alter table perfiles enable row level security;
alter table colaboraciones enable row level security;
alter table calificaciones enable row level security;

create or replace function mi_persona() returns text language sql stable as
$$ select persona_id from perfiles where user_id = auth.uid() $$;

create policy "ver mi perfil" on perfiles for select using (user_id = auth.uid());
create policy "ver mis colaboraciones" on colaboraciones for select using (mi_persona() in (a_persona, b_persona));
create policy "crear colaboracion propia" on colaboraciones for insert with check (mi_persona() = a_persona);
create policy "confirmar colaboracion" on colaboraciones for update using (mi_persona() in (a_persona, b_persona));
create policy "calificar solo colaboracion confirmada" on calificaciones for insert with check (
  de_persona = mi_persona() and exists (
    select 1 from colaboraciones c where c.id = colaboracion_id
      and c.confirmada_a and c.confirmada_b and mi_persona() in (c.a_persona, c.b_persona)
      and a_persona in (c.a_persona, c.b_persona) and a_persona <> de_persona));
-- Lectura publica solo via la vista agregada (>= 3 calificaciones, moderadas)
create view resumen_calificaciones with (security_invoker = false) as
  select a_persona as persona_id, round(avg(estrellas)::numeric,1) as promedio, count(*) as n
  from calificaciones where moderado group by a_persona having count(*) >= 3;
grant select on resumen_calificaciones to anon;
