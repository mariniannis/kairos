-- Profiluri: username unic (litere mici, cifre, _ și .), legat de auth.users.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,24}$'),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "own profile read" on public.profiles for select using (auth.uid() = id);
-- Nicio politică de insert/update/delete pentru clienți: profilul se creează doar prin trigger.
-- Nu există nicio funcție publică „username disponibil”: un username luat face ca signUp să eșueze
-- (constrângerea unique din trigger), iar înregistrările sunt limitate de rata GoTrue.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u text := lower(coalesce(new.raw_user_meta_data->>'username', ''));
begin
  if u !~ '^[a-z0-9_.]{3,24}$' then
    -- conturile Google nu aleg username: generăm unul din email + sufix aleator
    u := left(regexp_replace(lower(split_part(new.email, '@', 1)), '[^a-z0-9_.]', '', 'g'), 18) || '_' || substr(md5(gen_random_uuid()::text), 1, 5);
  end if;
  insert into public.profiles (id, username) values (new.id, u);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Limitarea încercărilor de autentificare cu username (folosită doar de funcția username-login, cu service role).
create table if not exists public.login_attempts (
  bucket text primary key,          -- 'u:<username>' sau 'ip:<adresă>'
  fails int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.login_attempts enable row level security; -- fără politici: inaccesibil clienților

-- Un singur apel atomic, ÎNAINTE de verificarea parolei. Cât timp o cheie e blocată, cererile nu se numără și nu prelungesc
-- blocarea; după expirare trece exact o încercare reală, iar dacă și ea eșuează, pauza următoare e mai lungă.
-- Cheile: 'ui:<username>|<ip>' (de la a 5-a încercare: 30 s, 60 s, 2 min… până la 1 h)
--         'u:<username>'       (de la a 30-a: doar 5 s între încercări, ca nimeni să nu poată bloca victima)
--         'ip:<ip>'            (de la a 60-a: ca la prima cheie)
create or replace function public.login_begin(p_user text, p_ip text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare k text; n int; lim int; keys text[] := array['ip:' || p_ip, 'u:' || p_user, 'ui:' || p_user || '|' || p_ip];
begin
  delete from public.login_attempts where updated_at < now() - interval '1 day'; -- adresele IP nu se păstrează
  foreach k in array keys loop -- blochează rândurile în aceeași ordine, ca două cereri simultane să nu treacă împreună
    insert into public.login_attempts (bucket) values (k) on conflict (bucket) do update set bucket = excluded.bucket;
  end loop;
  if exists (select 1 from public.login_attempts where bucket = any(keys) and locked_until > now()) then return false; end if;
  foreach k in array keys loop
    lim := case when k like 'ui:%' then 5 when k like 'u:%' then 30 else 60 end;
    update public.login_attempts set
      fails = case when updated_at < now() - interval '1 hour' then 1 else least(fails, 1000) + 1 end, updated_at = now()
      where bucket = k returning fails into n;
    update public.login_attempts set locked_until = case
      when n < lim then null
      when k like 'u:%' then now() + interval '5 seconds'
      else now() + least(interval '1 hour', interval '30 seconds' * power(2, least(n - lim, 10))) end
      where bucket = k;
  end loop;
  return true;
end $$;
-- La succes se iartă doar perechea (username, ip) și contorul utilizatorului; contorul IP-ului scade doar cu timpul.
create or replace function public.login_ok(p_user text, p_ip text) returns void
language sql security definer set search_path = '' as $$
  delete from public.login_attempts where bucket in ('ui:' || p_user || '|' || p_ip, 'u:' || p_user);
$$;
revoke all on function public.login_begin(text, text), public.login_ok(text, text) from public, anon, authenticated;

-- Ștergerea definitivă a contului propriu (profilul, cota AI și notificările cad în cascadă).
create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  -- Un token furat nu ajunge: contul se șterge doar imediat după o autentificare (aplicația o cere chiar înainte).
  if not exists (select 1 from auth.users where id = auth.uid() and last_sign_in_at > now() - interval '10 minutes') then raise exception 'reauth'; end if;
  delete from public.login_attempts where bucket like 'ui:%' and split_part(substr(bucket, 4), '|', 1) = (select username from public.profiles where id = auth.uid());
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;
