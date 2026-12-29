import { useEffect } from 'react';
import { Kai } from '../components/Kai';
import { Icon, Odometer, useNow } from '../components/ui';
import { pad } from '../domain/time';

export interface FocusState { len: number; acc: number; startAt: number; running: boolean; ended: boolean; mode: 'work' | 'break'; prevLen: number; taskId: string | null; taskTitle: string }
export const FOCUS0: FocusState = { len: 30, acc: 0, startAt: 0, running: false, ended: false, mode: 'work', prevLen: 30, taskId: null, taskTitle: '' };

/** Cronometrul folosește marcaje de timp, nu bătăi: rămâne corect și când iOS pune aplicația în fundal. */
export function elapsed(f: FocusState, now: number) { return Math.min(f.len * 60000, f.acc + (f.running ? now - f.startAt : 0)); }

/** Momentul în care se termină runda pornită (0 dacă nu merge niciuna). Rămâne în trecut după ce s-a terminat. */
export const focusEnd = (f: FocusState) => (f.running ? f.startAt + f.len * 60000 - f.acc : 0);

export function Focus({ f, setF, onFinish }: { f: FocusState; setF: (u: (f: FocusState) => FocusState) => void; onFinish: (taskId: string | null) => void }) {
  const now = useNow(500);
  useEffect(() => {
    if (f.running && elapsed(f, now) >= f.len * 60000) {
      setF((x) => (x.mode === 'break' ? { ...x, running: false, mode: 'work', len: x.prevLen, acc: 0 } : { ...x, running: false, acc: x.len * 60000, ended: true }));
    }
  }, [now, f, setF]);

  const lenMs = f.len * 60000, el = elapsed(f, now), rem = Math.ceil((lenMs - el) / 1000);
  const C = 2 * Math.PI * 118, isBreak = f.mode === 'break';
  const sel = isBreak ? f.prevLen : f.len;
  const toggle = () => setF((x) => x.running ? { ...x, running: false, acc: x.acc + (Date.now() - x.startAt) } : x.ended ? { ...x, ended: false, acc: 0, running: true, startAt: Date.now() } : { ...x, running: true, startAt: Date.now() });

  return (
    <main className="page focus">
      <header className="in f-head" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Kai mood={f.ended ? 'happy' : f.running && !isBreak ? 'focus' : 'calm'} size={56} interactive />
        <div style={{ minWidth: 0 }}>
          <span className="sub">{isBreak ? 'Pauză' : 'Focus'}</span>
          <h1 className="h2" style={{ margin: '2px 0 0', overflowWrap: 'anywhere' }}>{isBreak ? 'Ridică-te, bea apă' : f.taskTitle || 'Sesiune liberă'}</h1>
        </div>
      </header>
      <div className="in f-ring" style={{ ['--i' as string]: 1 }}>
        <svg viewBox="0 0 270 270" style={{ display: 'block', width: '100%', transform: 'rotate(-90deg)' }} aria-hidden="true">
          <circle cx="135" cy="135" r="118" style={{ fill: 'none', stroke: 'var(--trk)', strokeWidth: 18 }} />
          <circle className="ring-v" cx="135" cy="135" r="118" style={{ fill: 'none', strokeWidth: 18, strokeLinecap: 'round', stroke: isBreak ? 'var(--mint)' : 'var(--kaiBody)', strokeDasharray: C.toFixed(1), strokeDashoffset: (C * (el / lenMs)).toFixed(1) }} />
        </svg>
        {/* în interiorul inelului stă doar timpul, cu loc liber de jur împrejur */}
        <div style={{ position: 'absolute', inset: '15%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span role="timer" aria-label={`Timp rămas ${Math.floor(rem / 60)} minute`} className="mono f-time" style={{ fontWeight: 600, letterSpacing: '-.03em' }}><Odometer text={`${pad(Math.floor(rem / 60))}:${pad(rem % 60)}`} /></span>
        </div>
      </div>
      <div className="f-ctl">
      {f.ended && (
        <div className="card pop" role="status" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span className="h2">Rundă încheiată</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            <button type="button" className="btn press" style={{ fontSize: 15, padding: 0 }} onClick={() => { onFinish(f.taskId); setF(() => ({ ...FOCUS0 })); }}>Am terminat</button>
            <button type="button" className="btn secondary press" style={{ padding: 0 }} onClick={() => setF((x) => ({ ...x, ended: false, acc: 0, running: true, startAt: Date.now() }))}>Încă o rundă</button>
            <button type="button" className="btn secondary press" style={{ padding: 0 }} onClick={() => setF((x) => ({ ...x, mode: 'break', prevLen: x.len, len: 5, acc: 0, ended: false, running: true, startAt: Date.now() }))}>Pauză 5 min</button>
          </div>
        </div>
      )}
      <div role="group" aria-label="Durata sesiunii" style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', padding: 4, borderRadius: 16, background: 'var(--s1)', border: '1px solid var(--line)' }}>
        <span aria-hidden="true" style={{ position: 'absolute', top: 4, bottom: 4, left: 4, width: 'calc((100% - 8px) / 3)', borderRadius: 12, background: 'var(--btn)', transition: 'transform .4s var(--ease)', transform: `translateX(${Math.max(0, [30, 45, 60].indexOf(sel)) * 100}%)` }} />
        {[30, 45, 60].map((m) => (
          <button key={m} type="button" className="press" aria-pressed={sel === m} disabled={f.running || isBreak} onClick={() => setF((x) => ({ ...x, len: m, acc: 0, ended: false }))}
            style={{ position: 'relative', zIndex: 1, minHeight: 46, border: 0, borderRadius: 12, background: 'transparent', fontSize: 15, fontWeight: 700, color: sel === m ? 'var(--btnTx)' : 'var(--mu)', opacity: 1 }}>{m} min</button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" className="btn press" style={{ flex: 1 }} onClick={toggle}>{f.running ? 'Pauză' : f.ended ? 'Pornește din nou' : el > 0 ? 'Continuă' : 'Pornește'}</button>
        <button type="button" className="icon-btn press" style={{ width: 56, height: 56, borderRadius: 16 }} aria-label="Resetează cronometrul" onClick={() => setF((x) => ({ ...x, running: false, acc: 0, ended: false, mode: 'work', len: x.mode === 'break' ? x.prevLen : x.len }))}>
          <Icon d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" />
        </button>
      </div>
      </div>
    </main>
  );
}
