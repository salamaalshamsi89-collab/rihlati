-- إصلاح الخطأ: permission denied for table ...
grant usage on schema public to authenticated;
grant select, insert, update on public.entries to authenticated;
grant select on public.entry_versions to authenticated;
grant select, insert, update on public.settings to authenticated;
