-- Búsqueda de pacientes (ya aplicado en el proyecto Supabase "dentalcloud").
-- Idempotente: se puede volver a ejecutar sin romper nada.

-- 1) Número de historia clínica (único por clínica cuando existe)
alter table public.patients add column if not exists history_number text;
create unique index if not exists patients_history_number_uq
  on public.patients (clinic_id, history_number)
  where history_number is not null and history_number <> '';

-- 2) Citas para visitantes (sin ficha de paciente)
alter table public.appointments alter column patient_id drop not null;
alter table public.appointments add column if not exists guest_name text;
alter table public.appointments add column if not exists guest_phone text;
alter table public.appointments add column if not exists guest_cedula text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'appointments_patient_or_guest') then
    alter table public.appointments add constraint appointments_patient_or_guest
      check (patient_id is not null or nullif(btrim(guest_name), '') is not null);
  end if;
end $$;

-- 3) Función de búsqueda (respeta RLS: solo pacientes de la clínica del usuario)
drop function if exists public.search_patients(text, integer);
create function public.search_patients(q text, lim integer default 10)
returns table (
  id uuid, first_name text, last_name text, full_name text, cedula text, phone text,
  history_number text, birth_date date, sex text, age integer
)
language sql stable set search_path = '' as $$
  with params as (select trim(public.immutable_unaccent(lower(coalesce(q, '')))) as nq)
  select p.id, p.first_name, p.last_name, trim(p.first_name || ' ' || p.last_name) as full_name,
         p.cedula, p.phone, p.history_number, p.birth_date, p.sex,
         case when p.birth_date is null then null
              else extract(year from age(current_date, p.birth_date))::int end as age
  from public.patients p, params
  where p.active is not false
    and length(params.nq) >= 2
    and not exists (
      select 1 from unnest(regexp_split_to_array(params.nq, '\s+')) as t(tok)
      where tok <> ''
        and public.immutable_unaccent(lower(
              p.first_name || ' ' || p.last_name || ' ' || coalesce(p.cedula, '') || ' ' ||
              coalesce(p.history_number, '') || ' ' || coalesce(p.phone, '')))
            not like '%' || replace(replace(tok, '%', ''), '_', '') || '%')
  order by
    (lower(coalesce(p.cedula, '')) = params.nq or lower(coalesce(p.history_number, '')) = params.nq) desc,
    (public.immutable_unaccent(lower(p.first_name || ' ' || p.last_name)) like params.nq || '%'
      or public.immutable_unaccent(lower(p.last_name || ' ' || p.first_name)) like params.nq || '%') desc,
    p.last_name, p.first_name
  limit least(coalesce(lim, 10), 50)
$$;
revoke all on function public.search_patients(text, integer) from public, anon;
grant execute on function public.search_patients(text, integer) to authenticated;
