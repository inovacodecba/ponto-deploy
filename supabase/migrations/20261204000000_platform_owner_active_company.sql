-- Aplicada no projeto Supabase em 2026-12-04.
-- Dono da plataforma escolhe qual empresa está vendo; o resto do sistema enxerga só essa.
alter table public.platform_admins
  add column if not exists active_company_id uuid references public.companies(id) on delete set null;

create or replace function public.my_company_id()
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(
    (select pa.active_company_id from platform_admins pa where pa.user_id = auth.uid()),
    (select e.company_id from employees e where e.id = auth.uid())
  )
$$;

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select 'admin'::text from platform_admins pa where pa.user_id = auth.uid() and pa.active_company_id is not null),
    (select e.role from employees e where e.id = auth.uid())
  )
$$;

-- Cada pessoa sempre lê o próprio cadastro, mesmo vendo outra empresa.
drop policy if exists employees_read_self on public.employees;
create policy employees_read_self on public.employees for select using (id = auth.uid());

-- Quem não bate ponto (ex.: administradores) fica fora do banco de horas e dos relatórios.
alter table public.employees add column if not exists tracks_time boolean not null default true;
-- Dono da plataforma não bate ponto (feito à parte, por e-mail):
-- update public.employees set tracks_time = false where id = (select id from auth.users where email = '<e-mail>');
