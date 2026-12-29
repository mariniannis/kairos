/**
 * Google Calendar se leagă separat de contul Kairos: merge cu orice cont Google, chiar dacă pe acela
 * îl folosește și altcineva ca să intre în Kairos. Primim doar dreptul de a citi calendarul, timp de o oră.
 */
const CLIENT_ID = '291734440274-r9bqn3g8pes6kln3c2lm928nnd0v5o9e.apps.googleusercontent.com'; // public, nu e secret
const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const STATE = 'kairos.gstate';

export function googleUrl(origin: string, state: string, hint: string, choose: boolean) {
  const q = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: `${origin}/`, response_type: 'token', scope: SCOPE, state });
  if (choose || !hint) q.set('prompt', 'select_account'); else q.set('login_hint', hint);
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** Răspunsul Google din fragment. null = nu e un răspuns Google. `want` e codul trimis la plecare. */
export function readGoogle(hash: string, want: string | null): { token: string } | 'refused' | null {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const token = q.get('access_token');
  if (!q.has('state') || (!token && !q.has('error'))) return null;
  if (!token || !want || q.get('state') !== want) return 'refused'; // un link făcut de altcineva nu poate lega un calendar străin
  return (q.get('scope') ?? '').split(' ').includes(SCOPE) ? { token } : 'refused';
}

export function leaveForGoogle(hint: string, choose: boolean) {
  const state = crypto.randomUUID();
  sessionStorage.setItem(STATE, state);
  location.assign(googleUrl(location.origin, state, hint, choose));
}

/** La pornire: ia răspunsul și îl scoate din adresă și istoric, înainte să-l vadă altcineva. */
export function takeGoogle() {
  const r = readGoogle(location.hash, sessionStorage.getItem(STATE));
  if (r) { sessionStorage.removeItem(STATE); history.replaceState(null, '', '/?tab=cal'); }
  return r;
}
export const forgetGoogle = () => sessionStorage.removeItem(STATE);
