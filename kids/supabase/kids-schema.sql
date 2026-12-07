-- =====================================================================
-- أبطال رحلتي — جداول تطبيق متابعة صلاة الأبناء وقراءتهم للقرآن
-- يُشغَّل مرة واحدة في نفس مشروع Supabase: SQL Editor ← New query ← Run
-- آمن لإعادة التشغيل. لا يمس جداول «رحلتي إلى الله».
-- =====================================================================

-- ---------- الأبناء المرتبطون بولي الأمر ----------
create table if not exists public.kids_members (
  user_id     uuid primary key references auth.users(id) on delete cascade,  -- حساب الابن
  parent_id   uuid not null references auth.users(id) on delete cascade,     -- حساب ولي الأمر
  name        text not null check (length(trim(name)) between 1 and 40),
  weekly_goal int  not null default 150 check (weekly_goal between 10 and 2000),
  reward      text not null default '' check (length(reward) <= 200),        -- مكافأة الأسبوع عند بلوغ الهدف
  created_at  timestamptz not null default now(),
  check (user_id <> parent_id)
);
create index if not exists kids_members_parent on public.kids_members (parent_id);

-- ---------- سجل يومي لكل ابن: الصلوات الخمس + القرآن ----------
-- حالة الصلاة: 0 لم يصلِّ بعد، 1 متأخرة، 2 في وقتها، 3 جماعة في المسجد
create table if not exists public.kids_days (
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day         date not null,
  fajr        smallint not null default 0 check (fajr    between 0 and 3),
  dhuhr       smallint not null default 0 check (dhuhr   between 0 and 3),
  asr         smallint not null default 0 check (asr     between 0 and 3),
  maghrib     smallint not null default 0 check (maghrib between 0 and 3),
  isha        smallint not null default 0 check (isha    between 0 and 3),
  quran_pages smallint not null default 0 check (quran_pages between 0 and 604),
  quran_where text check (length(quran_where) <= 120),                         -- وين وصل (سورة/صفحة)
  updated_at  timestamptz not null default now(),
  primary key (user_id, day)
);

create or replace function public.kids_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists kids_days_touch on public.kids_days;
create trigger kids_days_touch before update on public.kids_days
  for each row execute function public.kids_touch();

-- ---------- دوال مساعدة ----------
-- تاريخ اليوم بتوقيت دبي
create or replace function public.kids_today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Dubai')::date $$;

create or replace function public.kids_is_child(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.kids_members where user_id = p_uid) $$;

create or replace function public.kids_is_parent_of(p_child uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.kids_members where user_id = p_child and parent_id = auth.uid()) $$;

-- ولي الأمر يربط حساب ابنه باسم الدخول (مثل obaid ← obaid@rihlati.kids)
-- لا تُربط إلا حسابات النطاق @rihlati.kids حتى لا يُربط حساب شخص بالغ بالخطأ.
create or replace function public.kids_add_child(p_login text, p_name text)
returns public.kids_members
language plpgsql security definer set search_path = public, auth as $$
declare
  v_email text := lower(trim(p_login));
  v_kid   uuid;
  v_row   public.kids_members;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  if position('@' in v_email) = 0 then v_email := v_email || '@rihlati.kids'; end if;
  if v_email not like '%@rihlati.kids' then raise exception 'اكتب اسم دخول الابن فقط، مثل: obaid'; end if;
  if coalesce(length(trim(p_name)), 0) = 0 then raise exception 'اكتب اسم الابن'; end if;
  if public.kids_is_child(auth.uid()) then raise exception 'حساب الابن لا يمكنه إضافة أبناء'; end if;

  select id into v_kid from auth.users where lower(email) = v_email;
  if v_kid is null then raise exception 'لا يوجد حساب باسم الدخول هذا — أنشئه أولاً من Supabase'; end if;
  if v_kid = auth.uid() then raise exception 'لا يمكن إضافة حسابك نفسه'; end if;

  select * into v_row from public.kids_members where user_id = v_kid;
  if found and v_row.parent_id <> auth.uid() then raise exception 'هذا الحساب مرتبط بولي أمر آخر'; end if;

  insert into public.kids_members (user_id, parent_id, name) values (v_kid, auth.uid(), trim(p_name))
  on conflict (user_id) do update set name = excluded.name
  returning * into v_row;
  return v_row;
end $$;

-- ---------- الأمان ----------
alter table public.kids_members enable row level security;
alter table public.kids_days    enable row level security;

-- الابن يرى سجله، وولي الأمر يرى سجلات أبنائه
drop policy if exists "kids members read" on public.kids_members;
create policy "kids members read" on public.kids_members
  for select to authenticated using (user_id = auth.uid() or parent_id = auth.uid());
drop policy if exists "kids members parent update" on public.kids_members;
create policy "kids members parent update" on public.kids_members
  for update to authenticated using (parent_id = auth.uid()) with check (parent_id = auth.uid());
drop policy if exists "kids members parent delete" on public.kids_members;
create policy "kids members parent delete" on public.kids_members
  for delete to authenticated using (parent_id = auth.uid());

drop policy if exists "kids days read" on public.kids_days;
create policy "kids days read" on public.kids_days
  for select to authenticated using (user_id = auth.uid() or public.kids_is_parent_of(user_id));
-- الابن وحده يسجّل، لليوم أو الأمس فقط (لصلاة العشاء التي تُسجَّل صباحاً)
drop policy if exists "kids days child insert" on public.kids_days;
create policy "kids days child insert" on public.kids_days
  for insert to authenticated with check (
    user_id = auth.uid() and public.kids_is_child(auth.uid())
    and day between public.kids_today() - 1 and public.kids_today());
drop policy if exists "kids days child update" on public.kids_days;
create policy "kids days child update" on public.kids_days
  for update to authenticated
  using (user_id = auth.uid() and day between public.kids_today() - 1 and public.kids_today())
  with check (user_id = auth.uid() and public.kids_is_child(auth.uid())
    and day between public.kids_today() - 1 and public.kids_today());

grant usage on schema public to authenticated;
revoke all on public.kids_members, public.kids_days from anon, authenticated;
grant select, delete on public.kids_members to authenticated;
grant update (name, weekly_goal, reward) on public.kids_members to authenticated;
grant select, insert, update on public.kids_days to authenticated;
grant usage on schema public to authenticated;
revoke all on function public.kids_add_child(text, text) from public, anon;
grant execute on function public.kids_add_child(text, text) to authenticated;
grant execute on function public.kids_today(), public.kids_is_child(uuid), public.kids_is_parent_of(uuid) to authenticated;
