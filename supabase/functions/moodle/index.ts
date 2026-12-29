// Aduce calendarul de pe online.ase.ro (browserul nu poate, din cauza CORS). Nu salvează nimic și nu poate cere altă adresă.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const ORIGIN = Deno.env.get('APP_ORIGIN') ?? '';
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', Vary: 'Origin' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
// Aceeași listă ca la Kai, dacă e setată: funcția nu e un releu pentru oricine își face cont.
const ALLOWED = new Set((Deno.env.get('KAI_ALLOWED_EMAILS') ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean));
const URL_RE = /^https:\/\/online\.ase\.ro\/calendar\/export_execute\.php\?userid=\d{1,12}&authtoken=[a-zA-Z0-9]{20,128}&preset_what=all&preset_time=recentupcoming$/;
const MAX = 2_000_000;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST' || req.headers.get('origin') !== ORIGIN) return json({ error: 'forbidden' }, 403);
  const { data: u } = await admin.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer /, ''));
  if (!u.user) return json({ error: 'auth' }, 401);
  if (ALLOWED.size && !ALLOWED.has((u.user.email ?? '').toLowerCase())) return json({ error: 'forbidden' }, 403);
  let url = '';
  try { url = String((await req.json()).url); } catch { return json({ error: 'bad' }, 400); }
  if (!URL_RE.test(url)) return json({ error: 'link' });
  try {
    // Fără redirecționări: linkul trebuie să răspundă chiar ASE, nu o altă adresă.
    const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CalendarSync)' } });
    if (r.status !== 200 || !r.body) { await r.body?.cancel(); return json({ error: 'down' }); }
    const parts: Uint8Array[] = []; let size = 0;
    for await (const c of r.body) { size += c.length; if (size > MAX) return json({ error: 'down' }); parts.push(c); }
    const text = await new Blob(parts as BlobPart[]).text();
    // Moodle răspunde cu 200 și un text scurt când codul nu mai e valabil; textul nu merge mai departe.
    if (!/^\uFEFF?BEGIN:VCALENDAR/.test(text)) return json({ error: /invalid authentication/i.test(text) ? 'link' : 'down' });
    return json({ ics: text });
  } catch { return json({ error: 'down' }); }
});
