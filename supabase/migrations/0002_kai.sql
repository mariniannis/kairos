-- ===== Kai: cotă AI per utilizator + plafon global de cheltuieli =====
create table if not exists public.ai_usage (uid uuid not null references auth.users(id) on delete cascade, day date not null default current_date, units int not null default 0, primary key (uid, day));
create table if not exists public.ai_global (day date primary key default current_date, units int not null default 0);
alter table public.ai_usage enable row level security; -- fără politici: doar funcțiile de pe server
alter table public.ai_global enable row level security;

-- Rezervă `p_units` (cost estimat al cererii). Refuză dacă depășește cota utilizatorului sau plafonul global.
create or replace function public.ai_take(p_uid uuid, p_units int, p_cap int, p_global int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare c int; g int;
begin
  insert into public.ai_global as a (day, units) values (current_date, p_units)
    on conflict (day) do update set units = a.units + p_units returning units into g;
  insert into public.ai_usage as a (uid, day, units) values (p_uid, current_date, p_units)
    on conflict (uid, day) do update set units = a.units + p_units returning units into c;
  if c > p_cap or g > p_global then
    update public.ai_usage set units = units - p_units where uid = p_uid and day = current_date;
    update public.ai_global set units = units - p_units where day = current_date;
    return false;
  end if;
  return true;
end $$;
-- Corectează rezervarea după costul real (sau o returnează integral dacă cererea a eșuat).
create or replace function public.ai_settle(p_uid uuid, p_delta int) returns void
language sql security definer set search_path = '' as $$
  update public.ai_usage set units = greatest(0, units + p_delta) where uid = p_uid and day = current_date;
  update public.ai_global set units = greatest(0, units + p_delta) where day = current_date;
$$;
revoke all on function public.ai_take(uuid, int, int, int), public.ai_settle(uuid, int) from public, anon, authenticated;

-- ===== Notificări push =====
-- Pe server stă doar programul (zile + oră), fără numele abilităților: notificarea e generică.
create table if not exists public.push_subs (
  uid uuid not null references auth.users(id) on delete cascade,
  endpoint text primary key check (
    endpoint ~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
    and length(endpoint) < 1024),
  p256dh text not null check (length(p256dh) < 200),
  auth text not null check (length(auth) < 100),
  schedule jsonb not null default '[]' check (jsonb_typeof(schedule) = 'array' and jsonb_array_length(schedule) <= 20 and octet_length(schedule::text) < 4096),
  tz text not null default 'Europe/Bucharest' check (length(tz) < 64),
  last_sent timestamptz
);
alter table public.push_subs enable row level security;
create policy "own subs" on public.push_subs for all using (auth.uid() = uid) with check (auth.uid() = uid);

-- Validare strictă la scriere: fus orar real, intrări {days:[0-6], time:'HH:MM'}, maxim 5 dispozitive per cont.
create or replace function public.push_subs_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare e jsonb;
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.tz) then raise exception 'tz'; end if;
  for e in select * from jsonb_array_elements(new.schedule) loop
    if jsonb_typeof(e) <> 'object' or (e->>'time') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or jsonb_typeof(e->'days') <> 'array' or jsonb_array_length(e->'days') > 7
       or exists (select 1 from jsonb_array_elements_text(e->'days') d where d !~ '^[0-6]$') then raise exception 'schedule'; end if;
  end loop;
  if tg_op = 'INSERT' and (select count(*) from public.push_subs where uid = new.uid) >= 5 then raise exception 'too_many'; end if;
  if coalesce(auth.role(), '') <> 'service_role' then -- doar serverul modifică last_sent
    new.last_sent := case when tg_op = 'UPDATE' then old.last_sent else null end;
  end if;
  return new;
end $$;
drop trigger if exists push_subs_guard on public.push_subs;
create trigger push_subs_guard before insert or update on public.push_subs for each row execute function public.push_subs_guard();

-- Programare: secretul stă în Supabase Vault, nu în text clar în cron.job.
--   select vault.create_secret('<CRON_SECRET>', 'cron_secret');
--   select cron.schedule('kai-remind', '*/5 * * * *', $$
--     select net.http_post(url := '<URL_PROIECT>/functions/v1/remind',
--       headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')))
--   $$);
