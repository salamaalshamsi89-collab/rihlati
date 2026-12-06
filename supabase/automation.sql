-- =====================================================================
-- رحلتي إلى الله — دوال الأتمتة (المرحلة 3: Make + Outlook)
-- يُشغَّل مرة واحدة في SQL Editor بعد schema.sql
-- Make يستدعي هذه الدوال بالمفتاح العام + رمز سري (token)، دون مفتاح service_role
-- =====================================================================

-- رمز سري واحد يربط Make بحسابك. لا يُقرأ من التطبيق أو الـ API إطلاقاً.
create table if not exists public.automation (
  id       int primary key default 1 check (id = 1),
  user_id  uuid not null references auth.users(id) on delete cascade,
  token    text not null default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  created_at timestamptz not null default now()
);
alter table public.automation enable row level security;
revoke all on public.automation from anon, authenticated;

-- تعريف العبادات (مطابق لـ js/habits.js)
create or replace function public._habits() returns table(key text, title text, icon text, kind text, unit text, target numeric, excusable boolean)
language sql immutable as $$
  values
  ('prayer','الصلوات الخمس في وقتها','🕌','count','صلاة',5,true),
  ('sunnah','السنن الرواتب','🤲','count','ركعة',12,true),
  ('quran','تلاوة القرآن','📖','count','صفحة',5,false),
  ('baqarah','قراءة سورة البقرة','📗','count','صفحة',48,false),
  ('morning','أذكار الصباح','🌅','check',null,1,false),
  ('evening','أذكار المساء','🌇','check',null,1,false),
  ('istighfar','الاستغفار والتسبيح','📿','count','مرة',100,false),
  ('qiyam','قيام الليل / الوتر','🌙','check',null,1,true),
  ('duha','صلاة الضحى','🌤️','check',null,1,true),
  ('sadaqa','صدقة','💝','check',null,1,false),
  ('qada','صيام قضاء','⏳','check',null,1,true),
  ('fasting','صيام تطوع','🍃','check',null,1,true),
  ('ilm','طلب العلم','🎓','count','دقيقة',15,false),
  ('family','برّ وصلة رحم','🏡','check',null,1,false)
$$;

create or replace function public._user_by_token(p_token text) returns uuid
language sql stable security definer set search_path = public as $$
  select user_id from public.automation where token = p_token and length(coalesce(p_token,'')) >= 32
$$;

-- ---------------------------------------------------------------------
-- التقرير الأسبوعي (السبت ← الجمعة). p_force=true للإرسال التجريبي حتى لو كان موقوفاً.
-- ---------------------------------------------------------------------
create or replace function public.weekly_report(p_token text, p_force boolean default false, p_date date default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := public._user_by_token(p_token);
  s jsonb; v_today date; v_start date; v_end date; v_days int := 7;
  hidden text[]; html text; rows_html text := ''; custom_html text := '';
  r record; v_score int; v_active int; v_excused int; qada_total int; qada_done int; email text;
begin
  if uid is null then raise exception 'invalid token' using errcode = '28000'; end if;
  select coalesce(data,'{}'::jsonb) into s from public.settings where user_id = uid;
  s := coalesce(s, '{}'::jsonb);
  email := nullif(s->>'report_email','');
  if not p_force and (coalesce((s->>'alerts_paused')::boolean,false) or not coalesce((s->>'weekly_report_enabled')::boolean,true)) then
    return jsonb_build_object('send', false, 'reason', 'disabled');
  end if;
  if email is null then return jsonb_build_object('send', false, 'reason', 'no_email'); end if;

  v_today := coalesce(p_date, (now() at time zone 'Asia/Dubai')::date);
  v_start := v_today - ((extract(dow from v_today)::int + 1) % 7);
  v_end := v_start + 6;
  hidden := coalesce(array(select jsonb_array_elements_text(s->'hidden_habits')), '{}');

  create temp table if not exists _wk (d date, key text, achieved boolean, amount numeric, counted boolean) on commit drop;
  truncate _wk;
  insert into _wk
  select d::date, h.key,
         coalesce(case when h.kind = 'check' then e.done else coalesce(e.amount,0) >= h.target end, false),
         coalesce(e.amount, 0),
         not (h.excusable and exists (select 1 from entries x where x.user_id = uid and x.entry_date = d::date and x.category = 'excused' and x.done and x.deleted_at is null))
  from generate_series(v_start, v_end, interval '1 day') d
  cross join public._habits() h
  left join entries e on e.user_id = uid and e.entry_date = d::date and e.category = h.key and e.deleted_at is null
  where not (h.key = any(hidden));

  select round(avg(p))::int, count(*) filter (where n > 0) into v_score, v_active from (
    select d, case when count(*) filter (where counted) = 0 then 0
           else 100.0 * count(*) filter (where counted and achieved) / count(*) filter (where counted) end p,
           count(*) filter (where counted and achieved) n
    from _wk group by d) t;
  select count(distinct entry_date) into v_excused from entries where user_id = uid and category = 'excused' and done and deleted_at is null and entry_date between v_start and v_end;

  for r in
    select h.icon, h.title, h.kind, h.unit,
           count(*) filter (where w.counted and w.achieved) done_days,
           count(*) filter (where w.counted) eligible,
           sum(w.amount) filter (where w.counted) total
    from public._habits() h join _wk w on w.key = h.key
    group by h.key, h.icon, h.title, h.kind, h.unit, h.target
    having count(*) filter (where w.counted) > 0
    order by min(array_position(array(select key from public._habits()), h.key))
  loop
    rows_html := rows_html || format(
      '<tr><td style="padding:8px;border-bottom:1px solid #eee">%s %s</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:center">%s/%s</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:center">%s</td></tr>',
      r.icon, r.title, r.done_days, r.eligible, case when r.kind = 'count' then r.total::int || ' ' || r.unit else '—' end);
  end loop;

  select coalesce(string_agg(format('<li>%s: %s%s</li>', to_char(entry_date,'DD/MM'), title, coalesce(' — ' || nullif(notes,''), '')), '' order by entry_date), '')
    into custom_html from entries where user_id = uid and category = 'custom' and deleted_at is null and entry_date between v_start and v_end;

  qada_total := coalesce((s->>'qada_total')::int, 0);
  select count(*) into qada_done from entries where user_id = uid and category = 'qada' and done and deleted_at is null;

  html := format($h$<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:600px;margin:auto;color:#1d2b27">
<div style="background:#0f5c4d;color:#fff;padding:18px;border-radius:12px 12px 0 0"><h2 style="margin:0">رحلتي إلى الله — التقرير الأسبوعي</h2><p style="margin:6px 0 0">%s — %s</p></div>
<div style="background:#fffdf8;border:1px solid #e6dfcf;padding:18px;border-radius:0 0 12px 12px">
<table style="width:100%%;text-align:center;margin-bottom:12px"><tr>
<td><b style="font-size:26px;color:#0f5c4d">%s%%</b><br>نسبة الإنجاز</td>
<td><b style="font-size:26px;color:#0f5c4d">%s/7</b><br>أيام النشاط</td>
%s</tr></table>
<p style="font-weight:bold;color:#0f5c4d">%s</p>
<table style="width:100%%;border-collapse:collapse;font-size:14px"><tr style="color:#6b7a74"><th style="text-align:right;padding:8px">العبادة</th><th>الأيام</th><th>المجموع</th></tr>%s</table>
%s%s
<p style="color:#6b7a74;font-size:12px;margin-top:18px">أُرسل تلقائياً من تطبيق رحلتي إلى الله.</p></div></div>$h$,
    to_char(v_start,'DD/MM/YYYY'), to_char(v_end,'DD/MM/YYYY'), coalesce(v_score,0), coalesce(v_active,0),
    case when qada_total > 0 then format('<td><b style="font-size:26px;color:#0f5c4d">%s</b><br>متبقٍ من القضاء</td>', greatest(qada_total - qada_done, 0)) else '' end,
    case when coalesce(v_score,0) >= 85 then 'ما شاء الله، أسبوع مبارك! «أحبّ الأعمال إلى الله أدومها وإن قلّ».'
         when coalesce(v_score,0) >= 60 then 'أداء طيب، استمر وزد قليلاً في ما قصّرت فيه.'
         when coalesce(v_score,0) >= 30 then 'بداية جيدة، اختر عبادة واحدة وثبّتها هذا الأسبوع.'
         else 'لا تيأس، كل يوم فرصة جديدة للقرب من الله. ابدأ بخطوة صغيرة.' end,
    rows_html,
    case when custom_html <> '' then '<h3 style="color:#0f5c4d">إنجازات خاصة</h3><ul>' || custom_html || '</ul>' else '' end,
    case when v_excused > 0 then format('<p style="color:#6b7a74;font-size:13px">أيام العذر هذا الأسبوع: %s (لم تُحسب فيها الصلوات والصيام).</p>', v_excused) else '' end);

  return jsonb_build_object('send', true, 'to', email,
    'subject', format('تقريرك الأسبوعي — رحلتي إلى الله (%s – %s)', to_char(v_start,'DD/MM'), to_char(v_end,'DD/MM')),
    'html', html, 'score', coalesce(v_score,0), 'week_start', v_start, 'week_end', v_end);
end $$;

-- ---------------------------------------------------------------------
-- تذكيرات اليوم لـ Outlook Calendar: تُرجع مواعيد اليوم حسب الإعدادات.
-- ---------------------------------------------------------------------
create or replace function public.daily_reminders(p_token text, p_date date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := public._user_by_token(p_token); s jsonb; d date; ev jsonb := '[]'::jsonb; t text;
begin
  if uid is null then raise exception 'invalid token' using errcode = '28000'; end if;
  select coalesce(data,'{}'::jsonb) into s from public.settings where user_id = uid;
  s := coalesce(s, '{}'::jsonb);
  d := coalesce(p_date, (now() at time zone 'Asia/Dubai')::date);
  if coalesce((s->>'alerts_paused')::boolean,false) or not coalesce((s->>'calendar_reminders_enabled')::boolean,true)
     or not coalesce((s->>'daily_reminder_enabled')::boolean,true) then
    return jsonb_build_object('create', false, 'events', ev);
  end if;
  for t in select jsonb_array_elements_text(coalesce(s->'reminder_times', '["05:30","21:00"]'::jsonb)) loop
    ev := ev || jsonb_build_object(
      'subject', 'رحلتي إلى الله — وِردك اليومي 🤍',
      'start', to_char(d + t::time, 'YYYY-MM-DD"T"HH24:MI:SS'),
      'end',   to_char(d + t::time + interval '15 minutes', 'YYYY-MM-DD"T"HH24:MI:SS'),
      'timezone', 'Arabian Standard Time',
      'body', 'سجّل إنجازاتك اليوم: https://salamaalshamsi89-collab.github.io/rihlati/');
  end loop;
  return jsonb_build_object('create', jsonb_array_length(ev) > 0, 'date', d, 'events', ev);
end $$;

-- المفتاح العام (anon) يستطيع الاستدعاء، والحماية بالرمز السري
revoke all on function public.weekly_report(text, boolean, date), public.daily_reminders(text, date), public._user_by_token(text) from public;
grant execute on function public.weekly_report(text, boolean, date), public.daily_reminders(text, date) to anon, authenticated;
grant execute on function public._habits() to anon, authenticated;

-- إنشاء الرمز السري لحسابك (مرة واحدة) ثم عرضه — انسخه إلى Make فقط
insert into public.automation (user_id) select id from auth.users order by created_at limit 1 on conflict (id) do nothing;
select token as "الرمز السري — انسخه إلى Make" from public.automation;
