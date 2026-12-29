// Autentificare cu username: caută emailul pe server (clientul nu îl vede) și face login-ul prin Supabase Auth.
// Răspuns identic pentru „nu există” și „parolă greșită”; blocare progresivă per username și per IP.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const ORIGIN = Deno.env.get('APP_ORIGIN') ?? '';

const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Vary': 'Origin' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// IP-ul clientului: doar din hop-ul de încredere (ultima intrare adăugată de proxy-ul Supabase), niciodată din ce trimite clientul primul.
function clientIp(req: Request): string {
  const cf = req.headers.get('cf-connecting-ip');
  if (cf) return cf;
  const xff = (req.headers.get('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return xff[xff.length - 1] ?? 'unknown';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST' || req.headers.get('origin') !== ORIGIN) return json({ error: 'forbidden' }, 403);
  let username = '', password = '';
  try { ({ username, password } = await req.json()); } catch { return json({ error: 'bad' }, 400); }
  if (typeof username !== 'string' || !/^[a-z0-9_.]{3,24}$/.test(username) || typeof password !== 'string' || password.length > 128) return json({ error: 'invalid' }, 401);

  const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });
  const ip = clientIp(req);
  const { data: allowed, error: gateErr } = await admin.rpc('login_begin', { p_user: username, p_ip: ip });
  if (gateErr) return json({ error: 'server' }, 500);
  if (!allowed) return json({ error: 'rate' }, 429);

  const { data: prof } = await admin.from('profiles').select('id').eq('username', username).maybeSingle();
  let email = '';
  if (prof) { const { data } = await admin.auth.admin.getUserById(prof.id); email = data.user?.email ?? ''; }

  // Pentru un username inexistent tot facem un login (pe o adresă imposibilă), ca timpul să fie la fel.
  const anon = createClient(URL, ANON, { auth: { persistSession: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email: email || `nobody-${crypto.randomUUID()}@invalid.invalid`, password });
  const ok = !error && !!data.session && !!email;
  if (ok) await admin.rpc('login_ok', { p_user: username, p_ip: ip });
  if (error?.status === 429) return json({ error: 'rate' }, 429);
  if (!ok) return json({ error: 'invalid' }, 401);
  return json({ access_token: data.session!.access_token, refresh_token: data.session!.refresh_token });
});
