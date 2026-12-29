-- ===== Sincronizare între dispozitive =====
-- Un document pe colecție (teme, bani, mese…), cu versiune. Clientul citește direct, dar scrie doar prin put_doc.
create table if not exists public.docs (
  uid uuid not null references auth.users(id) on delete cascade,
  k text not null check (k in ('tasks', 'settings', 'money', 'food', 'learn', 'kai', 'moodle')),
  rev int not null default 1,
  data jsonb not null check (octet_length(data::text) <= 1000000),
  updated_at timestamptz not null default now(),
  primary key (uid, k)
);
alter table public.docs enable row level security;
drop policy if exists "own docs read" on public.docs;
create policy "own docs read" on public.docs for select using ((select auth.uid()) = uid);

-- Scrie doar peste versiunea văzută de client. null = alt dispozitiv a scris între timp: clientul aduce, îmbină și reîncearcă.
create or replace function public.put_doc(p_uid uuid, p_k text, p_base int, p_data jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare r int; me uuid := auth.uid();
begin
  -- p_uid: datele unui cont nu pot ajunge în altul, chiar dacă între timp te-ai conectat cu el în altă fereastră.
  if me is null or me is distinct from p_uid then raise exception 'auth'; end if;
  if p_base = 0 then
    insert into public.docs (uid, k, data) values (me, p_k, p_data) on conflict (uid, k) do nothing returning rev into r;
  else
    update public.docs set data = p_data, rev = rev + 1, updated_at = now() where uid = me and k = p_k and rev = p_base returning rev into r;
  end if;
  return r;
end $$;
revoke all on function public.put_doc(uuid, text, int, jsonb) from public, anon;
grant execute on function public.put_doc(uuid, text, int, jsonb) to authenticated;

-- Proiectele Supabase noi nu mai dau drepturi implicite pe tabele: le spunem exact, tabel cu tabel.
revoke all on public.docs, public.profiles, public.push_subs, public.login_attempts, public.ai_usage, public.ai_global from anon, authenticated;
grant select on public.docs, public.profiles to authenticated;
grant select, insert, update, delete on public.push_subs to authenticated;
grant all on public.docs, public.profiles, public.push_subs, public.login_attempts, public.ai_usage, public.ai_global to service_role;
grant execute on function public.login_begin(text, text), public.login_ok(text, text), public.ai_take(uuid, int, int, int), public.ai_settle(uuid, int) to service_role;

-- O interogare fără date, ca proiectul gratuit să nu intre în pauză (vezi .github/workflows/ci.yml).
create or replace function public.ping() returns int language sql stable set search_path = '' as 'select 1';
revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
