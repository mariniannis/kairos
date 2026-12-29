// Trimite reminderele de învățat (Web Push). Rulat de pg_cron la 5 minute; protejat cu CRON_SECRET (din Vault).
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const SECRET = Deno.env.get('CRON_SECRET') ?? '';
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:kai@invalid.invalid', Deno.env.get('VAPID_PUBLIC')!, Deno.env.get('VAPID_PRIVATE')!);
const PUSH_HOST = /^https:\/\/(fcm\.googleapis\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;

function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}
/** Ora locală curentă în fusul utilizatorului: { day: 0-6, minutes: 0-1439 }. */
function localNow(tz: string) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '0';
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday')), minutes: +g('hour') * 60 + +g('minute') };
}

Deno.serve(async (req) => {
  if (SECRET.length < 32) return new Response('misconfigured', { status: 500 }); // fără secret, funcția nu rulează deloc
  if (!safeEqual(req.headers.get('authorization') ?? '', `Bearer ${SECRET}`)) return new Response('forbidden', { status: 403 });
  const { data: subs } = await admin.from('push_subs').select('*');
  let sent = 0;
  for (const s of subs ?? []) {
    try { // un rând defect nu oprește reminderele celorlalți
      if (!PUSH_HOST.test(s.endpoint)) continue;
      const now = localNow(s.tz);
      const due = (s.schedule as { days: number[]; time: string }[]).some((r) => {
        const m = /^(\d{2}):(\d{2})$/.exec(String(r?.time)); if (!m || !Array.isArray(r.days)) return false;
        const at = +m[1] * 60 + +m[2];
        return r.days.includes(now.day) && now.minutes >= at && now.minutes < at + 5;
      });
      if (!due) continue;
      // Rezervă întâi trimiterea: două rulări suprapuse nu pot trimite amândouă.
      const { data: mine } = await admin.from('push_subs').update({ last_sent: new Date().toISOString() }).eq('endpoint', s.endpoint)
        .or(`last_sent.is.null,last_sent.lt.${new Date(Date.now() - 6 * 60000).toISOString()}`).select('endpoint');
      if (!mine?.length) continue;
      // Text generic: numele abilităților nu ajung pe server.
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: 'Kai', body: 'E timpul pentru sesiunea de azi.', url: '/?tab=es' }), { TTL: 3600 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from('push_subs').delete().eq('endpoint', s.endpoint);
    }
  }
  return new Response(JSON.stringify({ sent }), { headers: { 'Content-Type': 'application/json' } });
});
