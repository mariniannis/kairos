import { useEffect, useId, useState } from 'react';
import { Kai, type KaiMood } from '../components/Kai';
import { Icon, I, Checkbox, Legal } from '../components/ui';
import { useGoogleReady } from '../components/useGoogleReady';
import { auth, AuthError, EMAIL_RE, normUser, USERNAME_RE, type AuthErr, type AuthUser } from '../lib/auth';
import { checkPassword, isBreached, loadStrength, PW_MIN } from '../lib/password';

type View = 'welcome' | 'signup' | 'login' | 'forgot' | 'sent' | 'confirm' | 'reset';
type FieldKey = 'username' | 'email' | 'pw' | 'login';

const MSG: Partial<Record<AuthErr, string>> = {
  BAD_LOGIN: 'Date greșite.',
  USERNAME_TAKEN: 'Username-ul e luat.',
  EMAIL_TAKEN: 'Există deja un cont cu acest email.',
  WEAK: 'Parola nu e destul de sigură.',
  RATE: 'Prea multe încercări. Așteaptă puțin.',
  NETWORK: 'Fără conexiune.',
  NO_SERVER: 'Momentan indisponibil.',
  UNKNOWN: 'Ceva n-a mers. Încearcă din nou.',
};
const FIELD_OF: Partial<Record<AuthErr, FieldKey>> = { USERNAME_TAKEN: 'username', EMAIL_TAKEN: 'email', WEAK: 'pw', BAD_LOGIN: 'pw' };

function Field({ label, type = 'text', value, onChange, auto, error, inputMode, describedBy, disabled }: {
  label: string; type?: string; value: string; onChange: (v: string) => void; auto: string; error?: string; inputMode?: 'email' | 'text'; describedBy?: string; disabled?: boolean;
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  const pw = type === 'password';
  const desc = [error ? `${id}-e` : '', describedBy ?? ''].filter(Boolean).join(' ') || undefined;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label htmlFor={id} style={{ fontSize: 13, fontWeight: 600, color: 'var(--mu)' }}>{label}</label>
      <div style={{ position: 'relative' }}>
        <input id={id} className="field" type={pw ? (show ? 'text' : 'password') : type} value={value} autoComplete={auto} inputMode={inputMode} disabled={disabled}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={error ? true : undefined} aria-describedby={desc}
          onChange={(e) => onChange(e.target.value)} style={{ paddingRight: pw ? 56 : 16, borderColor: error ? 'var(--bad)' : undefined }} />
        {pw && (
          <button type="button" className="press" onClick={() => setShow(!show)} aria-label={show ? 'Ascunde parola' : 'Arată parola'} aria-pressed={show}
            style={{ position: 'absolute', right: 4, top: 4, bottom: 4, width: 48, border: 0, borderRadius: 12, background: 'transparent', color: 'var(--mu)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon d={show ? I.eyeOff : I.eye} size={21} />
          </button>
        )}
      </div>
      {error && <span id={`${id}-e`} role="alert" style={{ fontSize: 13, color: 'var(--bad)' }}>{error}</span>}
    </div>
  );
}

const Remember = ({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) => <Checkbox value={value} onChange={onChange}>Ține-mă minte</Checkbox>;

function Strength({ id, pw, personal, ready }: { id: string; pw: string; personal: string[]; ready: boolean }) {
  const c = checkPassword(pw, personal);
  const level = !pw || !ready ? (pw && !c.length ? 1 : 0) : !c.length || c.score <= 1 ? 1 : c.score === 2 ? 2 : c.score === 3 ? 3 : 4;
  const col = ['var(--line)', 'var(--bad)', 'var(--t0)', 'var(--ok)', 'var(--ok)'][level];
  const label = !pw ? `Minim ${PW_MIN} caractere` : !c.length ? `${pw.length}/${PW_MIN}` : !ready ? '…' : c.personal ? 'Fără username sau email în parolă' : ['Foarte slabă', 'Slabă', 'Medie', 'Puternică', 'Foarte puternică'][c.score];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: -6 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }} aria-hidden="true">
        {[1, 2, 3, 4].map((i) => <span key={i} style={{ height: 4, borderRadius: 2, background: i <= level ? col : 'var(--line)', transition: 'background .3s' }} />)}
      </div>
      <span id={id} aria-live="polite" style={{ fontSize: 13, color: 'var(--mu)' }}>{label}</span>
    </div>
  );
}

/** Butonul „Continuă cu Google” după ghidul de brand Google (varianta întunecată, „G”-ul oficial). */
function GoogleBtn({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" className="press" onClick={onClick} disabled={disabled}
      style={{ minHeight: 56, borderRadius: 'var(--r-ctl)', border: '1px solid #8E918F', background: '#131314', color: '#E3E3E3', fontSize: 16, fontWeight: 600, fontFamily: 'var(--f-ui)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
      Continuă cu Google
    </button>
  );
}

export function AuthScreen({ onAuthed, recovery, onRecovered }: { onAuthed: (u: AuthUser) => void; recovery: boolean; onRecovered: () => void }) {
  const [view, setView] = useState<View>(recovery ? 'reset' : 'welcome');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [login, setLogin] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [fieldErr, setFieldErr] = useState<Partial<Record<FieldKey, string>>>({});
  const [tried, setTried] = useState(false);
  const [shake, setShake] = useState(0);
  const [ready, setReady] = useState(false);
  const [cool, setCool] = useState(0);
  const [agree, setAgree] = useState(false);
  const strengthId = useId();
  const canGoogle = useGoogleReady();

  if (recovery && view !== 'reset') setView('reset');
  useEffect(() => { if (view === 'signup' || view === 'reset') void loadStrength().then(() => setReady(true)); }, [view]);
  useEffect(() => { if (cool <= 0) return; const t = setTimeout(() => setCool((c) => c - 1), 1000); return () => clearTimeout(t); }, [cool]);

  const go = (v: View) => {
    if (v === 'forgot' && !email && login.includes('@')) setEmail(login.trim());
    setView(v); setErr(''); setFieldErr({}); setTried(false); setPw(''); setPw2('');
  };
  const fail = (e: unknown) => {
    const c: AuthErr = e instanceof AuthError ? e.code : 'UNKNOWN';
    if (c === 'CONFIRM_EMAIL') { go('confirm'); return; }
    const f = view === 'login' && c === 'BAD_LOGIN' ? 'pw' : FIELD_OF[c];
    if (f && view !== 'welcome') setFieldErr({ [f]: MSG[c] }); else setErr(MSG[c] ?? MSG.UNKNOWN!);
    setShake((n) => n + 1);
  };
  async function run(f: () => Promise<void>) { setBusy(true); setErr(''); setFieldErr({}); try { await f(); } catch (e) { fail(e); } finally { setBusy(false); } }

  const personal = [username, email];
  const userOk = USERNAME_RE.test(normUser(username));
  const emailOk = EMAIL_RE.test(email.trim());
  const match = pw.length > 0 && pw === pw2;
  const showMismatch = pw2.length > 0 && !match && (tried || pw2.length >= pw.length);

  async function newPasswordOk(): Promise<boolean> {
    await loadStrength();
    const c = checkPassword(pw, personal);
    if (!c.length || !c.strong) { setFieldErr({ pw: c.length ? (c.personal ? 'Fără username sau email în parolă.' : 'Prea ușor de ghicit.') : `Minim ${PW_MIN} caractere.` }); setShake((n) => n + 1); return false; }
    if (!match) return false;
    if (await isBreached(pw)) { setFieldErr({ pw: 'Apare într-o breșă cunoscută. Alege alta.' }); setShake((n) => n + 1); return false; }
    return true;
  }

  const mood: KaiMood = err || Object.keys(fieldErr).length ? 'worried' : busy ? 'focus' : view === 'sent' || view === 'confirm' ? 'happy' : 'calm';
  const top = (title: string, to: View = 'welcome') => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <button type="button" className="icon-btn press" onClick={() => go(to)} aria-label="Înapoi" disabled={busy}><Icon d={I.back} size={22} /></button>
      <h1 className="sr-only">{title}</h1>
      <Kai mood={mood} size={56} eventKey={shake} />
    </div>
  );
  const errLine = err && <span role="alert" style={{ color: 'var(--bad)', fontSize: 14 }}>{err}</span>;
  const google = () => run(() => auth.signInWithGoogle(remember));
  const resend = () => run(async () => { await auth.sendReset(email); setCool(60); });

  return (
    <main className="page auth"><div className="auth-box">
      {view === 'welcome' && (
        <section key="w" className="in" style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, minHeight: 320 }}>
            <Kai mood="happy" size={148} interactive wave />
            <h1 className="h1" style={{ margin: 0, fontSize: 44, letterSpacing: '-.03em' }}>Kairos</h1>
          </div>
          <button type="button" className="btn press" onClick={() => go('signup')} disabled={busy}>Creează cont</button>
          {canGoogle && <GoogleBtn onClick={google} disabled={busy} />}
          <button type="button" className="btn ghost press" onClick={() => go('login')} disabled={busy}>Am deja cont</button>
          {errLine}
          {canGoogle && <p className="sub google-note" style={{ margin: '4px 0 0', fontSize: 13, textAlign: 'center' }}>Dacă nu ai cont, se creează unul. Continuând, confirmi că ai cel puțin 16 ani și accepți <a href="/termeni.html" target="_blank" rel="noopener">termenii</a>. Ce facem cu datele tale scrie în <a href="/confidentialitate.html" target="_blank" rel="noopener">Confidențialitate</a>.</p>}
          <Legal />
        </section>
      )}

      {view === 'signup' && (
        <form key="s" className="in" noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          onSubmit={(e) => { e.preventDefault(); setTried(true); if (!userOk || !emailOk || !agree) return; void run(async () => { if (await newPasswordOk()) onAuthed(await auth.signUp({ username, email, password: pw, remember })); }); }}>
          {top('Cont nou')}
          <Field label="Username" value={username} onChange={(v) => { setUsername(v); setFieldErr({}); }} auto="username" disabled={busy}
            error={fieldErr.username ?? (tried && !userOk ? '3–24 caractere: litere, cifre, _ sau .' : undefined)} />
          <Field label="Email" type="email" inputMode="email" value={email} onChange={(v) => { setEmail(v); setFieldErr({}); }} auto="email" disabled={busy}
            error={fieldErr.email ?? (tried && !emailOk ? 'Email invalid.' : undefined)} />
          <Field label="Parolă" type="password" value={pw} onChange={(v) => { setPw(v); setFieldErr({}); }} auto="new-password" describedBy={strengthId} error={fieldErr.pw} disabled={busy} />
          <Strength id={strengthId} pw={pw} personal={personal} ready={ready} />
          <Field label="Confirmă parola" type="password" value={pw2} onChange={setPw2} auto="new-password" error={showMismatch ? 'Parolele nu coincid.' : undefined} disabled={busy} />
          <div>
            <Remember value={remember} onChange={setRemember} />
            <Checkbox value={agree} onChange={setAgree}><span>Am cel puțin 16 ani și accept <a href="/termeni.html" target="_blank" rel="noopener" style={{ color: 'inherit' }}>termenii</a></span></Checkbox>
            {tried && !agree && <span role="alert" style={{ fontSize: 13, color: 'var(--bad)' }}>Fără acest acord nu putem crea contul.</span>}
          </div>
          <p className="sub" style={{ margin: 0, fontSize: 13 }}>Ce facem cu datele tale scrie în <a href="/confidentialitate.html" target="_blank" rel="noopener" style={{ color: 'inherit' }}>Confidențialitate</a>.</p>
          {errLine}
          <button type="submit" className="btn press" disabled={busy}>{busy ? <span className="spinner" aria-label="Se creează" /> : 'Creează cont'}</button>
        </form>
      )}

      {view === 'login' && (
        <form key="l" className="in" noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          onSubmit={(e) => { e.preventDefault(); setTried(true); if (!login.trim() || !pw) return; void run(async () => onAuthed(await auth.signIn({ login, password: pw, remember }))); }}>
          {top('Autentificare')}
          <Field label="Username sau email" value={login} onChange={(v) => { setLogin(v); setFieldErr({}); }} auto="username" disabled={busy}
            error={tried && !login.trim() ? 'Completează.' : undefined} />
          <Field label="Parolă" type="password" value={pw} onChange={(v) => { setPw(v); setFieldErr({}); }} auto="current-password" disabled={busy}
            error={fieldErr.pw ?? (tried && !pw ? 'Completează.' : undefined)} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Remember value={remember} onChange={setRemember} />
            <button type="button" className="press link-btn" onClick={() => go('forgot')} disabled={busy}>Am uitat parola</button>
          </div>
          {errLine}
          <button type="submit" className="btn press" disabled={busy}>{busy ? <span className="spinner" aria-label="Se deschide" /> : 'Intră'}</button>
          {canGoogle && <><div className="divider" aria-hidden="true"><span>sau</span></div>
          <GoogleBtn onClick={google} disabled={busy} />
          <p className="sub google-note" style={{ margin: '4px 0 0', fontSize: 13, textAlign: 'center' }}>Dacă nu ai cont, se creează unul. Continuând, confirmi că ai cel puțin 16 ani și accepți <a href="/termeni.html" target="_blank" rel="noopener">termenii</a>. Ce facem cu datele tale scrie în <a href="/confidentialitate.html" target="_blank" rel="noopener">Confidențialitate</a>.</p></>}
        </form>
      )}

      {view === 'forgot' && (
        <form key="f" className="in" noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          onSubmit={(e) => { e.preventDefault(); setTried(true); if (!emailOk) return; void run(async () => { await auth.sendReset(email); setCool(60); go('sent'); }); }}>
          {top('Resetare parolă', 'login')}
          <Field label="Email" type="email" inputMode="email" value={email} onChange={setEmail} auto="email" disabled={busy} error={tried && !emailOk ? 'Email invalid.' : undefined} />
          {errLine}
          <button type="submit" className="btn press" disabled={busy}>{busy ? <span className="spinner" aria-label="Se trimite" /> : 'Trimite link'}</button>
        </form>
      )}

      {(view === 'sent' || view === 'confirm') && (
        <section key="ok" className="in" style={{ display: 'flex', flexDirection: 'column', gap: 16, flex: 1, justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
          <Kai mood="happy" size={120} interactive />
          <h1 className="h1" style={{ margin: 0 }}>Verifică emailul</h1>
          <p className="sub" style={{ margin: 0, fontSize: 16, overflowWrap: 'anywhere' }}>
            {view === 'sent' ? <>Dacă <strong style={{ color: 'var(--tx)' }}>{email.trim()}</strong> are cont, îți trimitem un link.</> : <>Confirmă contul din linkul trimis la <strong style={{ color: 'var(--tx)' }}>{email.trim()}</strong>.</>}
          </p>
          {errLine}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignSelf: 'stretch' }}>
            <button type="button" className="btn press" onClick={() => go('login')}>Gata</button>
            {view === 'sent' && <button type="button" className="btn ghost press" onClick={resend} disabled={busy || cool > 0}>{cool > 0 ? `Retrimite în ${cool}s` : 'Retrimite'}</button>}
          </div>
        </section>
      )}

      {view === 'reset' && (
        <form key="r" className="in" noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          onSubmit={(e) => { e.preventDefault(); setTried(true); void run(async () => { if (await newPasswordOk()) { await auth.updatePassword(pw); onRecovered(); } }); }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}><h1 className="sr-only">Parolă nouă</h1><Kai mood={mood} size={56} eventKey={shake} /></div>
          <Field label="Parolă nouă" type="password" value={pw} onChange={(v) => { setPw(v); setFieldErr({}); }} auto="new-password" describedBy={strengthId} error={fieldErr.pw} disabled={busy} />
          <Strength id={strengthId} pw={pw} personal={[]} ready={ready} />
          <Field label="Confirmă parola" type="password" value={pw2} onChange={setPw2} auto="new-password" error={showMismatch ? 'Parolele nu coincid.' : undefined} disabled={busy} />
          {errLine}
          <button type="submit" className="btn press" disabled={busy}>{busy ? <span className="spinner" aria-label="Se salvează" /> : 'Salvează'}</button>
        </form>
      )}
    </div></main>
  );
}
