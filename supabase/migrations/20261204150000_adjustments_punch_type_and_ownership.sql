-- Aplicada no projeto Supabase em 2026-12-04.
-- Batida esquecida: guarda se era entrada, saída ou intervalo.
alter table public.time_adjustments
  add column if not exists punch_type text check (punch_type in ('entry', 'exit', 'break_start', 'break_end'));

-- Pedido só pode citar batida da própria pessoa.
drop policy if exists adjustments_insert on public.time_adjustments;
create policy adjustments_insert on public.time_adjustments for insert
  with check (
    employee_id = auth.uid()
    and company_id = public.my_company_id()
    and status = 'pending'
    and reviewed_at is null
    and review_note is null
    and (record_id is null or exists (
      select 1 from public.time_records r where r.id = record_id and r.employee_id = auth.uid()
    ))
  );
