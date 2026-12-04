-- Aplicada no projeto Supabase em 2026-12-04.
-- Acesso de gestão a empresas além da própria (ex.: gestora que cuida de dois escritórios).
create table if not exists public.company_access (
  user_id    uuid not null references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  role       text not null default 'manager' check (role in ('manager', 'admin')),
  created_at timestamptz not null default now(),
  primary key (user_id, company_id)
);
alter table public.company_access enable row level security;

-- Empresa que a pessoa escolheu ver (quando não é a própria). Só o backend acessa.
create table if not exists public.active_company (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade
);
alter table public.active_company enable row level security;

create or replace function public.my_company_id()
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(
    (select pa.active_company_id from platform_admins pa where pa.user_id = auth.uid()),
    (select ac.company_id from active_company ac
       join company_access ca on ca.user_id = ac.user_id and ca.company_id = ac.company_id
      where ac.user_id = auth.uid()),
    (select e.company_id from employees e where e.id = auth.uid())
  )
$$;

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select 'admin'::text from platform_admins pa where pa.user_id = auth.uid() and pa.active_company_id is not null),
    (select ca.role from active_company ac
       join company_access ca on ca.user_id = ac.user_id and ca.company_id = ac.company_id
      where ac.user_id = auth.uid()),
    (select e.role from employees e where e.id = auth.uid())
  )
$$;
