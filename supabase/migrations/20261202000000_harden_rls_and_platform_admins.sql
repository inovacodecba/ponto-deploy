-- Aplicada no projeto Supabase em 2026-12-02.

-- Funcionário não altera o próprio cadastro direto no banco (podia virar admin ou trocar de empresa).
drop policy if exists employees_self_update on public.employees;

-- Batidas, auditoria e aparelhos só pelo backend, que valida QR Code, GPS e aparelho.
drop policy if exists records_insert on public.time_records;
drop policy if exists audit_insert on public.audit_logs;
drop policy if exists devices_write on public.employee_devices;

-- Pedido de ajuste: sempre na própria empresa e sempre nasce pendente.
drop policy if exists adjustments_insert on public.time_adjustments;
create policy adjustments_insert on public.time_adjustments for insert
  with check (
    employee_id = auth.uid()
    and company_id = public.my_company_id()
    and status = 'pending'
    and reviewed_at is null
    and review_note is null
  );

-- Donos da plataforma: cadastram empresas. Sem políticas de RLS: só o backend (service role) acessa.
create table if not exists public.platform_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;

-- Cadastro do primeiro dono (feito à parte, por e-mail):
-- insert into public.platform_admins (user_id) select id from auth.users where email = '<e-mail>';
