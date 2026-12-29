import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Icon, I, Tick, useNow, useToast } from '../components/ui';
import type { Task, Tier } from '../lib/store';
import { auth, hadGoogle, rememberGoogle } from '../lib/auth';
import { TaskSheet } from './Azi';
import { cap, dayOf, hm, leftText, MO, WD } from '../domain/time';
import { TIER_NAME } from '../domain/tasks';
import { eventsOn, eventTime, type GEvent } from '../domain/events';

const TV: Record<Tier, string> = { 0: 'var(--t0)', 1: 'var(--t1)', 2: 'var(--t2)', 3: 'var(--t3)' };
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
type When = { dateTime?: string; date?: string };
const at = (w: When | undefined) => new Date(w?.dateTime ?? `${w?.date}T00:00:00`).getTime();

/** Evenimentele din Google Calendar (doar citire). Stau doar în memorie, nu se salvează pe dispozitiv. */
function useGoogleEvents(from: number, to: number) {
  const token = useSyncExternalStore(auth.onGoogleToken, auth.googleToken);
  const [got, setGot] = useState<{ token: string; events: GEvent[]; state: 'on' | 'expired' | 'error' } | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!token) return;
    const ctl = new AbortController();
    const fail = (state: 'expired' | 'error') => setGot((g) => ({ token, state, events: g?.token === token ? g.events : [] })); // ce aveam deja rămâne pe ecran
    const q = new URLSearchParams({ timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
    fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`, { headers: { Authorization: `Bearer ${token}` }, signal: ctl.signal })
      .then(async (r) => {
        if (r.status === 401 || r.status === 403) { fail('expired'); return; } // accesul Google ține o oră
        if (!r.ok) { fail('error'); return; }
        const j = await r.json() as { summary?: string; items?: { id: string; summary?: string; start?: When; end?: When }[] };
        if (!ctl.signal.aborted) rememberGoogle(j.summary ?? ''); // numele calendarului principal e adresa contului
        setGot({ token, state: 'on', events: (j.items ?? []).map((e) => ({ id: e.id, title: e.summary ?? '(fără titlu)', allDay: !e.start?.dateTime, start: at(e.start), end: at(e.end ?? e.start) })) });
      })
      .catch(() => { if (!ctl.signal.aborted) fail('error'); });
    return () => ctl.abort();
  }, [from, to, token, n]);
  const mine = got && got.token === token ? got : null;
  const state = !auth.remote ? 'off' as const : !token ? (hadGoogle() ? 'expired' as const : 'none' as const) : mine?.state ?? 'on';
  return { events: mine?.events ?? [], state, retry: () => setN((x) => x + 1) };
}

const TALL = '(min-height: 840px)';
const isTall = () => matchMedia(TALL).matches;
const onTall = (f: () => void) => { const m = matchMedia(TALL); m.addEventListener('change', f); return () => m.removeEventListener('change', f); };

export function Calendar({ tasks, setTasks, onDay }: { tasks: Task[]; setTasks: (f: (t: Task[]) => Task[]) => void; onDay: (d: Date | null) => void }) {
  const now = useNow(60000);
  const toast = useToast();
  const link = (choose: boolean) => void auth.connectGoogle(choose).catch(() => toast({ text: 'Nu am putut deschide Google' }));
  const lines = useSyncExternalStore(onTall, isTall) ? 3 : 2; // câte titluri încap într-o zi, pe PC
  const today = new Date(now);
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [sel, setSel] = useState(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()));

  const [seen, setSeen] = useState(() => today.toDateString());
  const [optId, setOptId] = useState<string | null>(null);
  // La miezul nopții, „azi” se mută; dacă aveai ales ziua curentă, alegerea merge cu ea.
  if (seen !== today.toDateString()) {
    setSeen(today.toDateString());
    if (sel.toDateString() === seen) setSel(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  }

  useEffect(() => { onDay(sel); }, [sel, onDay]); // butonul + adaugă în ziua aleasă
  useEffect(() => () => onDay(null), [onDay]);

  const cells = useMemo(() => {
    const first = (month.getDay() + 6) % 7; // luni = 0
    return Array.from({ length: 42 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i - first + 1));
  }, [month]);
  const { events, state: google, retry } = useGoogleEvents(cells[0].getTime(), new Date(cells[41].getFullYear(), cells[41].getMonth(), cells[41].getDate() + 1).getTime());

  const byDay = useMemo(() => {
    const m = new Map<string, Task[]>();
    tasks.forEach((t) => { const d = dayOf(t.due); const k = d.toDateString(); m.set(k, [...(m.get(k) ?? []), t]); });
    return m;
  }, [tasks]);

  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const pickDay = (d: Date) => { setSel(d); if (d.getMonth() !== month.getMonth() || d.getFullYear() !== month.getFullYear()) setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); };
  // Săgețile mută ziua aleasă, ca în orice calendar de pe PC.
  const grid = useRef<HTMLDivElement>(null), byKey = useRef(false);
  const arrows = (e: React.KeyboardEvent) => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!n || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); byKey.current = true;
    const from = cells[[...grid.current!.children].indexOf((e.target as Element).closest('.day')!)] ?? sel; // ziua pe care e focusul, nu cea aleasă
    pickDay(new Date(from.getFullYear(), from.getMonth(), from.getDate() + n));
  };
  useEffect(() => { if (byKey.current) { byKey.current = false; grid.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(); } }, [sel]);
  const goToday = () => { setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setSel(new Date(today.getFullYear(), today.getMonth(), today.getDate())); };
  const dayTasks = [...(byDay.get(sel.toDateString()) ?? [])].sort((a, b) => a.due - b.due);
  const dayEvents = eventsOn(events, sel);
  const optTask = tasks.find((t) => t.id === optId) ?? null;
  const toggle = (id: string) => {
    const was = tasks.find((t) => t.id === id)?.done, stamp = Date.now();
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: was ? undefined : stamp } : t)));
    if (!was) toast({ text: 'Bifat', actLabel: 'Anulează', act: () => setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: undefined } : t))) });
  };

  return (
    <main className="page cal">
      <header className="in" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h1 className="h2" style={{ margin: 0 }}>{cap(MO[month.getMonth()])} <span className="sub" style={{ fontSize: 'inherit', fontWeight: 500 }}>{month.getFullYear()}</span></h1>
        <div style={{ display: 'flex', gap: 6 }}>
          {!(month.getMonth() === today.getMonth() && month.getFullYear() === today.getFullYear() && sameDay(sel, today)) && <button type="button" className="chip press" onClick={goToday}>Azi</button>}
          <button type="button" className="icon-btn press" aria-label="Luna anterioară" onClick={() => shift(-1)}><Icon d={I.back} /></button>
          <button type="button" className="icon-btn press" aria-label="Luna următoare" onClick={() => shift(1)}><span style={{ display: 'inline-flex', transform: 'scaleX(-1)' }}><Icon d={I.back} /></span></button>
        </div>
      </header>

      <div className="split"><div>
      <div className="card in" style={{ ['--i' as string]: 1, padding: 10 }}>
        <div aria-hidden="true" className="wk" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', fontSize: 12, fontWeight: 600, color: 'var(--mu)', padding: '2px 0 6px' }}>
          {['Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ', 'Du'].map((d) => <span key={d}>{d}</span>)}
        </div>
        <div ref={grid} onKeyDown={arrows} role="group" className={`cells${cells[35].getMonth() === month.getMonth() ? ' six' : ''}`} aria-label={`${cap(MO[month.getMonth()])} ${month.getFullYear()}`}>
          {cells.map((d) => {
            const inMonth = d.getMonth() === month.getMonth();
            const ts = byDay.get(d.toDateString()) ?? [];
            const open = ts.filter((t) => !t.done);
            const evs = eventsOn(events, d), ev = evs.length > 0;
            const names = [...evs.map((e) => ({ id: e.id, t: e.title, h: '', c: 'var(--mu)' })), ...open.sort((a, b) => a.due - b.due).map((t) => ({ id: t.id, t: t.title, h: hm(t.due), c: TV[t.tier] }))];
            const isSel = sameDay(d, sel), isToday = sameDay(d, today);
            const tiers = [...new Set(open.map((t) => t.tier))].sort().slice(0, 3);
            return (
              <button key={d.toISOString()} type="button" aria-pressed={isSel} aria-current={isToday ? 'date' : undefined} className={`day press${inMonth ? '' : ' out'}`}
                aria-label={`${d.getDate()} ${MO[d.getMonth()]}${open.length ? `, ${open.length} ${open.length === 1 ? 'termen' : 'termene'}` : ''}`}
                onClick={() => pickDay(d)}>
                <span className="day-n">{d.getDate()}</span>
                <span aria-hidden="true" className="only-m" style={{ gap: 3, height: 5 }}>
                  {tiers.map((t) => <span key={t} style={{ width: 5, height: 5, borderRadius: '50%', background: isSel ? 'var(--btnTx)' : TV[t] }} />)}
                  {ev && <span style={{ width: 5, height: 5, borderRadius: '50%', background: isSel ? 'var(--btnTx)' : 'var(--mu)' }} />}
                </span>
                <span aria-hidden="true" className="day-l only-d">
                  {names.slice(0, names.length > lines ? lines - 1 : lines).map((x) => <span key={x.id} className="day-t" style={{ ['--c' as string]: x.c }}>{x.h && <span className="day-h">{x.h} </span>}{x.t}</span>)}
                  {names.length > lines && <span className="day-m">încă {names.length - lines + 1}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {google !== 'off' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {google === 'error' && <button type="button" className="chip press" onClick={retry}><Icon d={I.cal} size={16} />Google nu răspunde. Reîncearcă</button>}
          {(google === 'none' || google === 'expired') && <button type="button" className="chip press" onClick={() => link(false)}><Icon d={I.cal} size={16} />{google === 'expired' ? 'Reconectează Google Calendar' : 'Conectează Google Calendar'}</button>}
          {google !== 'none' && <button type="button" className="chip press" onClick={() => link(true)}>Alt cont Google</button>}
        </div>
      )}

      </div><div>
      <section aria-label="Agenda zilei" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 className="h2" style={{ margin: '4px 0 0', fontSize: 18 }}>{sameDay(sel, today) ? 'Azi' : `${cap(WD[sel.getDay()])}, ${sel.getDate()} ${MO[sel.getMonth()]}`}</h2>
        {dayTasks.length === 0 && dayEvents.length === 0 && <p className="sub" style={{ margin: 0 }}>Nimic programat.</p>}
        {dayEvents.map((e) => (
          <div key={e.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px' }}>
            <span aria-hidden="true" style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, background: 'var(--mu)' }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{e.title}</span>
              <span className="sub">{eventTime(e, sel)}</span>
            </span>
          </div>
        ))}
        {dayTasks.map((t) => {
          const left = t.due - now;
          return (
            <div key={t.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '8px 14px 8px 4px' }}>
              <button type="button" className="press" aria-pressed={!!t.done} aria-label={`${t.done ? 'Debifează' : 'Bifează'}: ${t.title}`} onClick={() => toggle(t.id)}
                style={{ flex: 'none', width: 48, height: 48, border: 0, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Tick on={!!t.done} color={TV[t.tier]} />
              </button>
              <button type="button" className="press" aria-label={`Opțiuni: ${t.title}`} onClick={() => setOptId(t.id)} style={{ flex: 1, minWidth: 0, minHeight: 48, padding: 0, border: 0, background: 'transparent', color: 'var(--tx)', textAlign: 'left', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 2 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontWeight: 600, overflowWrap: 'anywhere', textDecoration: t.done ? 'line-through' : 'none', color: t.done ? 'var(--mu)' : 'var(--tx)' }}>{t.title}</span>
                  <span className="num sub" style={{ flex: 'none' }}>{hm(t.due)}</span>
                </span>
                {!t.done && (
                    <span className="sub" style={{ color: left <= 0 || (t.tier === 0 && left < 3 * 3600000) ? 'var(--bad)' : undefined }}>{left > 0 ? leftText(t.due, now) : 'Termen depășit'} · {t.course ?? TIER_NAME[t.tier]}</span>
                )}
              </button>
            </div>
          );
        })}
      </section>
      </div></div>
      {optTask && <TaskSheet task={optTask} now={now} onClose={() => setOptId(null)} setTasks={setTasks} />}
    </main>
  );
}
