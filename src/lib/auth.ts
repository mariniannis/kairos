// Conturi. În producție: Supabase Auth (parolă, Google cu acces la Calendar, email de resetare).
// Fără configurare (VITE_SUPABASE_URL lipsă) aplicația merge în MOD LOCAL: contul trăiește doar pe acest
// dispozitiv (parola ca hash Argon2id), fără email de resetare și fără Google. Vezi SETUP.md.
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { argon2id, argon2Verify } from 'hash-wasm';
import { db } from './db';
import type { Doc, Remote } from './sync';

/** Versiunea termenilor acceptați la crearea contului; se schimbă odată cu public/termeni.html. */
export const TERMS = '2026-12-29';
/** De când se aplică versiunea de mai sus și ce aduce nou, pe scurt. Cel puțin 30 de zile după publicare. */
export const TERMS_FROM = '2026-12-29';
export const TERMS_NEW = 'Prima versiune a termenilor și a politicii de confidențialitate.';

export interface AuthUser { id: string; email: string; username: string; google: boolean; /** Ce versiune a termenilor a acceptat; lipsă = niciuna (de ex. cont nou cu Google). */ terms?: string }
export type AuthErr =
  | 'BAD_LOGIN' | 'USERNAME_TAKEN' | 'EMAIL_TAKEN' | 'WEAK' | 'RATE' | 'NETWORK' | 'NO_SERVER' | 'CONFIRM_EMAIL' | 'REAUTH' | 'UNKNOWN';
export class AuthError extends Error { code: AuthErr; constructor(code: AuthErr) { super(code); this.code = code; } }

export interface Auth {
  remote: boolean;
  current(): Promise<AuthUser | null>;
  signUp(a: { username: string; email: string; password: string; remember: boolean }): Promise<AuthUser>;
  signIn(a: { login: string; password: string; remember: boolean }): Promise<AuthUser>;
  signInWithGoogle(remember: boolean): Promise<void>;
  /** Leagă Google la contul deschis (nu schimbă contul, chiar dacă adresa Gmail e alta). */
  connectGoogle(): Promise<void>;
  /** Are serverul Google pornit? null = nu știm acum (fără net). */
  googleReady(): Promise<boolean | null>;
  acceptTerms(): Promise<void>;
  /** Șterge definitiv contul de pe server. */
  deleteAccount(password: string): Promise<void>;
  sendReset(email: string): Promise<void>;
  updatePassword(pw: string): Promise<void>;
  /** Sesiunea dispare de pe dispozitiv pe loc, înainte de orice cerere; restul (revocări) se face în fundal. */
  signOut(push?: Promise<string | null>): Promise<void>;
  /** Contul are parolă, deci o cerem înainte de ștergere. */
  hasPassword(): boolean;
  /** true dacă utilizatorul a venit din linkul de resetare (trebuie să-și aleagă parola nouă). */
  isRecovering(): boolean;
  /** Apelat când utilizatorul a deschis linkul de resetare din email. */
  onRecovery(cb: () => void): () => void;
  googleToken(): string | null;
  /** Anunță când apare, se schimbă sau dispare accesul Google (pentru useSyncExternalStore). */
  onGoogleToken(cb: () => void): () => void;
  /** Apelează o funcție de pe server (Kai). LocalAuth: NO_SERVER. */
  invoke<T>(fn: string, body: unknown): Promise<T>;
  /** Documentele sincronizate ale contului `uid` (nu ale oricui e conectat acum); null în modul local. */
  docsFor: ((uid: string) => Remote) | null;
  /** Salvează abonamentul push + programul reminderelor. */
  savePush(sub: PushSubscriptionJSON, schedule: { days: number[]; time: string }[]): Promise<void>;
  /** Șterge abonamentele push ale contului de pe server (înainte de ieșire/ștergere). */
  removePush(endpoint?: string): Promise<void>;
}

export const USERNAME_RE = /^[a-z0-9_.]{3,24}$/;
export const normUser = (u: string) => u.trim().toLowerCase();
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ---- „Ține-mă minte”: sesiunea stă în localStorage (rămâne) sau în sessionStorage (dispare la închidere).
const REM = 'kairos.remember';
const remembered = () => localStorage.getItem(REM) === '1';
const setRemember = (v: boolean) => (v ? localStorage.setItem(REM, '1') : localStorage.removeItem(REM));
export const isRemembered = remembered;
/** Parolele se compară după normalizarea Unicode (aceeași parolă tastată pe iPhone și pe PC). */
export const normPw = (p: string) => p.normalize('NFKC');

let googleAccess: string | null = null; // tokenul Google stă DOAR în memorie, niciodată pe disc
const googleSubs = new Set<() => void>();
const setGoogle = (t: string | null) => { if (t !== googleAccess) { googleAccess = t; if (t) localStorage.setItem('kairos.gcal', '1'); googleSubs.forEach((f) => f()); } };
/** Rămâne după reîncărcare doar faptul că ai legat Google, nu și accesul (el stă numai în memorie). */
export const hadGoogle = () => localStorage.getItem('kairos.gcal') === '1';
const onGoogleToken = (cb: () => void) => { googleSubs.add(cb); return () => { googleSubs.delete(cb); }; };
/** Sesiunile din care ai ieșit. O reîmprospătare de token pornită înainte de ieșire nu le mai poate scrie la loc. */
const gone = new Set<string>();
const sidOf = (jwt?: string): string => { try { return JSON.parse(atob(jwt!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).session_id ?? ''; } catch { return ''; } };
const EXPECT = 'kairos.expect'; // contul care a cerut reconectarea la Google
let otherAccount = false;
/** true o singură dată, dacă la reconectarea Google s-a ales alt cont. */
export const tookOtherAccount = () => { const v = otherAccount; otherAccount = false; return v; };
const sessionStore = {
  getItem: (k: string) => localStorage.getItem(k) ?? sessionStorage.getItem(k),
  setItem: (k: string, v: string) => {
    // Verificatorul PKCE trebuie să supraviețuiască unui tab nou (linkul din email): stă mereu în localStorage.
    if (k.endsWith('-code-verifier')) { localStorage.setItem(k, v); return; }
    // Tokenurile Google (provider_*) nu se scriu pe disc: un XSS nu le-ar putea citi din storage.
    try {
      const o = JSON.parse(v);
      if (o?.access_token && gone.has(sidOf(o.access_token))) return;
      if (o && typeof o === 'object' && ('provider_token' in o || 'provider_refresh_token' in o)) {
        if (o.provider_token) setGoogle(o.provider_token);
        delete o.provider_token; delete o.provider_refresh_token; v = JSON.stringify(o);
      }
    } catch { /* nu e JSON */ }
    const [keep, drop] = remembered() ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
    keep.setItem(k, v); drop.removeItem(k);
  },
  removeItem: (k: string) => { localStorage.removeItem(k); sessionStorage.removeItem(k); },
};

// ---- Supabase
function supaUser(s: Session | null): AuthUser | null {
  const u = s?.user;
  if (!u) return null;
  const md = u.user_metadata ?? {};
  const google = u.app_metadata?.provider === 'google';
  return { id: u.id, email: u.email ?? '', username: md.username ?? md.name ?? (u.email ?? '').split('@')[0], google, terms: typeof md.terms === 'string' ? md.terms : undefined };
}

export function mapSupaErr(e: { name?: string; message?: string; status?: number; code?: string } | null): AuthError {
  const m = (e?.message ?? '').toLowerCase();
  if (e?.status === 429 || m.includes('rate')) return new AuthError('RATE');
  if (m.includes('invalid login') || m.includes('invalid credentials')) return new AuthError('BAD_LOGIN');
  if (m.includes('database error saving new user')) return new AuthError('USERNAME_TAKEN'); // singura constrângere din trigger
  if (m.includes('already registered') || m.includes('already exists')) return new AuthError('CONFIRM_EMAIL'); // fără enumerare
  if (m.includes('weak') || m.includes('pwned') || e?.code === 'weak_password') return new AuthError('WEAK');
  if (m.includes('reauth')) return new AuthError('REAUTH');
  if (m.includes('email not confirmed')) return new AuthError('CONFIRM_EMAIL');
  // Safari spune „Load failed” când nu e net.
  if (m.includes('fetch') || m.includes('network') || m.includes('load failed') || e?.status === 0 || e?.name === 'AuthRetryableFetchError') return new AuthError('NETWORK');
  return new AuthError('UNKNOWN');
}

/** Sesiunea din linkul standard de resetare (#access_token=…&type=recovery). Orice alt fragment e ignorat. */
export function recoveryFrom(hash: string) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const access_token = q.get('access_token'), refresh_token = q.get('refresh_token');
  return q.get('type') === 'recovery' && access_token && refresh_token ? { access_token, refresh_token } : null;
}

export class SupabaseAuth implements Auth {
  remote = true;
  private url: string;
  private key: string;
  private sb: SupabaseClient;
  private session: Session | null = null;
  private recoveryCbs = new Set<() => void>();
  private recovering = false;
  private fromLink: ReturnType<typeof recoveryFrom>;
  constructor(url: string, key: string) {
    this.url = url; this.key = key;
    this.fromLink = recoveryFrom(location.hash);
    if (this.fromLink) history.replaceState(null, '', location.pathname); // tokenul nu rămâne în adresă / istoric
    this.sb = createClient(url, key, { auth: { storage: sessionStore, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
    this.sb.auth.onAuthStateChange((ev, s) => {
      if (s && gone.has(sidOf(s.access_token))) return;
      this.session = s;
      if (s?.provider_token) setGoogle(s.provider_token);
      if (ev === 'PASSWORD_RECOVERY') this.startRecovery();
    });
  }
  private startRecovery() { this.recovering = true; this.recoveryCbs.forEach((cb) => cb()); }
  /**
   * Linkurile din email merg și dacă iOS le deschide în Safari, în alt tab sau pe alt dispozitiv:
   * cele standard (planul gratuit) aduc sesiunea în fragment, cele cu șablon propriu (SETUP.md) un token_hash.
   */
  private async consumeEmailLink() {
    if (this.fromLink) {
      const s = this.fromLink; this.fromLink = null;
      const { error } = await this.sb.auth.setSession(s);
      if (error) throw mapSupaErr(error);
      this.startRecovery();
      return;
    }
    const q = new URLSearchParams(location.search);
    const token_hash = q.get('token_hash'), type = q.get('type');
    if (!token_hash || (type !== 'recovery' && type !== 'email')) return;
    history.replaceState(null, '', location.pathname); // tokenul nu rămâne în bara de adrese / istoric
    const { error } = await this.sb.auth.verifyOtp({ token_hash, type });
    if (error) throw mapSupaErr(error);
    if (type === 'recovery') this.startRecovery();
  }
  async current() {
    await this.consumeEmailLink().catch(() => {});
    const { data } = await this.sb.auth.getSession(); this.session = data.session;
    const want = sessionStorage.getItem(EXPECT);
    if (want && data.session) {
      sessionStorage.removeItem(EXPECT);
      if (data.session.user.id !== want) { otherAccount = true; void this.signOut(); return null; }
    }
    return supaUser(data.session);
  }
  isRecovering() { return this.recovering; }
  async signUp({ username, email, password, remember }: { username: string; email: string; password: string; remember: boolean }) {
    const u = normUser(username);
    setRemember(remember);
    const { data, error } = await this.sb.auth.signUp({ email: email.trim(), password: normPw(password), options: { data: { username: u, terms: TERMS }, emailRedirectTo: location.origin } });
    if (error) throw mapSupaErr(error);
    // Dacă emailul există deja, Supabase întoarce un user fără identități și trimite un email proprietarului.
    // Răspundem la fel ca pentru un cont nou („verifică emailul”), ca să nu dezvăluim cine are cont.
    if (data.user && data.user.identities?.length === 0) throw new AuthError('CONFIRM_EMAIL');
    if (!data.session) throw new AuthError('CONFIRM_EMAIL');
    return supaUser(data.session)!;
  }
  async signIn({ login, password, remember }: { login: string; password: string; remember: boolean }) {
    setRemember(remember); sessionStorage.removeItem(EXPECT);
    const l = login.trim();
    if (l.includes('@')) {
      const { data, error } = await this.sb.auth.signInWithPassword({ email: l, password: normPw(password) });
      if (error) throw mapSupaErr(error);
      return supaUser(data.session)!;
    }
    // Cu username: funcția de pe server caută emailul și face autentificarea; emailul nu ajunge la client.
    const { data, error } = await this.sb.functions.invoke('username-login', { body: { username: normUser(l), password: normPw(password) } });
    if (error || !data?.access_token) {
      const st = (error as { context?: { status?: number } } | null)?.context?.status;
      throw new AuthError(st === 429 ? 'RATE' : st === 401 ? 'BAD_LOGIN' : st ? 'UNKNOWN' : 'NETWORK');
    }
    const { data: s, error: e2 } = await this.sb.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
    if (e2) throw mapSupaErr(e2);
    return supaUser(s.session)!;
  }
  async signInWithGoogle(remember: boolean, hint?: string) {
    setRemember(remember);
    const { error } = await this.sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: location.origin,
        scopes: 'https://www.googleapis.com/auth/calendar.readonly',
        ...(hint ? { queryParams: { login_hint: hint } } : {}),
      },
    });
    if (error) throw mapSupaErr(error);
  }
  async acceptTerms() {
    const { error } = await this.sb.auth.updateUser({ data: { terms: TERMS } });
    if (error) throw mapSupaErr(error);
  }
  async googleReady() {
    try {
      const r = await fetch(`${this.url}/auth/v1/settings`, { headers: { apikey: this.key } });
      return r.ok ? ((await r.json()) as { external?: { google?: boolean } }).external?.google === true : null;
    } catch { return null; }
  }
  async connectGoogle() {
    const user = this.session?.user;
    if (!user) throw new AuthError('NO_SERVER');
    const linked = user.identities?.find((i) => i.provider === 'google');
    if (linked) { sessionStorage.setItem(EXPECT, user.id); return this.signInWithGoogle(remembered(), String(linked.identity_data?.email ?? '') || undefined); }
    const { error } = await this.sb.auth.linkIdentity({ provider: 'google', options: { redirectTo: location.origin, scopes: 'https://www.googleapis.com/auth/calendar.readonly' } });
    if (error) throw mapSupaErr(error);
  }
  hasPassword() { return !!this.session?.user.identities?.some((i) => i.provider === 'email'); }
  async deleteAccount(password: string) {
    const u = this.session?.user;
    if (!u) throw new AuthError('NO_SERVER');
    // Cine are telefonul deblocat în mână nu poate șterge contul: cerem parola sau o autentificare de acum câteva minute.
    if (this.hasPassword()) {
      const { error } = await this.sb.auth.signInWithPassword({ email: u.email!, password: normPw(password) });
      if (error) throw mapSupaErr(error);
    } else if (Date.now() - Date.parse(u.last_sign_in_at ?? '') > 10 * 60000 || !u.last_sign_in_at) throw new AuthError('REAUTH');
    const { error } = await this.sb.rpc('delete_me');
    if (error) throw mapSupaErr(error);
  }
  async sendReset(email: string) {
    // Fără PKCE: linkul PKCE merge doar în browserul care l-a cerut, iar Mail pe iPhone deschide Safari, nu aplicația.
    const mail = createClient(this.url, this.key, { auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'kairos-reset' } });
    const { error } = await mail.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin });
    // Răspundem la fel dacă emailul există sau nu (fără enumerare); doar limita de rată e semnalată.
    if (error && (error.status === 429 || /rate/i.test(error.message))) throw new AuthError('RATE');
  }
  async updatePassword(pw: string) {
    const { error } = await this.sb.auth.updateUser({ password: normPw(pw) });
    if (error) throw mapSupaErr(error);
    this.recovering = false;
    await this.sb.auth.signOut({ scope: 'others' }); // după resetare, celelalte sesiuni (poate ale unui atacator) se închid
  }
  async signOut(push?: Promise<string | null>) {
    // Întâi local și sincron: chiar dacă închizi aplicația acum sau n-ai net, la redeschidere nu mai ești autentificat.
    const s = this.session, google = googleAccess;
    if (s) gone.add(sidOf(s.access_token) || s.access_token);
    this.session = null; setGoogle(null); setRemember(false); sessionStorage.removeItem(EXPECT);
    for (const st of [localStorage, sessionStorage]) for (const k of Object.keys(st)) if (k.startsWith('sb-')) st.removeItem(k);
    // Apoi serverul, cu tokenurile de dinainte: oricât întârzie, nu atinge o sesiune nouă.
    const post = (url: string, init: RequestInit) => fetch(url, { ...init, keepalive: true, signal: AbortSignal.timeout(5000) }).catch(() => null);
    const jobs: Promise<unknown>[] = [];
    if (google) jobs.push(post('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: google }) }));
    if (s) jobs.push((async () => {
      let token = s.access_token;
      if ((s.expires_at ?? 0) * 1000 < Date.now()) {
        const r = await post(`${this.url}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: this.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }) });
        token = ((await r?.json().catch(() => null)) as { access_token?: string } | null)?.access_token ?? '';
        if (!token) return;
      }
      const headers = { apikey: this.key, Authorization: `Bearer ${token}` };
      const endpoint = await push?.catch(() => null);
      if (endpoint) await post(`${this.url}/rest/v1/push_subs?uid=eq.${s.user.id}&endpoint=eq.${encodeURIComponent(endpoint)}`, { method: 'DELETE', headers });
      await post(`${this.url}/auth/v1/logout?scope=local`, { method: 'POST', headers });
    })());
    await Promise.all(jobs);
  }
  onRecovery(cb: () => void) { this.recoveryCbs.add(cb); if (this.recovering) cb(); return () => { this.recoveryCbs.delete(cb); }; }
  googleToken = () => googleAccess;
  onGoogleToken = onGoogleToken;
  async invoke<T>(fn: string, body: unknown): Promise<T> {
    if (!this.session) throw new AuthError('NO_SERVER');
    const { data, error } = await this.sb.functions.invoke(fn, { body: body as Record<string, unknown> });
    if (error) {
      const st = (error as { context?: { status?: number } }).context?.status;
      throw new AuthError(st === 429 ? 'RATE' : st ? 'UNKNOWN' : 'NETWORK');
    }
    return data as T;
  }
  docsFor = (uid: string): Remote => ({
    revs: async () => {
      const { data, error } = await this.sb.from('docs').select('k,rev').eq('uid', uid).retry(false); // reluăm noi, iar starea din Cont arată imediat că nu merge netul
      if (error) throw mapSupaErr(error);
      return data;
    },
    pull: async (keys) => {
      const { data, error } = await this.sb.from('docs').select('k,rev,data').eq('uid', uid).in('k', keys).retry(false);
      if (error) throw mapSupaErr(error);
      return data as Doc[];
    },
    put: async (k, base, data) => {
      const { data: rev, error } = await this.sb.rpc('put_doc', { p_uid: uid, p_k: k, p_base: base, p_data: data });
      if (error) throw mapSupaErr(error);
      return typeof rev === 'number' ? rev : null;
    },
  });
  async removePush(endpoint?: string) {
    const uid = this.session?.user.id; if (!uid) return;
    const q = this.sb.from('push_subs').delete().eq('uid', uid);
    await (endpoint ? q.eq('endpoint', endpoint) : q);
  }
  async savePush(sub: PushSubscriptionJSON, schedule: { days: number[]; time: string }[]) {
    const uid = this.session?.user.id; if (!uid || !sub.endpoint || !sub.keys) throw new AuthError('NO_SERVER');
    const { error } = await this.sb.from('push_subs').upsert({ uid, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, schedule, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    if (error) throw mapSupaErr(error);
  }
}

// ---- Mod local (fără server)
interface LocalUser { id: string; username: string; email: string; hash: string }
const SESSION = 'kairos.local-session';
const DAY = 86400000;

const hashPw = (password: string) =>
  argon2id({ password, salt: crypto.getRandomValues(new Uint8Array(16)), parallelism: 1, iterations: 3, memorySize: 65536, hashLength: 32, outputType: 'encoded' });

class LocalAuth implements Auth {
  remote = false;
  private dummy: Promise<string> | null = null;
  private fails = 0;
  private until = 0;
  async current() {
    const raw = sessionStore.getItem(SESSION);
    if (!raw) return null;
    try {
      const s = JSON.parse(raw) as { u: string; exp: number };
      if (s.exp < Date.now()) { sessionStore.removeItem(SESSION); return null; }
      const row = await db.meta.get(`user:${s.u}`);
      const u = row?.value as LocalUser | undefined;
      return u ? { id: u.id, email: u.email, username: u.username, google: false } : null;
    } catch { return null; }
  }
  private start(u: LocalUser, remember: boolean) {
    setRemember(remember);
    sessionStore.setItem(SESSION, JSON.stringify({ u: u.username, exp: Date.now() + (remember ? 30 * DAY : DAY) }));
    return { id: u.id, email: u.email, username: u.username, google: false };
  }
  async signUp({ username, email, password, remember }: { username: string; email: string; password: string; remember: boolean }) {
    const u = normUser(username);
    if (await db.meta.get(`user:${u}`)) throw new AuthError('USERNAME_TAKEN');
    const all = await db.meta.where('key').startsWith('user:').toArray();
    if (all.some((r) => (r.value as LocalUser).email === email.trim().toLowerCase())) throw new AuthError('EMAIL_TAKEN');
    const hash = await hashPw(normPw(password));
    const user: LocalUser = { id: crypto.randomUUID(), username: u, email: email.trim().toLowerCase(), hash };
    await db.meta.put({ key: `user:${u}`, value: user });
    return this.start(user, remember);
  }
  async signIn({ login, password, remember }: { login: string; password: string; remember: boolean }) {
    if (Date.now() < this.until) throw new AuthError('RATE');
    const l = login.trim().toLowerCase();
    const all = await db.meta.where('key').startsWith('user:').toArray();
    const u = all.map((r) => r.value as LocalUser).find((x) => x.username === l || x.email === l);
    // Verificăm și când userul nu există (hash fals), ca durata să nu dezvăluie existența contului.
    this.dummy ??= hashPw(crypto.randomUUID());
    const ok = await argon2Verify({ password: normPw(password), hash: u?.hash ?? (await this.dummy) }).catch(() => false);
    if (!u || !ok) {
      this.fails++;
      if (this.fails >= 5) this.until = Date.now() + Math.min(300000, 15000 * 2 ** (this.fails - 5));
      throw new AuthError('BAD_LOGIN');
    }
    this.fails = 0;
    return this.start(u, remember);
  }
  async signInWithGoogle(): Promise<void> { throw new AuthError('NO_SERVER'); }
  async googleReady() { return false; }
  async acceptTerms() { /* contul local acceptă termenii la creare */ }
  async connectGoogle(): Promise<void> { throw new AuthError('NO_SERVER'); }
  hasPassword() { return true; }
  async deleteAccount(): Promise<void> { throw new AuthError('NO_SERVER'); }
  async sendReset(): Promise<void> { throw new AuthError('NO_SERVER'); }
  async updatePassword(): Promise<void> { throw new AuthError('NO_SERVER'); }
  async signOut() { sessionStore.removeItem(SESSION); setRemember(false); }
  isRecovering() { return false; }
  onRecovery() { return () => {}; }
  googleToken = () => null;
  onGoogleToken = onGoogleToken;
  docsFor = null;
  async invoke<T>(): Promise<T> { throw new AuthError('NO_SERVER'); }
  async savePush() { throw new AuthError('NO_SERVER'); }
  async removePush() {}
}

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
if (import.meta.env.PROD && !URL_ && import.meta.env.VITE_LOCAL_MODE !== '1') throw new Error('Build de producție fără Supabase: setează VITE_SUPABASE_URL sau construiește cu `npm run build:offline`.');
const KEY_ = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const auth: Auth = URL_ && KEY_ ? new SupabaseAuth(URL_, KEY_) : new LocalAuth();
