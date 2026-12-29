import { againText, category, ytSearch } from '../domain/learnTemplates';
import { useEffect, useRef, useState } from 'react';
import { clearUndo, ConfirmSheet, CountUp, Icon, I, Ring, Sheet, Tick, useNow, useToast } from '../components/ui';
import { Kai } from '../components/Kai';
import { auth, AuthError } from '../lib/auth';
import { findPics, youtubeId, type Pic } from '../lib/images';
import type { Kai as KaiData } from '../lib/store';
import {
  adaptLocal, allSteps, baseQuestions, doneToday, localPlan, mergeAdapted, minutesOf, newSkill, nextReminder, progress, remindersIcs, repsOf, roundsOf, sanitizePlan, tick, todaySession,
  type Answer, type Question, type Skill, type Step,
} from '../domain/learn';
import { buildLesson, dayKeyOf, knows, LEARN0, norm, review, streak, UNITS, WORDS, currentUnit, type Ex, type LearnState } from '../domain/spanish';
import { hm, WD } from '../domain/time';

const KIND: Record<Step['kind'], string> = { learn: 'Învață', practice: 'Exersează', project: 'Proiect', review: 'Recapitulează' };
const COL = ['var(--t0)', 'var(--t1)', 'var(--t2)', 'var(--t3)', 'var(--kaiG)'];
/** Culoarea ține de abilitate, nu de locul din listă. */
const colorOf = (id: string) => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) % COL.length;
const remote = () => auth.remote;

/** Cuvintele cu cratimă („te-ai”) nu se rup la capăt de rând. */
const nb = (t: string) => t.replace(/(\p{L})-(?=\p{L})/gu, '$1\u2060-\u2060');
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
/** După ce apare o întrebare nouă, o atingere în primele clipe e de fapt a doua jumătate a unui dublu-tap. */
const SETTLE = 350;

const youtubeOrder = (r: { url: string }) => (youtubeId(r.url) ? 0 : 1);

/** Ce spune Kai după fiecare răspuns, ca un profesor care chiar a ascultat. */
function react(id: string, a: string): string {
  if (id === 'level') return /zero/i.test(a) ? 'Perfect, pornim curat, fără obiceiuri greșite.' : /avansat/i.test(a) ? 'Atunci sărim peste bază și căutăm golurile.' : 'Bun, ai deja de unde porni.';
  if (id === 'goal') return 'Îmi place. Tot planul va duce acolo.';
  if (id === 'why') return 'Am notat. Asta te ține când devine greu.';
  if (id === 'time') return /15/.test(a) ? 'Un sfert de oră zilnic bate trei ore sâmbăta.' : 'E destul ca să se vadă progresul.';
  if (id === 'deadline') return /grabă/i.test(a) ? 'Atunci o facem temeinic.' : 'Se poate, dacă ne ținem de el.';
  return 'Am înțeles.';
}

interface Props { kai: KaiData; setKai: (f: (k: KaiData) => KaiData) => void; learn: LearnState; setLearn: (f: (l: LearnState) => LearnState) => void }

export function Invata({ kai, setKai, learn, setLearn }: Props) {
  const now = useNow(60000);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [lesson, setLesson] = useState(0); // numărul lecției: „Repetă” pornește una nouă
  const [remind, setRemind] = useState(false);
  const toast = useToast();
  const skills = kai.skills;
  const es = skills.find((s) => s.builtin === 'es');
  const st = streak(learn.days, now);
  const open = skills.find((s) => s.id === openId) ?? null;
  const upd = (id: string, f: (s: Skill) => Skill) => setKai((k) => ({ ...k, skills: k.skills.map((s) => (s.id === id ? f(s) : s)) }));

  return (
    <main className={`page${skills.length ? '' : ' first'}`}>
      <header className="in" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {skills.length > 0 && <Kai mood="happy" size={56} interactive />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="h2" style={{ margin: 0 }}>Învață</h1>
          {st > 0 && <p className="sub" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ color: 'var(--kaiG)', display: 'inline-flex' }}><Icon d={I.flame} size={16} fill /></span>{st} {st === 1 ? 'zi' : 'zile'} la rând</p>}
        </div>
        <button type="button" className="icon-btn press" aria-label="Mementouri" onClick={() => setRemind(true)}><Icon d={I.bell} /></button>
      </header>

      {skills.length === 0 && (
        <div className="in" style={{ ['--i' as string]: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '32px 0 12px', textAlign: 'center' }}>
          <Kai mood="happy" size={112} interactive wave />
          <p className="h2">Ce vrei să stăpânești?</p>
        </div>
      )}

      <div className="cards">{skills.map((s, i) => {
        const p = s.builtin === 'es' ? Math.min(1, WORDS.filter((w) => knows(learn, w.id)).length / WORDS.length) : progress(s);
        const today = (t: number) => dayKeyOf(t) === dayKeyOf(now);
        const next = s.builtin === 'es' ? `Unitatea ${currentUnit(learn) + 1} · ${UNITS[currentUnit(learn)]}` : nextUp(s, now);
        const r = nextReminder(s, now);
        return (
          <button key={s.id} type="button" className="card press in" style={{ ['--i' as string]: i + 1, display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', width: '100%' }}
            onClick={() => { clearUndo(); if (s.builtin === 'es') setLesson(1); else setOpenId(s.id); }}>
            <span role="img" aria-label={`${Math.round(p * 100)}%`} style={{ position: 'relative', flex: 'none', width: 52, height: 52 }}>
              <svg width={52} height={52} viewBox="0 0 52 52" aria-hidden="true" style={{ transform: 'rotate(-90deg)', display: 'block' }}><Ring r={22} stroke={5} p={p} color={COL[colorOf(s.id)]} size={52} /></svg>
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 700, fontSize: 17, overflowWrap: 'anywhere' }}>{s.name}</span>
              <span className="sub" style={{ display: 'block', overflowWrap: 'anywhere' }}>{next}</span>
              {r && <span className="sub" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon d={I.bell} size={13} />{today(r) ? 'azi' : WD[new Date(r).getDay()]}, {hm(r)}</span>}
            </span>
          </button>
        );
      })}</div>

      <div className={`acts${skills.length ? '' : ' mid'}`}>
      <button type="button" className="btn press in" style={{ ['--i' as string]: skills.length + 1 }} onClick={() => setCreating(true)}>
        <Icon d={I.plus} size={20} sw={2.6} /> Învață ceva nou
      </button>
      {!es && (
        <button type="button" className="btn ghost press" onClick={() => setKai((k) => ({ ...k, skills: [...k.skills, { ...newSkill('Spaniolă', 'es'), minutes: 10 }] }))}>
          Începe spaniola
        </button>
      )}
      </div>

      {creating && <NewSkill onClose={() => setCreating(false)} onDone={(s) => { setKai((k) => ({ ...k, skills: [...k.skills, s] })); setCreating(false); setOpenId(s.id); }} />}
      {open && <SkillSheet s={open} onClose={() => setOpenId(null)} upd={(f) => upd(open.id, f)} onDelete={() => { const keep = open; setKai((k) => ({ ...k, skills: k.skills.filter((x) => x.id !== keep.id) })); setOpenId(null); toast({ text: `${keep.name}, ștearsă`, actLabel: 'Anulează', act: () => setKai((k) => ({ ...k, skills: [...k.skills.filter((x) => x.id !== keep.id), keep] })), ms: 8000 }); }} />}
      {lesson > 0 && <Lesson key={lesson} learn={learn} setLearn={setLearn} onClose={() => setLesson(0)} onAgain={() => setLesson(lesson + 1)} />}
      {remind && <Reminders kai={kai} setKai={setKai} onClose={() => setRemind(false)} />}
    </main>
  );
}

/** Ce urmează la o abilitate, pe scurt. */
function nextUp(s: Skill, now: number): string {
  const list = todaySession(s, now), next = list.find((x) => !doneToday(s, x, now));
  return next?.title ?? (list.length ? 'Gata pe azi' : 'Plan terminat');
}

/* ——— Abilitate nouă: nume → interviu (Kai) → plan ——— */
function NewSkill({ onClose, onDone }: { onClose: () => void; onDone: (s: Skill) => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [qs, setQs] = useState<Question[] | null>(null);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'' | 'q' | 'plan'>('');
  const [free, setFree] = useState(false);
  const [said, setSaid] = useState('');
  const [sure, setSure] = useState(false);
  const shownAt = useRef(0);
  const extraAsked = useRef(false);
  const lock = useRef(false); // dublu-tap: un singur răspuns odată
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  useEffect(() => { shownAt.current = Date.now(); }, [i, qs]);

  async function finish(all: Answer[]) {
    setBusy('plan');
    const s = newSkill(name);
    const mins = minutesOf(all);
    let plan = null;
    if (remote()) {
      try { plan = sanitizePlan(await auth.invoke('kai', { mode: 'plan', skill: name, answers: all })); }
      catch (e) { if (alive.current) toast({ text: e instanceof AuthError && e.code === 'RATE' ? 'Limita de azi a fost atinsă. Ți-am făcut un plan de bază.' : 'Ți-am făcut un plan de bază. Resursele vin când ești online.' }); }
    }
    if (!alive.current) return; // ai închis între timp
    onDone({ ...s, answers: all, minutes: mins, plan: plan ?? localPlan(name, all) });
  }

  async function answer(a: string) {
    if (!qs || lock.current || Date.now() - shownAt.current < SETTLE) return;
    lock.current = true;
    try { await take(a); } finally { lock.current = false; }
  }
  async function take(a: string) {
    if (!qs) return;
    const q = qs[i];
    const all = [...answers.filter((x) => x.id !== q.id), { id: q.id, q: q.q, a: a.trim().slice(0, 400) }];
    setAnswers(all); setText(''); setFree(false); setSaid(react(q.id, a));
    if (i + 1 < qs.length) { setI(i + 1); return; }
    // După întrebările de bază, Kai (cu server) mai pune 2–4 întrebări specifice, găsite cercetând abilitatea.
    if (remote() && !extraAsked.current) {
      extraAsked.current = true; setBusy('q');
      try {
        const r = await auth.invoke<{ questions: Question[] }>('kai', { mode: 'interview', skill: name, answers: all });
        if (!alive.current) return;
        const more = (r?.questions ?? []).slice(0, 4).map((x, k) => ({ id: `x${k}`, q: String(x.q).slice(0, 200), options: (x.options ?? []).slice(0, 4).map((o) => String(o).slice(0, 40)) }));
        if (more.length) { setQs([...qs, ...more]); setI(i + 1); setBusy(''); return; }
      } catch { /* continuăm cu ce avem */ }
      setBusy('');
    }
    await finish(all);
  }

  const q = qs?.[i];
  return (
    <Sheet title="Învață ceva nou" labelId="ns-t" onClose={onClose} guard={() => { if (answers.length && !sure) { setSure(true); return false; } return true; }}>
      {sure && <ConfirmSheet title="Lași întrebările?" text="Răspunsurile de până acum se pierd." yes="Închide" onYes={onClose} onClose={() => setSure(false)} />}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {!qs && (
          <form onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) setQs(baseQuestions(name.trim())); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="say"><Kai mood="happy" size={72} /><label className="bubble pop" htmlFor="ns-n">Ce vrei să înveți?</label></div>
            <input id="ns-n" className="field" autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="chitară, statistică, public speaking" />
            <button type="submit" className="btn press" disabled={name.trim().length < 2}>Continuă</button>
            {remote() && <p className="sub" style={{ margin: 0, fontSize: 13 }}>Planul e scris de un AI. Răspunsurile tale ajung la Anthropic, deci nu scrie nume, date de contact sau detalii despre sănătate.</p>}
          </form>
        )}
        {busy && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '24px 0' }} aria-live="polite">
            <Kai mood="focus" size={80} />
            <p className="sub" style={{ margin: 0 }}>{busy === 'plan' ? (remote() ? 'Kai cercetează și scrie planul…' : 'Kai scrie planul…') : 'Kai se documentează…'}</p>
          </div>
        )}
        {qs && q && !busy && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div aria-hidden="true" style={{ height: 4, borderRadius: 2, background: 'var(--trk)', overflow: 'hidden' }}>
              <span className="bar" style={{ display: 'block', height: '100%', width: `${((i + 1) / Math.max(qs.length + 1, remote() ? 10 : 7)) * 100}%`, background: 'var(--kaiG)' }} />
            </div>
            <div className="say"><Kai mood="happy" size={56} eventKey={i} />
              <p key={q.id} className="bubble pop" id="ns-q">{said && <span className="sub" style={{ display: 'block', fontWeight: 500, marginBottom: 4 }}>{said}</span>}{q.q}</p></div>
            {q.options && q.options.length > 0 && (
              <div key={`${q.id}-o`} className="in" role="group" aria-labelledby="ns-q" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {q.options.map((o) => <button key={o} type="button" className="chip press" style={{ minHeight: 48, justifyContent: 'center' }} onClick={() => void answer(o)}>{o}</button>)}
                {!free && <button type="button" className="chip press" style={{ minHeight: 48, justifyContent: 'center', color: 'var(--mu)' }} onClick={() => setFree(true)}>Altceva…</button>}
              </div>
            )}
            {(free || !q.options?.length) && <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void answer(text); }} style={{ display: 'flex', gap: 8 }}>
              <input className="field" style={{ flex: 1 }} aria-label="Răspunsul tău" value={text} maxLength={400} onChange={(e) => setText(e.target.value)} placeholder={q.id === 'goal' ? 'să cânt 5 piese la un foc de tabără' : 'Scrie aici'} autoFocus />
              <button type="submit" className="icon-btn press" style={{ width: 56, height: 56, flex: 'none' }} aria-label="Trimite" disabled={!text.trim()}><Icon d={I.send} /></button>
            </form>}
            {i > 0 && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => { setI(i - 1); setSaid(''); setFree(false); }}>Înapoi</button>}
          </div>
        )}
      </div>
    </Sheet>
  );
}

/* ——— Detaliile unei abilități: sesiunea de azi, planul, întreabă-l pe Kai, adaptare ——— */
function SkillSheet({ s, onClose, upd, onDelete }: { s: Skill; onClose: () => void; upd: (f: (s: Skill) => Skill) => void; onDelete: () => void }) {
  const toast = useToast();
  const [ask, setAsk] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const now = useNow(60000);
  const session = todaySession(s, now);
  const ready = session.length > 0 && session.every((x) => doneToday(s, x, now));
  const steps = allSteps(s.plan);
  const toggle = (st: Step) => upd((x) => tick(x, st, now)); // aceeași zi ca lista de pe ecran, și la miezul nopții
  const row = (st: Step) => ({ st, done: !!s.done[st.id] || doneToday(s, st, now), reps: repsOf(s, st), sport: category(s.name) === 'sport', onToggle: () => toggle(st), onAsk: () => setAsk(st) });

  async function adapt(v: 'usor' | 'greu') {
    if (!remote()) { upd((x) => adaptLocal(x, v)); toast({ text: v === 'usor' ? 'Am făcut pașii mai lungi' : 'Am făcut pașii mai scurți' }); return; }
    setBusy(true);
    try {
      const current = JSON.stringify(s.plan?.phases.map((ph) => ({ t: ph.title, steps: ph.steps.map((st) => ({ t: st.title, done: repsOf(s, st) > 0 })) })));
      const p = sanitizePlan(await auth.invoke('kai', { mode: 'adapt', skill: s.name, answers: s.answers, current, feedback: v === 'usor' ? 'prea ușor, vreau mai multă provocare' : 'prea greu, am nevoie de pași mai mici' }));
      if (p) {
        // Calculat din starea de acum: ce ai bifat cât timp Kai refăcea planul nu se pierde.
        upd((x) => mergeAdapted(x, p, v));
        toast({ text: 'Kai a refăcut planul' });
      } else { upd((x) => adaptLocal(x, v)); toast({ text: 'Am ajustat planul.' }); }
    } catch { upd((x) => adaptLocal(x, v)); toast({ text: 'Am ajustat planul.' }); }
    setBusy(false);
  }

  return (
    <Sheet title={s.name} labelId="sk-t" onClose={onClose} wide={!!s.plan}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {s.plan?.summary && <p className="sub" style={{ margin: 0 }}>{s.plan.summary}</p>}

        <div className="split"><div>
        {session.length > 0 && (
          <section aria-labelledby="sk-today" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h3 id="sk-today" className="eyebrow" style={{ margin: 0 }}>Azi · {session.reduce((a, x) => a + x.minutes, 0)} min</h3>
            {session.map((st) => <StepRow key={st.id} {...row(st)} big />)}
            {ready && <div className="say" role="status"><Kai mood="happy" size={56} eventKey="gata" /><p className="bubble pop">Gata pe azi. Ne vedem mâine.</p></div>}
          </section>
        )}

        {s.plan && steps.some((x) => repsOf(s, x) > 0) && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="chip press" disabled={busy} onClick={() => void adapt('usor')} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>Prea ușor</button>
            <button type="button" className="chip press" disabled={busy} onClick={() => void adapt('greu')} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>Prea greu</button>
          </div>
        )}
        {busy && <p className="sub" style={{ margin: 0, textAlign: 'center' }} aria-live="polite">Kai reface planul…</p>}

        </div><div>
        {s.plan?.phases.map((ph, pi) => (
          <details key={ph.steps[0]?.id ?? pi} className="card" style={{ padding: '12px 14px' }}>
            <summary style={{ fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ overflowWrap: 'anywhere' }}>{ph.title}</span>
              <span className="num sub">{Math.round((ph.steps.reduce((a, x) => a + repsOf(s, x), 0) / ph.steps.reduce((a, x) => a + roundsOf(x), 0)) * 100)}%</span>
            </summary>
            {ph.outcome && <p className="sub" style={{ margin: '6px 0 8px' }}>{ph.outcome}</p>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {ph.steps.map((st) => <StepRow key={st.id} {...row(st)} />)}
            </div>
          </details>
        ))}

        {s.plan && s.plan.sources.length > 0 && (
          <details className="card" style={{ padding: '12px 14px' }}>
            <summary style={{ fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center' }}>Surse ({s.plan.sources.length})</summary>
            <ul style={{ margin: '8px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {s.plan.sources.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--tx)' }}>{r.title}</a></li>)}
            </ul>
          </details>
        )}
        </div></div>
        <button type="button" className="link-btn" style={{ alignSelf: 'center', color: 'var(--bad)' }} onClick={() => setSure(true)}>Șterge abilitatea</button>
      </div>
      {sure && <ConfirmSheet title={`Ștergi „${s.name}”?`} text="Dispar planul și progresul." yes="Șterge" onYes={onDelete} onClose={() => setSure(false)} />}
      {ask && <AskKai skill={s.name} step={ask} onClose={() => setAsk(null)} />}
    </Sheet>
  );
}

function StepRow({ st, done, reps, sport, onToggle, onAsk, big }: { st: Step; done: boolean; reps: number; sport: boolean; onToggle: () => void; onAsk: () => void; big?: boolean }) {
  const [open, setOpen] = useState(!!big && !done);
  const [seen, setSeen] = useState(!!big); // conținutul se desenează abia când îl deschizi prima dată
  const [oops, setOops] = useState(false);
  // Pasul bifat se strânge singur, după ce apuci să vezi bifa.
  const was = useRef(done);
  useEffect(() => {
    if (was.current === done) return;
    was.current = done;
    if (!big) return;
    const t = setTimeout(() => setOpen(!done), done ? 350 : 0);
    return () => clearTimeout(t);
  }, [done, big]);
  const [before] = useState(done ? reps - 1 : reps); // de câte ori l-ai făcut până azi; bifa nu schimbă textul sub ochii tăi
  const total = roundsOf(st), again = !!big && before > 0;
  return (
    <div className={big ? 'card' : ''} style={{ padding: big ? 14 : '2px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: -11 }}>
        <button type="button" className="press" aria-pressed={done} aria-label={`${done ? 'Debifează' : 'Bifează'}: ${st.title}`} onClick={onToggle}
          style={{ flex: 'none', width: 44, height: 44, border: 0, borderRadius: 14, outlineOffset: -6, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Tick on={done} size={22} radius={7} />
        </button>
        <button type="button" onClick={() => { setSeen(true); setOpen(!open); }} aria-expanded={open} className="plain-btn" style={{ flex: 1, minWidth: 0 }}>
          <span style={{ fontWeight: 700, textDecoration: done ? 'line-through' : 'none', color: done ? 'var(--mu)' : 'var(--tx)', overflowWrap: 'anywhere' }}>{nb(st.title)}</span>
          <span className="sub" style={{ display: 'block' }}>{again ? (before === 1 ? 'A doua oară' : before === 2 ? 'A treia oară' : `A ${before + 1}-a oară`) : KIND[st.kind]} · {st.minutes} min{!big && total > 1 ? ` · ${reps} din ${total}` : ''}</span>
        </button>
      </div>
      <div className={`fold${open ? ' open' : ''}`} inert={!open}>
        <div>{seen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '8px 0 4px' }}>
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>{nb(again ? againText(before, st.kind, sport, st.title) : st.detail)}</p>
            {st.example && <div className="inset" style={{ lineHeight: 1.5 }}><b style={{ display: 'block' }}>De exemplu</b>{nb(st.example)}</div>}
            {oops && <p className="pop" style={{ margin: 0, lineHeight: 1.5, transformOrigin: '0 0' }}><b>Greșeală frecventă. </b>{nb(st.mistake!)}</p>}
            <Media st={st}>
              {st.mistake && !oops && <button type="button" className="chip press" onClick={() => setOops(true)}>Greșeală frecventă</button>}
              {remote() && <button type="button" className="chip press" onClick={onAsk}>Întreabă-l pe Kai</button>}
            </Media>
          </div>
        )}</div>
      </div>
    </div>
  );
}

/** Videoclipuri (cu copertă, dacă avem linkul direct), poze explicative la cerere și surse de citit. */
function Media({ st, children }: { st: Step; children?: React.ReactNode }) {
  const [pics, setPics] = useState<Pic[] | 'load' | 'none' | 'busy' | null>(null);
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => () => ctl.current?.abort(), []);
  const res = [...(st.resources ?? [])].sort((a, b) => youtubeOrder(a) - youtubeOrder(b));
  const direct = res.some((r) => youtubeId(r.url));
  async function load() {
    ctl.current?.abort(); const my = new AbortController(); ctl.current = my;
    setPics('load');
    try { const p = await findPics(st.image!, my.signal); setPics(p.length ? p : 'none'); } catch { if (!my.signal.aborted) setPics('busy'); }
  }
  return (
    <>
      {res.map((r) => {
        const id = youtubeId(r.url);
        return id ? (
          <a key={r.url} href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer" className="press video">
            <span className="video-pic"><img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" loading="lazy" /><span className="video-play"><Icon d={I.play} size={18} fill /></span></span>
            <span style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{r.title}</span>
          </a>
        ) : (
          <a key={r.url} href={r.url} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, color: 'var(--tx)' }}>
            <Icon d={I.ext} size={16} /><span style={{ minWidth: 0 }}><span style={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{r.title}</span><span className="sub">{host(r.url)}</span></span>
          </a>
        );
      })}
      {Array.isArray(pics) && (
        <div>
          <div className="pics" role="list">{pics.map((p) => <a key={p.page} role="listitem" href={p.page} target="_blank" rel="noopener noreferrer"><img src={p.src} alt={p.title} loading="lazy" /></a>)}</div>
          <span className="sub">Wikimedia Commons. Apasă pe o poză pentru autor și licență.</span>
        </div>
      )}
      {pics === 'none' && <span className="sub" role="status">Nu am găsit poze potrivite.</span>}
      {pics === 'busy' && <span className="sub" role="status">Nu am ajuns la poze. Mai încearcă în câteva secunde.</span>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {st.video && !direct && <a className="chip press" style={{ textDecoration: 'none' }} href={ytSearch(st.video)} target="_blank" rel="noopener noreferrer"><Icon d={I.play} size={12} fill />Vezi pe YouTube</a>}
        {st.image && !Array.isArray(pics) && pics !== 'none' && <button type="button" className="chip press" disabled={pics === 'load'} onClick={() => void load()}><Icon d={I.img} size={15} />{pics === 'load' ? 'Caut…' : 'Arată poze'}</button>}
        {children}
      </div>
    </>
  );
}

/* ——— Kai ca profesor: explică, dă exerciții, verifică ——— */
function AskKai({ skill, step, onClose }: { skill: string; step: Step; onClose: () => void }) {
  const [hist, setHist] = useState<{ role: 'me' | 'kai'; text: string }[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [hist]);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function send(t: string) {
    const h = [...hist, { role: 'me' as const, text: t.slice(0, 1500) }];
    setHist(h); setText(''); setBusy(true);
    try {
      const r = await auth.invoke<{ text: string }>('kai', { mode: 'tutor', skill, step: `${step.title}: ${step.detail}`, history: h.slice(-11) });
      if (alive.current) setHist([...h, { role: 'kai', text: r.text || 'Mai întreabă-mă o dată, nu am prins ideea.' }]);
    } catch (e) {
      setHist([...h, { role: 'kai', text: e instanceof AuthError && e.code === 'RATE' ? 'Gata pe azi cu întrebările. Continuăm mâine.' : 'Nu am putut răspunde acum. Încearcă din nou.' }]);
    }
    setBusy(false);
  }
  const starters = ['Explică-mi simplu', 'Dă-mi un exercițiu', 'Verifică-mă cu 3 întrebări'];
  return (
    <Sheet title="Kai" labelId="ak-t" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="sub" style={{ margin: 0 }}>{step.title}</p>
        <p className="sub" style={{ margin: 0, fontSize: 13 }}>Kai e un AI și poate greși. Ce scrii ajunge la Anthropic, deci fără nume, date de contact sau detalii despre sănătate.</p>
        <div role="log" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '50dvh', overflowY: 'auto' }}>
          {hist.map((m, k) => (
            <div key={k} style={{ alignSelf: m.role === 'me' ? 'flex-end' : 'flex-start', maxWidth: '85%', padding: '10px 14px', borderRadius: 18, background: m.role === 'me' ? 'var(--btn)' : 'var(--s2)', color: m.role === 'me' ? 'var(--btnTx)' : 'var(--tx)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 15, lineHeight: 1.45 }}>{m.text}</div>
          ))}
          {busy && <span className="spinner" style={{ color: 'var(--mu)' }} aria-label="Kai scrie" />}
          <div ref={end} />
        </div>
        {hist.length === 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{starters.map((s) => <button key={s} type="button" className="chip press" onClick={() => void send(s)}>{s}</button>)}</div>}
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim() && !busy) void send(text.trim()); }} style={{ display: 'flex', gap: 8 }}>
          <input className="field" style={{ flex: 1 }} aria-label="Mesaj pentru Kai" value={text} maxLength={1500} onChange={(e) => setText(e.target.value)} placeholder="Întreabă orice" />
          <button type="submit" className="icon-btn press" aria-label="Trimite" disabled={!text.trim() || busy}><Icon d={I.send} /></button>
        </form>
      </div>
    </Sheet>
  );
}

/* ——— Remindere: în aplicație, push (cu server) și calendar .ics (merge oricând pe iPhone) ——— */
function Reminders({ kai, setKai, onClose }: { kai: KaiData; setKai: (f: (k: KaiData) => KaiData) => void; onClose: () => void }) {
  const toast = useToast();
  const set = (id: string, f: (s: Skill) => Skill) => setKai((k) => ({ ...k, skills: k.skills.map((s) => (s.id === id ? f(s) : s)) }));
  const D = ['Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ', 'Du'], ORDER = [1, 2, 3, 4, 5, 6, 0];
  async function enablePush() {
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator)) { toast({ text: 'Întâi pune Kairos pe ecranul principal: Distribuie, apoi Adaugă pe ecran.', ms: 9000 }); return; }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast({ text: 'Notificările sunt blocate. Le pornești din Setări.', ms: 7000 }); return; }
      const vapid = import.meta.env.VITE_VAPID_PUBLIC as string | undefined;
      if (remote() && vapid) {
        const reg = await navigator.serviceWorker.ready;
        const key = Uint8Array.from(atob(vapid.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        await auth.savePush(sub.toJSON(), kai.skills.map((s) => ({ days: s.days, time: s.time })));
        setKai((k) => ({ ...k, push: true })); // abia acum e adevărat
        toast({ text: 'Kai îți va scrie la ora aleasă' });
      } else { setKai((k) => ({ ...k, push: true })); toast({ text: 'Pornite cât timp Kairos e deschis. Pentru restul, folosește calendarul.', ms: 7000 }); }
    } catch { toast({ text: 'Nu am putut porni notificările' }); }
  }
  async function disablePush() {
    setKai((k) => ({ ...k, push: false }));
    try {
      const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription();
      if (sub) { await auth.removePush(sub.endpoint).catch(() => {}); await sub.unsubscribe(); }
    } catch { /* fără abonament */ }
    toast({ text: 'Notificările sunt oprite' });
  }
  async function ics() {
    const file = new File([remindersIcs(kai.skills, Date.now())], 'kai-remindere.ics', { type: 'text/calendar' });
    // Pe iPhone, în aplicația instalată, descărcarea clasică nu merge: folosim foaia de partajare.
    if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <Sheet title="Mementouri" labelId="rm-t" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {kai.skills.length === 0 && <p className="sub" style={{ margin: 0 }}>Adaugă întâi o abilitate.</p>}
        {kai.skills.map((s) => (
          <div key={s.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{s.name}</span>
              <input type="time" className="field" aria-label={`Ora pentru ${s.name}`} value={s.time} onChange={(e) => set(s.id, (x) => ({ ...x, time: e.target.value || '19:00' }))} style={{ width: 'auto', minWidth: 120, flex: 'none' }} />
            </div>
            <div role="group" aria-label={`Zilele pentru ${s.name}`} style={{ display: 'flex', gap: 6 }}>
              {ORDER.map((d, k) => {
                const on = s.days.includes(d);
                return <button key={d} type="button" aria-pressed={on} aria-label={WD[d]} className="press" onClick={() => set(s.id, (x) => ({ ...x, days: on ? x.days.filter((y) => y !== d) : [...x.days, d] }))}
                  style={{ flex: 1, minWidth: 0, padding: 0, minHeight: 44, borderRadius: 12, border: 0, fontWeight: 700, background: on ? 'var(--btn)' : 'var(--s2)', color: on ? 'var(--btnTx)' : 'var(--mu)' }}>{D[k]}</button>;
              })}
            </div>
          </div>
        ))}
        <button type="button" className="btn press" onClick={() => void ics()} disabled={!kai.skills.length}><Icon d={I.cal} size={20} /> Pune în Calendar</button>
        <p className="sub" style={{ margin: 0 }}>Merge și cu aplicația închisă. La altă oră, șterge evenimentele vechi.</p>
        <button type="button" className="btn secondary press" aria-pressed={kai.push} onClick={() => void (kai.push ? disablePush() : enablePush())}>{kai.push ? 'Oprește notificările' : 'Pornește notificările'}</button>
      </div>
    </Sheet>
  );
}

/* ——— Lecția de spaniolă (exerciții adaptive) ——— */
const PRAISE = ['Bravo!', 'Exact.', 'Așa da!', 'Ți-a intrat în cap.'];
function Lesson({ learn, setLearn, onClose, onAgain }: { learn: LearnState; setLearn: (f: (l: LearnState) => LearnState) => void; onClose: () => void; onAgain: () => void }) {
  const [ex] = useState(() => buildLesson(learn ?? LEARN0, Date.now()));
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [right, setRight] = useState(0);
  const [matched, setMatched] = useState<string[]>([]);
  const [graded, setGraded] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [miss, setMiss] = useState<string[]>([]);
  const [slips, setSlips] = useState(0); // perechi încurcate: nu strică procentul, dar nu mai e „fără greșeală”
  const [leave, setLeave] = useState(false);
  const t0 = useRef(0);
  useEffect(() => { t0.current = Date.now(); }, [i]);
  const cur: Ex | undefined = ex[i];
  const total = ex.filter((e) => e.kind !== 'match').length;
  const say = (t: string) => { try { const u = new SpeechSynthesisUtterance(t); u.lang = 'es-ES'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* fără voce */ } };
  useEffect(() => { if (cur?.kind === 'listen') say(cur.word.es); }, [cur]);
  useEffect(() => { if (!miss.length) return; const t = setTimeout(() => setMiss([]), 500); return () => clearTimeout(t); }, [miss]);

  const card = (ok: boolean, wordId: string, fast = false) => setLearn((l) => ({ ...l, cards: { ...l.cards, [wordId]: review(l.cards[wordId], ok, Date.now(), fast) } }));
  // La o lecție perfectă, Kai sare de două ori.
  const [hop, setHop] = useState(1);
  const over = !cur;
  useEffect(() => { if (!over || right !== total || slips) return; const t = setTimeout(() => setHop(2), 800); return () => clearTimeout(t); }, [over, right, total, slips]);
  const early = () => Date.now() - t0.current < SETTLE;
  function grade(ok: boolean, wordId: string) {
    answeredAt.current = Date.now();
    card(ok, wordId, ok && Date.now() - t0.current < 4000);
    if (ok) setRight((r) => r + 1);
  }
  const xp = 10 + right * 2;
  const answeredAt = useRef(0);
  function next() {
    if (Date.now() - answeredAt.current < SETTLE) return; // al doilea tap al unui dublu-tap
    setPick(null); setTyped(''); setMatched([]); setGraded([]); setSel(null); setMiss([]);
    if (i + 1 >= ex.length) {
      const day = dayKeyOf(Date.now());
      setLearn((l) => ({ ...l, xp: l.xp + xp, days: l.days.includes(day) ? l.days : [...l.days.slice(-400), day] }));
    }
    setI(i + 1);
  }
  /** Fiecare cuvânt se notează o singură dată pe exercițiu: greșit la prima confuzie, corect la prima potrivire curată. */
  function tapPair(key: string, id: string, label: string) {
    if (key.startsWith('es')) say(label);
    if (sel === key) { setSel(null); return; }
    if (!sel || sel.slice(0, 2) === key.slice(0, 2)) { setSel(key); return; }
    const other = sel.slice(3);
    if (other === id) {
      setMatched((m) => [...m, id]);
      if (!graded.includes(id)) { card(true, id); setGraded((g) => [...g, id]); }
    } else {
      [other, id].filter((w) => !graded.includes(w)).forEach((w) => card(false, w));
      setGraded((g) => [...new Set([...g, other, id])]);
      setMiss([sel, key]); setSlips((n) => n + 1);
    }
    setSel(null);
  }
  const answered = pick !== null;
  const correct = cur && cur.kind !== 'match' && answered && (cur.kind === 'type' ? norm(pick!) === norm(cur.answer) : pick === cur.answer);
  // 1–4 aleg răspunsul; Enter trece mai departe, fiindcă „Continuă” primește focusul.
  const opts = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (!opts.current?.closest('[inert]') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && /^[1-9]$/.test(e.key) && !(e.target as Element).closest?.('input') && localStorage.getItem('kairos.keys') !== 'off') opts.current?.querySelectorAll('button')[Number(e.key) - 1]?.click(); };
    window.addEventListener('keydown', key, true); // în captură: fereastra oprește tastele
    return () => window.removeEventListener('keydown', key, true);
  }, []);
  const days = streak(learn.days, useNow(60000));
  const perfect = right === total && !slips;
  const score = right / Math.max(1, total), low = score < 0.5;

  return (
    <Sheet title="Spaniolă" labelId="ls-t" onClose={onClose} guard={() => { if (cur && i > 0 && !leave) { setLeave(true); return false; } return true; }}>
      {leave && <ConfirmSheet title="Ieși din lecție?" text="Cuvintele la care ai răspuns rămân. Lecția o iei de la capăt." yes="Ieși" onYes={onClose} onClose={() => setLeave(false)} />}
      {!cur ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '12px 0', textAlign: 'center', position: 'relative' }}>
          {perfect && <span className="confetti" aria-hidden="true">{Array.from({ length: 14 }, (_, k) => <i key={k} style={{ background: COL[k % 4], ['--x' as string]: `${Math.round(Math.cos((k / 14) * 6.28) * (90 + (k % 3) * 24))}px`, ['--y' as string]: `${Math.round(Math.sin((k / 14) * 6.28) * 80 + 30)}px`, ['--r' as string]: `${k * 67}deg` }} />)}</span>}
          <Kai mood={low ? 'calm' : 'happy'} size={112} eventKey={hop} />
          <p className="h1">{low ? 'Mai încercăm o dată' : perfect ? 'Fără greșeală!' : 'Lecție terminată'}</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, alignSelf: 'stretch' }}>
            {([[`+${xp}`, 'XP'], [<CountUp key="p" to={Math.round(score * 100)} unit="%" />, 'corecte'], [String(days), days === 1 ? 'zi la rând' : 'zile la rând']] as const).map(([v, l], k) => (
              <div key={l} className="inset pop" style={{ animationDelay: `${150 + k * 120}ms` }}>
                <div className="mono" style={{ fontSize: 22, fontWeight: 800, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 4 }}>{k === 2 && <span style={{ color: 'var(--t0)', display: 'inline-flex' }}><Icon d={I.flame} size={20} fill /></span>}{v}</div>
                <div className="sub">{l}</div>
              </div>
            ))}
          </div>
          {low && <button type="button" className="btn press" style={{ alignSelf: 'stretch' }} onClick={onAgain}>Repetă lecția</button>}
          <button type="button" className={`btn press${low ? ' ghost' : ''}`} style={{ alignSelf: 'stretch' }} onClick={onClose}>Gata</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div aria-hidden="true" style={{ height: 8, borderRadius: 4, background: 'var(--trk)', overflow: 'hidden' }}>
            <span className="bar" style={{ display: 'block', height: '100%', borderRadius: 4, width: `${((i + (answered ? 1 : 0)) / ex.length) * 100}%`, background: 'var(--ok)' }} />
          </div>
          <div key={i} className="in" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {cur.kind === 'match' ? (
            <>
              <p style={{ margin: 0, fontWeight: 700, fontSize: 17 }}>Potrivește perechile</p>
              <span role="status" className="sr-only">{miss.length ? 'Greșit' : matched.length ? `${matched.length} din ${cur.pairs.length}` : ''}</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {cur.pairs.flatMap((w, r) => [{ k: `es:${w.id}`, t: w.es, id: w.id }, { k: `ro:${cur.ro[r].id}`, t: cur.ro[r].ro, id: cur.ro[r].id }]).map((c) => {
                  const done = matched.includes(c.id), on = sel === c.k;
                  return <button key={c.k} type="button" disabled={done} className={`chip press${miss.includes(c.k) ? ' miss' : done ? ' hit' : ''}`} aria-pressed={on} lang={c.k.startsWith('es') ? 'es' : undefined}
                    style={{ minHeight: 56, justifyContent: 'center', borderRadius: 16, fontSize: 15, background: done ? 'var(--okBg)' : undefined, color: done ? 'var(--ok)' : undefined, opacity: 1 }} onClick={() => tapPair(c.k, c.id, c.t)}>{done && <Icon d={I.check} size={15} sw={3} />}{c.t}</button>;
                })}
              </div>
              {matched.length === cur.pairs.length && <button type="button" className="btn press pop" onClick={next}>Continuă</button>}
            </>
          ) : (
            <>
              <p className="sub" style={{ margin: 0 }}>{cur.kind === 'type' ? 'Scrie în spaniolă' : cur.kind === 'listen' ? 'Ascultă și alege' : cur.dir === 'es-ro' ? 'Ce înseamnă?' : 'Cum se spune?'}</p>
              {cur.kind === 'listen'
                ? <button type="button" className="btn press" style={{ alignSelf: 'center', width: 96, height: 96, borderRadius: 32, background: 'var(--kaiBody)', color: '#1B1405' }} aria-label="Ascultă din nou" onClick={() => say(cur.word.es)}><Icon d={I.sound} size={40} /></button>
                : <p style={{ margin: 0, fontWeight: 800, fontSize: 30, overflowWrap: 'anywhere', display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span lang={cur.kind === 'pick' && cur.dir === 'es-ro' ? 'es' : undefined}>{cur.kind === 'type' ? cur.word.ro : cur.dir === 'es-ro' ? cur.word.es : cur.word.ro}</span>
                    {cur.kind === 'pick' && cur.dir === 'es-ro' && <button type="button" className="icon-btn press" aria-label="Pronunță" onClick={() => say(cur.word.es)} style={{ flex: 'none' }}><Icon d={I.sound} /></button>}
                  </p>}
              {cur.kind === 'type' ? (
                <form onSubmit={(e) => { e.preventDefault(); if (!answered && typed.trim() && !early()) { setPick(typed); grade(norm(typed) === norm(cur.answer), cur.word.id); } }} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <input className="field" autoFocus lang="es" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Răspuns" value={typed} disabled={answered} onChange={(e) => setTyped(e.target.value)} />
                  {!answered && <button type="submit" className="btn press" disabled={!typed.trim()}>Verifică</button>}
                </form>
              ) : (
                <div ref={opts} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {cur.options.map((o, n) => {
                    const isAns = o === cur.answer, chosen = o === pick;
                    return <button key={o} type="button" disabled={answered} className={`chip press${answered && chosen && !isAns ? ' miss' : answered && isAns ? ' hit' : ''}`}
                      style={{ minHeight: 56, justifyContent: 'flex-start', padding: '0 16px', borderRadius: 16, fontSize: 17, opacity: answered && !isAns && !chosen ? 0.45 : 1, borderColor: answered && isAns ? 'var(--ok)' : undefined, background: answered && isAns ? 'var(--okBg)' : undefined }}
                      onClick={() => { if (early()) return; setPick(o); grade(isAns, cur.word.id); if (cur.kind === 'listen' || cur.dir === 'ro-es') say(cur.word.es); }}>{o}{!answered && localStorage.getItem('kairos.keys') !== 'off' && <kbd className="only-d" aria-hidden="true">{n + 1}</kbd>}</button>;
                  })}
                </div>
              )}
              {answered && (
                <div className={`verdict ${correct ? 'good' : 'bad'}`} role="status">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Kai mood={correct ? 'happy' : 'worried'} size={52} />
                    <span style={{ minWidth: 0 }}><b style={{ display: 'block', fontSize: 17 }}>{correct ? PRAISE[i % PRAISE.length] : 'Răspunsul corect:'}</b>{(!correct || cur.kind === 'type') && <span style={{ color: 'var(--tx)', overflowWrap: 'anywhere' }}>{cur.answer}</span>}</span>
                  </div>
                  <button type="button" className="btn press" autoFocus onClick={next}>Continuă</button>
                </div>
              )}
            </>
          )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
