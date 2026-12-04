-- Aplicada no projeto Supabase em 2026-12-04.
-- Justificativas de atraso/falta com anexo (ex.: atestado).
create table if not exists public.justifications (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies(id),
  employee_id     uuid not null references public.employees(id),
  date            date not null,
  kind            text not null check (kind in ('late', 'absence', 'early_leave', 'other')),
  reason          text not null check (length(trim(reason)) >= 3),
  attachment_path text,
  status          text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  review_note     text,
  reviewed_by     uuid references public.employees(id),
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists justifications_company_status_idx on public.justifications (company_id, status, created_at desc);
create index if not exists justifications_employee_idx on public.justifications (employee_id, created_at desc);

alter table public.justifications enable row level security;

create policy justifications_insert_own on public.justifications for insert
  with check (
    employee_id = auth.uid()
    and company_id = public.my_company_id()
    and status = 'pending' and reviewed_at is null and reviewed_by is null and review_note is null
  );

create policy justifications_read on public.justifications for select
  using (
    employee_id = auth.uid()
    or (company_id = public.my_company_id() and public.my_role() in ('manager', 'admin'))
  );

create policy justifications_review on public.justifications for update
  using (company_id = public.my_company_id() and public.my_role() in ('manager', 'admin'))
  with check (company_id = public.my_company_id());

-- Pasta privada para os anexos: <empresa>/<funcionário>/<arquivo>, até 10 MB, imagem ou PDF.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('justificativas', 'justificativas', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

create policy justificativas_upload_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'justificativas'
    and (storage.foldername(name))[1] = public.my_company_id()::text
    and (storage.foldername(name))[2] = auth.uid()::text
  );

create policy justificativas_read on storage.objects for select to authenticated
  using (
    bucket_id = 'justificativas'
    and (
      (storage.foldername(name))[2] = auth.uid()::text
      or ((storage.foldername(name))[1] = public.my_company_id()::text and public.my_role() in ('manager', 'admin'))
    )
  );
