-- Aplicada no projeto Supabase em 2026-12-04.
-- O que o funcionário vê do próprio saldo de horas: tudo, só extras, só devidas ou nada.
alter table public.companies
  add column if not exists employee_balance_view text not null default 'all'
  check (employee_balance_view in ('all', 'overtime', 'deficit', 'hidden'));
