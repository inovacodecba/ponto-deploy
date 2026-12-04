-- Aplicada no projeto Supabase em 2026-12-04.
-- QR Code de cada local é sempre fixo (impresso).
alter table public.locations alter column qr_type set default 'static';
update public.locations set qr_type = 'static' where qr_type <> 'static';
