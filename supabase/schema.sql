-- =====================================================================
-- رحلتي إلى الله — مخطط قاعدة بيانات Supabase (المرحلة 2)
-- يُشغَّل مرة واحدة من: Supabase Dashboard ← SQL Editor ← New query ← Run
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- الإنجازات ----------
create table if not exists public.entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_date  date not null,
  category    text not null,            -- مفتاح العبادة (prayer, quran, ...) أو custom
  title       text not null default '',
  amount      numeric,
  unit        text,
  done        boolean not null default false,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz                -- حذف ناعم يسمح بالاسترجاع
);
-- سجل واحد لكل عبادة في اليوم (الإنجازات الخاصة custom غير مقيدة)
create unique index if not exists entries_one_habit_per_day
  on public.entries (user_id, entry_date, category) where category <> 'custom' and deleted_at is null;
create index if not exists entries_user_date on public.entries (user_id, entry_date);

-- ---------- سجل النسخ (كل تعديل يُحفظ تلقائياً) ----------
create table if not exists public.entry_versions (
  id          bigserial primary key,
  entry_id    uuid not null references public.entries(id) on delete cascade,
  user_id     uuid not null,
  op          text not null,             -- INSERT / UPDATE / DELETE / RESTORE
  data        jsonb not null,            -- صورة السجل بعد التغيير
  changed_at  timestamptz not null default now()
);
create index if not exists entry_versions_entry on public.entry_versions (entry_id, changed_at desc);

-- ---------- الإعدادات ----------
create table if not exists public.settings (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- ---------- المشغّلات ----------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists entries_touch on public.entries;
create trigger entries_touch before update on public.entries
  for each row execute function public.touch_updated_at();
drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings
  for each row execute function public.touch_updated_at();

create or replace function public.log_entry_version() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_op text;
begin
  if tg_op = 'INSERT' then v_op := 'INSERT';
  elsif old.deleted_at is null and new.deleted_at is not null then v_op := 'DELETE';
  elsif old.deleted_at is not null and new.deleted_at is null then v_op := 'RESTORE';
  else v_op := 'UPDATE';
  end if;
  insert into public.entry_versions (entry_id, user_id, op, data) values (new.id, new.user_id, v_op, to_jsonb(new));
  return new;
end $$;

drop trigger if exists entries_version on public.entries;
create trigger entries_version after insert or update on public.entries
  for each row execute function public.log_entry_version();

-- ---------- الأمان: كل مستخدم يرى بياناته فقط ----------
alter table public.entries        enable row level security;
alter table public.entry_versions enable row level security;
alter table public.settings       enable row level security;

drop policy if exists "own entries" on public.entries;
create policy "own entries" on public.entries
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "read own versions" on public.entry_versions;
create policy "read own versions" on public.entry_versions
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- صلاحيات صريحة (مشاريع Supabase الجديدة لا تمنحها تلقائياً)
grant usage on schema public to authenticated;
grant select, insert, update on public.entries to authenticated;
grant select on public.entry_versions to authenticated;
grant select, insert, update on public.settings to authenticated;

-- لا حذف نهائي من الواجهة: الحذف ناعم عبر deleted_at
revoke delete on public.entries from authenticated;
revoke insert, update, delete on public.entry_versions from authenticated, anon;
revoke all on public.entries, public.settings, public.entry_versions from anon;
