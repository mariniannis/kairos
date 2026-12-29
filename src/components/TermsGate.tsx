import { useState } from 'react';
import { auth, AuthError, TERMS_FROM, TERMS_NEW } from '../lib/auth';
import { MO } from '../domain/time';
import { Checkbox, Legal, Sheet, toastAnywhere } from './ui';

/** Apare când contul nu are termenii acceptați (cont nou cu Google) sau când s-au schimbat. Nu se închide fără un răspuns. */
export function TermsGate({ first, onDone, onLater, onOffline, onAccount, onLeave }: { onOffline: () => void; onAccount: () => void; first: boolean; onLater: () => void; onDone: () => void; onLeave: () => void }) {
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const from = new Date(`${TERMS_FROM}T00:00:00`), early = !first && Date.now() < from.getTime();
  async function go() {
    setBusy(true); setErr('');
    try {
      // Pe o conexiune blocată nu așteptăm la nesfârșit.
      const sent = auth.acceptTerms().then(onDone); // un răspuns întârziat tot contează
      await Promise.race([sent, new Promise((_, no) => setTimeout(() => no(new AuthError('NETWORK')), 10000))]);
    } catch (e) {
      // Fără net intri la datele tale de aici; întrebarea revine curând, iar până atunci nimic nu se sincronizează.
      if (e instanceof AuthError && e.code === 'NETWORK') { toastAnywhere({ text: 'Conexiunea nu merge acum. Te întrebăm din nou puțin mai târziu.', ms: 8000 }); onOffline(); return; }
      setErr('Nu am putut salva răspunsul. Ieși din cont și intră din nou.'); setBusy(false);
    }
  }
  return (
    <Sheet title={first ? 'Înainte să începi' : 'Termeni și confidențialitate noi'} labelId="tg-t" onClose={() => {}} noClose>
      {!first && <p className="sub" style={{ margin: 0, fontSize: 15 }}>Noua versiune se aplică din {from.getDate()} {MO[from.getMonth()]} {from.getFullYear()}. Pe scurt: {TERMS_NEW} Din Cont poți să-ți descarci datele sau să-ți ștergi contul.</p>}
      <Checkbox value={agree} onChange={setAgree}>Am cel puțin 16 ani și accept termenii</Checkbox>
      <Legal />
      {err && <p role="alert" style={{ margin: 0, color: 'var(--bad)' }}>{err}</p>}
      <button type="button" className="btn press" disabled={!agree || busy} onClick={() => void go()}>{busy ? 'Se salvează…' : 'Continuă'}</button>
      {/* La o schimbare poți amâna: ai timp să-ți descarci datele sau să ștergi contul. */}
      <button type="button" className="btn secondary press" disabled={busy} onClick={early ? onLater : onLeave}>{early ? 'Mai târziu' : 'Ieși din cont'}</button>
      <button type="button" className="link-btn" style={{ alignSelf: 'center' }} disabled={busy} onClick={onAccount}>Contul meu</button>
    </Sheet>
  );
}
