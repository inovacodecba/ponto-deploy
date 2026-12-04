-- Aplicada no projeto Supabase em 2026-12-04.
-- Nova opção: funcionário vê só o ponto (sem horas do mês nem saldo).
alter table public.companies drop constraint if exists companies_employee_balance_view_check;
alter table public.companies add constraint companies_employee_balance_view_check
  check (employee_balance_view in ('all', 'overtime', 'deficit', 'hidden', 'punches_only'));
