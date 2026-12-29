import type { Quote } from '../domain/quotes';
import { useMemo, useState } from 'react';
import { Kai } from '../components/Kai';
import { ConfirmSheet, Icon, Legal, I, Odometer, Sheet, Tick, useNow, useToast } from '../components/ui';
import type { Task, Tier } from '../lib/store';
import { cap, DAY, dayKey, dayOf, dueLabel, hm, HOUR, leftText, MIN, MO, MS, pad, WD } from '../domain/time';
import { cleanMoodleUrl, MOODLE_EXPORT } from '../domain/moodle';
import { focusBlock, moodleUrl, parseQuickAdd, pickNow, placeOnDay, TIER_NAME } from '../domain/tasks';

const TV: Record<Tier, string> = { 0: 'var(--t0)', 1: 'var(--t1)', 2: 'var(--t2)', 3: 'var(--t3)' };
const TX: Record<Tier, string> = { 0: 'var(--t0x)', 1: 'var(--t1x)', 2: 'var(--t2x)', 3: 'var(--t3x)' };
const chipStyle = (t: Tier): React.CSSProperties => ({ flex: 'none', display: 'inline-flex', alignItems: 'center', height: 26, padding: '0 10px', borderRadius: 999, fontSize: 12, fontWeight: 700, background: `color-mix(in srgb, ${TV[t]} 16%, transparent)`, color: TX[t] });

interface Props {
  tasks: Task[]; name: string; quote: Quote; /** Poți lega temele de la ASE, dar nu ai făcut-o încă. */ canLink: boolean;
  setTasks: (f: (t: Task[]) => Task[]) => void; startFocus: (t: Task) => void; onAdd: () => void; onAccount: () => void; onAse: () => void;
}
interface Moodle { url: string; state: '' | 'busy' | 'ok' | 'link' | 'down'; save: (url: string) => Promise<'' | 'ok' | 'link' | 'down'> }

function Countdown({ due }: { due: number }) {
  const now = useNow(1000);
  const ms = Math.max(0, due - now);
  const dd = Math.floor(ms / DAY), hh = Math.floor((ms % DAY) / HOUR), mm = Math.floor((ms % HOUR) / MIN), ss = Math.floor((ms % MIN) / 1000);
  // Secundele apar doar în ultima oră: altfel contorul ar sări continuu, fără rost.
  // De la două zile în sus contează ziua, nu minutul; numărăm zile de calendar, ca în lista de mai jos.
  const days = Math.round((dayOf(due).setHours(12, 0, 0, 0) - dayOf(now).setHours(12, 0, 0, 0)) / DAY);
  const units = dd >= 2 ? [{ v: days, l: days % 100 >= 20 || days % 100 === 0 ? 'de zile' : 'zile' }] : dd >= 1 ? [{ v: dd, l: 'z' }, { v: hh, l: 'h' }, { v: mm, l: 'm' }] : hh >= 1 ? [{ v: hh, l: 'h' }, { v: mm, l: 'm' }] : [{ v: mm, l: 'm' }, { v: ss, l: 's' }];
  return (
    <span role="timer" aria-label={`Termen ${leftText(due, now)}`} className={dd >= 2 ? 'num' : 'mono'} style={{ display: 'flex', alignItems: 'baseline', gap: 6, fontWeight: 600, fontSize: 24 }}>
      {units.map((u, i) => <span key={u.l} style={{ display: 'inline-flex', alignItems: 'baseline' }}><Odometer text={i === 0 && ms >= HOUR ? String(u.v) : pad(u.v)} /><span aria-hidden="true" className="sub" style={{ marginLeft: dd >= 2 ? 8 : 2, fontSize: 15 }}>{u.l}</span></span>)}
    </span>
  );
}

export function Azi({ tasks, name: user, setTasks, startFocus, quote, onAdd, onAccount, onAse, canLink }: Props) {
  const name = cap(user);
  const toast = useToast();
  const now = useNow(30000);
  const [opts, setOpts] = useState<string | null>(null);
  const [src, setSrc] = useState(false);
  const minute = Math.floor(now / 60000);
  const pick = useMemo(() => pickNow(tasks, minute * 60000), [tasks, minute]);
  const d = new Date(now), hr = d.getHours();
  const night = hr >= 23 || hr < 5;

  const toggle = (id: string) => {
    const was = tasks.find((t) => t.id === id)?.done;
    const at = Date.now();
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: was ? undefined : at } : t)));
    if (!was) toast({ text: 'Bifat', actLabel: 'Anulează', act: () => setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: undefined } : t))) });
  };

  const overdue = tasks.filter((t) => !t.done && t.due <= now).sort((a, b) => a.due - b.due);
  const upcoming = tasks.filter((t) => t.due > now && (!pick || t.id !== pick.task.id)).sort((a, b) => a.due - b.due);
  const groups = new Map<string, Task[]>();
  if (overdue.length) groups.set('overdue', overdue);
  upcoming.forEach((t) => { const k = dayKey(dayOf(t.due)); groups.set(k, [...(groups.get(k) ?? []), t]); });

  // Noaptea, dacă termenul nu arde (peste 12 ore), cardul nu mai îndeamnă la lucru.
  const rest = night && !!pick && pick.task.due - now > 12 * HOUR;
  const mood = rest || (night && !pick) ? 'sleepy' : night ? 'focus' : !pick ? 'happy' : 'calm';
  const msg = !pick ? (canLink ? 'Îmi arăți temele?' : 'Ești la zi.') : rest ? 'Continuăm mâine.' : night ? 'Încă puțin și gata.' : pick.quickWin ? 'Începem cu ceva mic.' : upcoming.some((t) => !t.done && t.due < pick.task.due) ? 'Azi avansăm la asta.' : 'Asta e cea mai strânsă la timp.';
  const big = pick ? pick.task.est > 120 : false;
  const url = pick ? moodleUrl(pick.task) : null;
  const optTask = tasks.find((t) => t.id === opts) ?? null;

  const row = (t: Task, late: boolean) => (
    <li key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      <button type="button" className="press" aria-pressed={!!t.done} aria-label={`${t.done ? 'Debifează' : 'Bifează'}: ${t.title}`} onClick={() => toggle(t.id)}
        style={{ flex: 'none', width: 48, height: 52, border: 0, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Tick on={!!t.done} size={26} color={late ? 'var(--bad)' : undefined} />
      </button>
      <button type="button" className="press" onClick={() => setOpts(t.id)} aria-label={`Opțiuni: ${t.title}`}
        style={{ flex: 1, minWidth: 0, minHeight: 52, border: 0, background: 'transparent', color: 'var(--tx)', display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', padding: '6px 8px 6px 0' }}>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3, overflowWrap: 'anywhere', textDecoration: t.done ? 'line-through' : 'none', color: t.done ? 'var(--mu)' : 'var(--tx)' }}>{t.title}</span>
          <span className="sub" style={{ color: late ? 'var(--bad)' : undefined }}>{late ? `${dayOf(t.due).getDate()} ${MS[dayOf(t.due).getMonth()]}, ` : ''}{hm(t.due)}{t.course ? ` · ${t.course}` : ''}</span>
        </span>
        {t.tier !== 0 && <span style={chipStyle(t.tier)}>{TIER_NAME[t.tier]}</span>}
      </button>
    </li>
  );

  return (
    <main className={`page azi${groups.size ? '' : ' solo'}`}>
      <header className="in" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <span className="sub">{cap(WD[d.getDay()])}, {d.getDate()} {MO[d.getMonth()]}</span>
          <h1 className="h2" style={{ margin: '2px 0 0', overflowWrap: 'anywhere' }}>{night && pick && !rest ? `Hai${name ? `, ${name}` : ''}` : night ? `Noapte bună${name ? `, ${name}` : ''}` : `${hr < 12 ? 'Bună dimineața' : hr < 18 ? 'Salut' : 'Bună seara'}${name ? `, ${name}` : ''}`}</h1>
        </div>
        <div className="only-m" style={{ gap: 6, flex: 'none' }}>
          <button type="button" className="icon-btn press" style={{ background: 'var(--kaiBody)', borderColor: 'transparent', color: '#1B1405' }} aria-label="Adaugă" onClick={onAdd}><Icon d={I.plus} sw={2.8} /></button>
          <button type="button" className="icon-btn press" onClick={onAccount} aria-label="Cont"><Icon d={I.user} /></button>
        </div>
      </header>

      <div className="split"><div>
      <div className="in" style={{ ['--i' as string]: 1, display: 'flex', alignItems: 'center', gap: 12 }}>
        <Kai mood={mood} size={64} interactive />
        <p key={msg} className="pop" style={{ margin: 0, padding: '10px 14px', borderRadius: '16px 16px 16px 4px', background: 'var(--s1)', border: '1px solid var(--line)', fontSize: 15, fontWeight: 600, transformOrigin: '0 100%' }}>{msg}</p>
      </div>

      {pick && (
        <article className="card in" aria-label={rest ? 'Urmează' : 'Acum'} style={{ ['--i' as string]: 2, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
            <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: '50%', background: rest ? 'var(--mu)' : 'var(--t0)', boxShadow: `0 0 0 4px color-mix(in srgb, ${rest ? 'var(--mu)' : 'var(--t0)'} 22%, transparent)` }} />
            <span className="mono" style={{ letterSpacing: '.08em' }}>{rest ? 'URMEAZĂ' : 'ACUM'}</span>
          </span>
          <div key={pick.task.id} className="pop" style={{ display: 'flex', flexDirection: 'column', gap: 4, transformOrigin: '0 50%' }}>
            <h2 className="hero" style={{ overflowWrap: 'anywhere' }}>{pick.task.title}</h2>
            {(pick.task.course || big) && <span className="sub" style={{ fontSize: 15 }}>{[pick.task.course, big ? 'pas\u00a0de\u00a045\u00a0min' : ''].filter(Boolean).join(' · ')}</span>}
          </div>
          <div className="inset" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <span className="sub" style={{ fontSize: 12 }}>{dueLabel(pick.task.due)}</span>
              <Countdown due={pick.task.due} />
            </span>
            {url && <a href={url} target="_blank" rel="noopener noreferrer" className="chip press" style={{ textDecoration: 'none', flex: 'none' }}>Moodle <Icon d={I.ext} size={13} sw={2.4} /></a>}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={`btn press${rest ? ' secondary' : ''}`} style={{ flex: 1, minHeight: 56, minWidth: 0, whiteSpace: 'nowrap', padding: '0 12px' }} onClick={() => startFocus(pick.task)}><Icon d={I.play} size={15} fill /> {big ? 45 : focusBlock(pick.task)} min</button>
            <button type="button" className="icon-btn press" style={{ width: 56, height: 56, borderRadius: 16, flex: 'none' }} aria-label={`Bifează: ${pick.task.title}`} onClick={() => toggle(pick.task.id)}><Icon d={I.check} size={22} sw={2.6} /></button>
            <button type="button" className="icon-btn press" style={{ width: 56, height: 56, borderRadius: 16, flex: 'none' }} aria-label={`Opțiuni: ${pick.task.title}`} onClick={() => setOpts(pick.task.id)}><Icon d={I.dots} size={22} sw={3.4} /></button>
          </div>
        </article>
      )}

      {canLink && !tasks.some((t) => t.tier === 0 && !t.done) && (
        <button type="button" className="card press in" style={{ ['--i' as string]: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, textAlign: 'left', color: 'var(--tx)', font: 'inherit', fontWeight: 600 }} onClick={onAse}>
          Adu temele de la ASE <Icon d="m9 6 6 6-6 6" size={20} sw={2.6} />
        </button>
      )}

      {/* Citatul zilei: mereu jos, altul în fiecare zi */}
      <figure className="quote in" style={{ ['--i' as string]: 6 }}>
        <blockquote>{quote.text}</blockquote>
        <figcaption>{quote.source ? <button type="button" className="plain-btn" aria-expanded={src} aria-label={`${quote.author}, arată sursa`} onClick={() => setSrc(!src)}>{quote.author}{src && <span className="pop"> · {quote.source}</span>}</button> : quote.author}</figcaption>
      </figure>
      </div>
      {groups.size > 0 && (
        <div><section aria-label="Termene" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[...groups.entries()].map(([k, list], gi) => {
            const late = k === 'overdue';
            const x = dayOf(list[0].due);
            return (
              <div key={k} className="card flush in" style={{ ['--i' as string]: 3 + gi, borderColor: late ? 'color-mix(in srgb, var(--bad) 45%, var(--line))' : undefined }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '12px 16px 4px', fontSize: 13 }}>
                  <span style={{ fontWeight: 700, color: late ? 'var(--bad)' : undefined }}>{late ? 'Termen depășit' : `${cap(WD[x.getDay()])}, ${x.getDate()} ${MS[x.getMonth()]}`}</span>
                  {!late && <span className="num sub">{leftText(list[0].due, now)}</span>}
                </div>
                <ul style={{ listStyle: 'none', margin: 0, padding: '0 8px 8px' }}>{list.map((t) => row(t, late))}</ul>
              </div>
            );
          })}
        </section></div>
      )}
      </div>


      {optTask && <TaskSheet task={optTask} now={now} onClose={() => setOpts(null)} setTasks={setTasks} />}
    </main>
  );
}

interface AccountProps { name: string; theme: 'dark' | 'light'; toggleTheme: () => void; moodle?: Moodle; syncState: '' | 'busy' | 'ok' | 'err'; onSync: () => void; keysOn: boolean; toggleKeys: () => void; onExport: () => void; onSignOut: () => void; onWipe: () => void; askPassword: boolean; onDelete?: (password: string) => Promise<string>; onClose: () => void }
export function AccountSheet({ name, theme, toggleTheme, moodle, syncState, onSync, keysOn, toggleKeys, onExport, onSignOut, onWipe, askPassword, onDelete, onClose }: AccountProps) {
  const [ase, setAse] = useState(false);
  const [sure, setSure] = useState<'' | 'wipe' | 'account'>('');
  return (
        <Sheet title={cap(name) || 'Cont'} onClose={onClose} labelId="k-acc">
          <div className="rows">
            <button type="button" onClick={toggleTheme}><span>Temă</span><span className="sub">{theme === 'light' ? 'Luminoasă' : 'Întunecată'}</span></button>
            {moodle && <button type="button" onClick={() => setAse(true)}><span>Teme de la ASE</span><span className={moodle.state === 'link' || moodle.state === 'down' ? 'sub bad' : 'sub'}>{moodle.url ? MOODLE_TXT[moodle.state] : 'Leagă'}</span></button>}
            {syncState && <button type="button" aria-disabled={syncState === 'busy'} onClick={() => { if (syncState !== 'busy') onSync(); }}><span>Sincronizare</span><span role="status" className={syncState === 'err' ? 'sub bad' : 'sub'}>{syncState === 'busy' ? 'Se trimite…' : syncState === 'ok' ? 'La zi' : 'Reîncearcă'}</span></button>}
            <button type="button" className="only-d" aria-pressed={keysOn} onClick={toggleKeys}><span>Scurtături de tastatură</span><span className="sub">{keysOn ? 'Pornite' : 'Oprite'}</span></button>
            <button type="button" onClick={onExport}><span>Descarcă datele mele</span></button>
          </div>
          <button type="button" className="btn secondary press" onClick={onSignOut}>Ieși din cont</button>
          <button type="button" className="link-btn" style={{ color: 'var(--bad)', alignSelf: 'center' }} onClick={() => setSure('wipe')}>Șterge datele de aici</button>
          {onDelete && <button type="button" className="link-btn" style={{ color: 'var(--bad)', alignSelf: 'center' }} onClick={() => setSure('account')}>Șterge contul definitiv</button>}
          <Legal />
          {sure === 'account' && onDelete && <DeleteSheet ask={askPassword} onDelete={onDelete} onClose={() => setSure('')} />}
          {sure === 'wipe' && <ConfirmSheet title="Ștergi datele de aici?" text={onDelete ? 'Datele rămân în cont și revin când te conectezi din nou.' : 'Dispare tot ce e salvat pe acest dispozitiv. Nu se poate anula.'} yes="Șterge și ieși" onYes={onWipe} onClose={() => setSure('')} />}
          {ase && moodle && <MoodleSheet m={moodle} onClose={() => setAse(false)} />}
        </Sheet>
  );
}

const MOODLE_TXT = { '': '', busy: 'Se aduc…', ok: 'La zi', link: 'Link expirat', down: 'Nu răspunde' };

/** Leagă calendarul Moodle: linkul de export se citește fără parolă și fără acces la cont. */
export function MoodleSheet({ m, onClose }: { m: Moodle; onClose: () => void }) {
  const [link, setLink] = useState('');
  const [edit, setEdit] = useState(!m.url || m.state === 'link');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const url = cleanMoodleUrl(link);
    if (!url) { setErr('Nu e linkul de calendar de la ASE.'); return; }
    setBusy(true); setErr('');
    const old = m.url, st = await m.save(url);
    setBusy(false);
    if (st === 'ok') { toast({ text: 'Temele sunt aici' }); onClose(); return; }
    if (st === 'link') { await m.save(old); setErr('ASE nu recunoaște linkul. Generează altul și copiază-l întreg.'); return; }
    setErr('ASE nu răspunde acum. Am păstrat linkul și reîncerc singur.');
  }
  return (
    <Sheet title="Teme de la ASE" labelId="ase-t" onClose={onClose}>
      {edit ? <>
      <a className={`btn press${link.trim() ? ' secondary' : ''}`} style={{ minHeight: 56 }} href={MOODLE_EXPORT} target="_blank" rel="noopener noreferrer">Deschide online.ase.ro <Icon d={I.ext} size={18} sw={2.6} /></a>
      <p className="sub" style={{ margin: 0, fontSize: 15 }}>Alege toate evenimentele și următoarele 60 de zile, apoi copiază adresa URL.</p>
      <form onSubmit={(e) => void go(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <input className="field" type="url" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label="Linkul calendarului" placeholder={m.url ? 'Alt link' : 'Linkul calendarului'} value={link} aria-invalid={!!err} onChange={(e) => { setLink(e.target.value); setErr(''); }} />
        {err && <p role="alert" style={{ margin: 0, color: 'var(--bad)' }}>{err}</p>}
        <button type="submit" className={`btn press${link.trim() ? '' : ' secondary'}`} style={{ minHeight: 56 }} disabled={busy || !link.trim()}>{busy ? 'Se aduc temele…' : 'Leagă'}</button>
      </form>
      </> : <>
        <p role="status" className={m.state === 'down' ? 'sub bad' : 'sub'} style={{ margin: 0, fontSize: 15 }}>{MOODLE_TXT[m.state] || 'La zi'}</p>
        <button type="button" className="btn secondary press" style={{ minHeight: 56 }} onClick={() => setEdit(true)}>Schimbă linkul</button>
      </>}
      {m.url && <button type="button" className="link-btn" style={{ color: 'var(--bad)', alignSelf: 'center' }} disabled={busy} onClick={() => { void m.save(''); toast({ text: 'Legătura cu ASE e oprită' }); onClose(); }}>Oprește legătura</button>}
    </Sheet>
  );
}

function DeleteSheet({ ask, onDelete, onClose }: { ask: boolean; onDelete: (password: string) => Promise<string>; onClose: () => void }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (busy || (ask && !pw)) return;
    setBusy(true); setErr('');
    const m = await onDelete(pw);
    if (m) { setErr(m); setBusy(false); } // la reușită ecranul acesta dispare cu tot cu cont
  }
  return (
    <Sheet title="Ștergi contul?" labelId="del-t" onClose={onClose} guard={() => !busy}>
      <form onSubmit={(e) => void go(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className="sub" style={{ margin: 0, fontSize: 15 }}>Dispar contul online și datele de pe acest dispozitiv. Nu se poate anula.</p>
        {ask && <input className="field" type="password" autoComplete="current-password" aria-label="Parola ta" placeholder="Parola ta" value={pw} aria-invalid={!!err} onChange={(e) => { setPw(e.target.value); setErr(''); }} />}
        {err && <p role="alert" style={{ margin: 0, color: 'var(--bad)' }}>{err}</p>}
        <button type="button" className="btn press" disabled={busy} onClick={onClose}>Renunță</button>
        <button type="submit" className="btn danger press" disabled={busy || (ask && !pw)}>{busy ? 'Se șterge…' : 'Șterge contul'}</button>
      </form>
    </Sheet>
  );
}

export function TaskSheet({ task, now, onClose, setTasks }: { task: Task; now: number; onClose: () => void; setTasks: Props['setTasks'] }) {
  const toast = useToast();
  const url = moodleUrl(task);
  const upd = (o: Partial<Task>) => setTasks((ts) => ts.map((t) => (t.id === task.id ? { ...t, ...o } : t)));
  const snoozed = !!(task.snoozedUntil && task.snoozedUntil > now);
  return (
    <Sheet title={task.title} onClose={onClose} labelId="k-task">
      <span className="sub">{dueLabel(task.due)}{task.course ? ` · ${task.course}` : ''}</span>
      <div role="group" aria-label="Durată estimată" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
        {[30, 45, 60, 90].map((m) => <button key={m} type="button" className="chip press" aria-pressed={task.est === m} onClick={() => upd({ est: m })}>{m} min</button>)}
      </div>
      {url && <a className="btn secondary press" href={url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>Deschide în Moodle</a>}
      <button type="button" className="btn secondary press" onClick={() => { const s = new Date(now); s.setHours(24, 0, 0, 0); upd({ snoozedUntil: snoozed ? undefined : s.getTime() }); toast({ text: snoozed ? 'Readusă pe azi' : 'Amânată pe mâine' }); onClose(); }}>
        {snoozed ? 'Readu pe azi' : 'Amână pe mâine'}
      </button>
      {(task.source === 'manual' || task.ev) && (
        <button type="button" className="btn danger press" onClick={() => { const keep = task; setTasks((ts) => ts.filter((t) => t.id !== task.id)); toast({ text: 'Ștearsă', actLabel: 'Anulează', act: () => setTasks((ts) => (ts.some((t) => t.id === keep.id) ? ts : [...ts, keep])) }); onClose(); }}>Șterge</button>
      )}
    </Sheet>
  );
}

export function QuickAdd({ onClose, onAdd, day = null }: { day?: Date | null; onClose: () => void; onAdd: (t: Task) => void }) {
  const now = useNow(60000);
  const [text, setText] = useState('');
  const [tier, setTier] = useState<Tier | null>(null);
  const parsed = parseQuickAdd(text, now, tier);
  const p = placeOnDay(parsed, day, now);
  const pd = new Date(p.due);
  const tok = (t: string, extra?: React.CSSProperties) => <span className="pop" style={{ display: 'inline-flex', alignItems: 'center', height: 32, padding: '0 12px', borderRadius: 999, fontSize: 13, fontWeight: 600, background: 'var(--s2)', border: '1px solid var(--line)', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', ...extra }}>{t}</span>;
  return (
    <Sheet title="Adaugă" onClose={onClose} labelId="k-add">
      <form onSubmit={(e) => { e.preventDefault(); if (!p.title) return; onAdd({ id: crypto.randomUUID(), title: p.title, tier: p.tier, due: p.due, est: 30, source: 'manual' }); }}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label htmlFor="k-add-in" className="sr-only">Ce ai de făcut și când</label>
        <input id="k-add-in" className="field" style={{ background: 'var(--bg)' }} autoComplete="off" value={text} maxLength={80} placeholder="ședință SiSC joi la 19" onChange={(e) => setText(e.target.value)} />
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', minHeight: 32 }} aria-live="polite">
          {p.title && <>{tok(p.title)}{tok(`${cap(WD[pd.getDay()])} ${pd.getDate()} ${MS[pd.getMonth()]}${p.hasTime ? `, ${hm(p.due)}` : ''}`)}</>}
        </div>
        <div role="group" aria-label="Prioritate" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
          {([0, 1, 2, 3] as Tier[]).map((t) => (
            <button key={t} type="button" className="press" aria-pressed={p.tier === t} onClick={() => setTier(t)}
              style={{ minHeight: 46, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--tx)', border: `1.5px solid ${p.tier === t ? TV[t] : 'var(--line)'}`, background: p.tier === t ? `color-mix(in srgb, ${TV[t]} 14%, transparent)` : 'transparent' }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: TV[t], flex: 'none' }} />{TIER_NAME[t]}
            </button>
          ))}
        </div>
        <button type="submit" className="btn press" disabled={!p.title}>Adaugă</button>
      </form>
    </Sheet>
  );
}
