// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';
import { SupabaseAuth } from './auth';

const jwt = (sid: string) => `h.${btoa(JSON.stringify({ session_id: sid, exp: 4e9 }))}.s`;
const session = (sid: string, uid = 'u1', expires_at = 4e9) => ({ access_token: jwt(sid), refresh_token: `r-${sid}`, token_type: 'bearer', expires_in: 3600, expires_at, user: { id: uid, email: 'a@b.test', app_metadata: {}, user_metadata: {}, aud: '', created_at: '' } });
const KEY = 'sb-proj-auth-token';
const stored = () => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((k) => k.startsWith('sb-'));

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('kairos.remember', '1'); });

it('fără net, ieșirea nu lasă nicio sesiune pe dispozitiv', async () => {
  vi.stubGlobal('fetch', () => new Promise(() => {})); // rețea blocată
  localStorage.setItem(KEY, JSON.stringify(session('s1')));
  const a = new SupabaseAuth('https://proj.supabase.co', 'anon');
  expect((await a.current())?.id).toBe('u1');
  void a.signOut();
  expect(stored()).toEqual([]); // imediat, fără să așteptăm rețeaua
  expect(localStorage.getItem('kairos.remember')).toBeNull();
  expect(await new SupabaseAuth('https://proj.supabase.co', 'anon').current()).toBeNull();
});

it('o ieșire întârziată nu atinge sesiunea nouă și folosește tokenul vechi', async () => {
  const calls: { url: string; auth?: string }[] = [];
  let release = () => {};
  const wait = new Promise<void>((r) => { release = r; });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => { calls.push({ url: String(url), auth: (init?.headers as Record<string, string>)?.Authorization }); await wait; return new Response('{}'); });
  localStorage.setItem(KEY, JSON.stringify(session('s2')));
  const a = new SupabaseAuth('https://proj.supabase.co', 'anon');
  await a.current();
  const out = a.signOut(Promise.resolve('https://push.test/1'));
  localStorage.setItem(KEY, JSON.stringify(session('s3', 'u2'))); // altcineva a intrat între timp
  release(); await out;
  expect(JSON.parse(localStorage.getItem(KEY)!).user.id).toBe('u2');
  expect(calls.map((c) => c.url.split('?')[0])).toEqual(['https://proj.supabase.co/rest/v1/push_subs', 'https://proj.supabase.co/auth/v1/logout']);
  expect(calls.every((c) => c.auth === `Bearer ${jwt('s2')}`)).toBe(true);
});
