// @vitest-environment node
// Rulează migrațiile într-un Postgres adevărat (PGlite), cu schema `auth` minimă pe care o oferă Supabase.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
const db = new PGlite();
const val = async (q: string, p: unknown[] = []) => Object.values((await db.query<Record<string, unknown>>(q, p)).rows[0] ?? {})[0];
const as = async (role: string, uid: string | null, f: () => Promise<unknown>) => {
  await db.exec(`select set_config('t.uid', '${uid ?? ''}', false), set_config('t.role', '${role}', false); set role ${role};`);
  try { return await f(); } finally { await db.exec(`reset role; select set_config('t.uid', '', false), set_config('t.role', '', false);`); }
};

beforeAll(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, last_sign_in_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
    create function auth.role() returns text language sql stable as $$ select current_setting('t.role', true) $$;
    grant usage on schema auth, public to anon, authenticated, service_role;`);
  for (const f of ['0001_profiles', '0002_kai', '0003_sync']) await db.exec(readFileSync(new URL(`./migrations/${f}.sql`, import.meta.url), 'utf8'));
}, 60000);
beforeEach(async () => {
  await db.exec(`delete from auth.users; delete from login_attempts; delete from ai_global;
    insert into auth.users values ('${A}', 'a@x.ro', '{"username":"ana"}', now()), ('${B}', 'b@x.ro', '{"username":"bob"}', now() - interval '1 hour');`);
});

describe('sincronizarea', () => {
  const put = (uid: string, base: number, d: unknown, k = 'tasks', target = uid) => as('authenticated', uid, () => val('select put_doc($1, $2, $3, $4)', [target, k, base, JSON.stringify(d)]));
  it('scrie doar peste versiunea văzută și ține conturile separate', async () => {
    expect(await put(A, 0, [1])).toBe(1);
    expect(await put(A, 0, [9])).toBeNull(); // al doilea dispozitiv, care credea că nu există nimic
    expect(await put(A, 1, [1, 2])).toBe(2);
    expect(await put(A, 1, [9])).toBeNull();
    expect(await put(B, 0, [7])).toBe(1);
    const rows = await as('authenticated', A, () => db.query('select data from docs')) as { rows: { data: unknown }[] };
    expect(rows.rows).toEqual([{ data: [1, 2] }]);
  });
  it('refuză scrierea directă, vizitatorii și datele uriașe', async () => {
    await put(A, 0, [1]);
    for (const q of [`update docs set data = '[]'`, `delete from docs`, `insert into docs (uid, k, data) values ('${A}', 'x', '[]')`]) await expect(as('authenticated', A, () => db.query(q))).rejects.toThrow(/permission/);
    await expect(as('anon', null, () => db.query('select * from docs'))).rejects.toThrow(/permission/);
    await expect(as('anon', null, () => db.query(`select put_doc('${A}', 'tasks', 0, '[]')`))).rejects.toThrow(/permission/);
    await expect(put(A, 0, 'x'.repeat(1_000_001), 'food')).rejects.toThrow();
    await expect(put(A, 0, [], 'altceva')).rejects.toThrow();
    await expect(put(A, 0, [], 'food', B)).rejects.toThrow(/auth/); // sesiunea s-a schimbat între timp
  });
  it('documentele dispar odată cu contul', async () => {
    await put(A, 0, [1]);
    await as('authenticated', A, () => db.query('select delete_me()'));
    expect(await val('select count(*)::int from docs')).toBe(0);
  });
});

describe('limitarea conectării', () => {
  const begin = (ip = '1') => val('select login_begin($1, $2)', ['ana', ip]);
  const pass = (s: number) => db.exec(`update login_attempts set locked_until = locked_until - interval '${s} seconds', updated_at = updated_at - interval '${s} seconds'`);
  it('blochează după 5 încercări, iar după pauză lasă parola corectă să treacă', async () => {
    for (let i = 0; i < 5; i++) expect(await begin()).toBe(true);
    for (let i = 0; i < 20; i++) expect(await begin()).toBe(false); // insistența nu prelungește blocarea
    await pass(31);
    expect(await begin()).toBe(true);
    await db.query(`select login_ok('ana', '1')`);
    expect(await begin()).toBe(true);
  });
  it('mărește pauza după fiecare eșec, până la o oră', async () => {
    for (let i = 0; i < 5; i++) await begin();
    for (const s of [30, 60, 120]) { await pass(s - 5); expect(await begin()).toBe(false); await pass(6); expect(await begin()).toBe(true); }
  });
  it('un atacator cu multe adrese nu poate bloca victima mai mult de 5 secunde', async () => {
    for (let i = 0; i < 30; i++) expect(await begin(`x${i}`)).toBe(true);
    expect(await begin('acasa')).toBe(false);
    await pass(6);
    expect(await begin('acasa')).toBe(true);
  });
  it('șterge adresele IP după o zi și nu e accesibilă clienților', async () => {
    await begin('vechi'); await db.exec(`update login_attempts set updated_at = now() - interval '25 hours'`); await begin('nou');
    expect(await val(`select count(*)::int from login_attempts where bucket like '%vechi'`)).toBe(0);
    await expect(as('authenticated', A, () => db.query(`select login_begin('ana', '1')`))).rejects.toThrow(/permission/);
    await expect(as('authenticated', A, () => db.query('select * from login_attempts'))).rejects.toThrow(/permission/);
  });
});

describe('izolarea conturilor', () => {
  it('fiecare își vede doar profilul și își poate șterge doar contul lui', async () => {
    expect(await as('authenticated', A, () => val('select string_agg(username, \',\') from profiles'))).toBe('ana');
    await expect(as('anon', null, () => db.query('select delete_me()'))).rejects.toThrow(/permission/);
    await expect(as('authenticated', B, () => db.query('select delete_me()'))).rejects.toThrow(/reauth/); // sesiune veche
    await as('authenticated', A, () => db.query('select delete_me()'));
    expect(await val('select string_agg(username, \',\') from profiles')).toBe('bob');
  });
  it('notificările: doar serverul schimbă last_sent, iar celălalt cont nu le vede', async () => {
    await as('authenticated', A, () => db.query(`insert into push_subs (uid, endpoint, p256dh, auth, last_sent) values ('${A}', 'https://web.push.apple.com/x', 'p', 'a', now())`));
    expect(await val('select last_sent from push_subs')).toBeNull();
    await as('service_role', null, () => db.query('update push_subs set last_sent = now()'));
    expect(await val('select last_sent from push_subs')).not.toBeNull();
    await as('authenticated', A, () => db.query('update push_subs set last_sent = null'));
    expect(await val('select last_sent from push_subs')).not.toBeNull();
    expect(await as('authenticated', B, () => val('select count(*)::int from push_subs'))).toBe(0);
    await expect(as('authenticated', A, () => db.query(`insert into push_subs (uid, endpoint, p256dh, auth) values ('${A}', 'https://evil.ro/x', 'p', 'a')`))).rejects.toThrow();
  });
});

it('bugetul AI refuză peste plafon și nu lasă rezervarea agățată', async () => {
  const take = (uid: string, n: number) => val('select ai_take($1, $2, 100, 150)', [uid, n]);
  expect([await take(A, 90), await take(A, 20), await take(B, 70), await take(B, 60)]).toEqual([true, false, false, true]);
  expect(await val('select units from ai_global')).toBe(150);
  await db.query('select ai_settle($1, $2)', [A, -80]);
  expect(await val(`select units from ai_usage where uid = '${A}'`)).toBe(10);
});
