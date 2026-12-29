// Kai, tutorele: abilități multiple, fiecare cu interviu → plan personalizat → sesiuni zilnice → adaptare.
// Cu server: Kai cercetează pe net (Claude + web search) și scrie planul. Fără server: plan construit local
// după principii verificate de învățare (practică deliberată, recuperare activă, repetiție spațiată, proiecte).
import { category, forLevel, pictureQuery, roundsFor, template } from './learnTemplates';

export interface Resource { title: string; url: string }
export type StepKind = 'learn' | 'practice' | 'project' | 'review';
export interface Step { id: string; title: string; kind: StepKind; minutes: number; detail: string; resources?: Resource[]; example?: string; video?: string; image?: string; mistake?: string; rounds?: number }
export interface Phase { title: string; outcome: string; weeks: number; steps: Step[] }
export interface Plan { summary: string; phases: Phase[]; sources: Resource[]; by: 'kai-web' | 'kai-local'; at: number }
export interface Question { id: string; q: string; options?: string[] }
export interface Answer { id: string; q: string; a: string }
export interface Skill {
  id: string; name: string; created: number;
  answers: Answer[]; plan: Plan | null;
  done: Record<string, number>;           // stepId → când a fost făcut
  feedback: { at: number; v: 'usor' | 'potrivit' | 'greu' }[];
  minutes: number; days: number[]; time: string; // reminder: minute/zi, zilele (0 = duminică), ora
  reps?: Record<string, number[]>; // când ai lucrat la fiecare pas
  builtin?: 'es';
}

/** Întrebările de bază (Kai le pune mereu; cu server mai adaugă întrebări specifice abilității). */
export function baseQuestions(name: string): Question[] {
  return [
    { id: 'level', q: `${name.charAt(0).toUpperCase() + name.slice(1)}: de unde pornești?`, options: ['Zero', 'Am încercat puțin', 'Mă descurc', 'Avansat'] },
    { id: 'goal', q: 'Ce vrei să poți face concret, la final?' },
    { id: 'why', q: 'De ce vrei asta?', options: ['Pentru facultate', 'Pentru job', 'Pentru mine', 'Un proiect anume'] },
    { id: 'time', q: 'Cât timp pe zi?', options: ['15 min', '30 min', '45 min', '60 min'] },
    { id: 'deadline', q: 'Până când?', options: ['O lună', '3 luni', '6 luni', 'Fără grabă'] },
    { id: 'style', q: 'Ce ai la îndemână?', options: ['Doar telefonul', 'Laptop', 'Un instrument sau echipament', 'Un profesor sau coleg'] },
  ];
}

export const minutesOf = (a: Answer[]) => { const m = a.find((x) => x.id === 'time')?.a.match(/\d+/); return m ? Math.min(180, Math.max(10, +m[0])) : 30; };
const weeksOf = (a: Answer[]) => { const d = a.find((x) => x.id === 'deadline')?.a ?? ''; return /lun[ăa]$/.test(d) && d.startsWith('O') ? 4 : /3/.test(d) ? 12 : /6/.test(d) ? 24 : 12; };
const uid = () => crypto.randomUUID().slice(0, 8);

/**
 * Plan local (fără internet): structura e cea din cercetarea despre expertiză (Ericsson: practică deliberată cu
 * feedback; Roediger & Karpicke: testarea bate recitirea; Cepeda: repetiția spațiată). Conținutul specific
 * abilității îl adaugă Kai când e conectat.
 */
export function localPlan(name: string, a: Answer[]): Plan {
  const m = minutesOf(a), weeks = weeksOf(a);
  const goal = a.find((x) => x.id === 'goal')?.a?.trim() || 'să ajungi la un nivel de care ești mândru';
  const get = (id: string) => a.find((x) => x.id === id)?.a ?? '';
  const image = pictureQuery(name);
  // La final, proiectul se leagă de motivul tău.
  const why = get('why'), end = /facultate/i.test(why) ? ' Alege ceva ce poți folosi la o materie din semestrul ăsta.' : /job/i.test(why) ? ' Păstrează rezultatul: îl arăți la interviu.' : '';
  const help = /profesor|coleg/i.test(get('style')) ? ' Roagă-l pe profesorul sau colegul tău să se uite cinci minute.' : '';
  const cat = category(name), linked = cat === 'cod' || cat === 'creativ' || cat === 'general';
  const base = forLevel(template(cat, name, goal, get('level')), get('level'), name);
  const projects = base.flatMap((ph) => ph.steps).filter((t) => t.kind === 'project');
  const endOn = /facultate/i.test(why) ? projects[0] : projects.at(-1);
  const phases: Phase[] = base.map((ph) => {
    const w = Math.max(1, Math.round(weeks * ph.share)), rounds = roundsFor(ph.steps, w * 5);
    return {
      title: ph.title, outcome: ph.outcome, weeks: w,
      steps: ph.steps.map((t, k) => ({
        id: uid(), title: t.title, kind: t.kind, minutes: Math.max(5, Math.round(m * t.mult)), detail: t.teach + (linked && t === endOn ? end : t.kind === 'practice' ? help : ''),
        example: t.example, mistake: t.mistake, rounds: rounds[k], video: t.video, image: t.kind === 'learn' ? image : undefined,
      })),
    };
  });
  // Spunem cât ține planul cu adevărat, nu cât s-a cerut: îl parcurgem în gând, 5 zile pe săptămână.
  const real = planWeeks(phases, m), shown = Math.abs(real - weeks) <= weeks * 0.2 ? weeks : real;
  return { summary: `${shown}${shown >= 20 ? ' de' : ''} săptămâni, ${m}${m >= 20 ? ' de' : ''} minute pe zi. Obiectiv: ${goal.replace(/[.!]+$/, '')}.`, phases, sources: [], by: 'kai-local', at: Date.now() };
}

/** Câte săptămâni durează planul, dacă lucrezi `m` minute de luni până vineri. */
export function planWeeks(phases: Phase[], m: number): number {
  let s: Skill = { ...newSkill('x'), minutes: m, plan: { summary: '', phases, sources: [], by: 'kai-local', at: 0 } };
  const t0 = new Date(2026, 0, 5, 12); // o zi de luni
  let days = 0;
  for (let d = 0; d < 7 * 60; d++) {
    if (d % 7 > 4) continue;
    const now = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + d, 12).getTime(), list = todaySession(s, now);
    if (!list.length) break;
    for (const st of list) s = tick(s, st, now);
    days++;
  }
  return Math.max(1, Math.round(days / 5));
}

export const allSteps = (p: Plan | null) => (p ? p.phases.flatMap((ph) => ph.steps) : []);
const dayNo = (t: number) => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
export const roundsOf = (st: Step) => st.rounds ?? 1;
export const repsOf = (s: Skill, st: Step) => (s.done[st.id] ? roundsOf(st) : Math.min(roundsOf(st), s.reps?.[st.id]?.length ?? 0));
const lastRep = (s: Skill, st: Step) => s.reps?.[st.id]?.at(-1) ?? s.done[st.id] ?? 0;
export const doneToday = (s: Skill, st: Step, now: number) => !!lastRep(s, st) && dayNo(lastRep(s, st)) === dayNo(now);
export function progress(s: Skill) {
  const all = allSteps(s.plan), total = all.reduce((a, x) => a + roundsOf(x), 0);
  return total ? all.reduce((a, x) => a + repsOf(s, x), 0) / total : 0;
}

/** Bifezi: ai mai lucrat o dată la pas (o dată pe zi). Apeși din nou: iei bifa înapoi. */
export function tick(s: Skill, st: Step, now: number): Skill {
  const reps = { ...s.reps }, done = { ...s.done }, mine = reps[st.id] ?? [];
  if (done[st.id] || doneToday(s, st, now)) { reps[st.id] = mine.slice(0, -1); delete done[st.id]; } else {
    reps[st.id] = [...mine, now];
    if (reps[st.id].length >= roundsOf(st)) done[st.id] = now;
  }
  return { ...s, reps, done };
}

/** După câte zile revii la un pas: 1, 2, 4, 7 (repetiție spațiată). */
const GAP = [1, 2, 4, 7];
/** Abilitatea așa cum era azi-dimineață, înainte de bifele de azi. */
function beforeToday(s: Skill, now: number): Skill {
  const reps = { ...s.reps }, done = { ...s.done };
  for (const x of allSteps(s.plan)) if (doneToday(s, x, now)) { reps[x.id] = (reps[x.id] ?? []).filter((t) => dayNo(t) !== dayNo(now)); delete done[x.id]; }
  return { ...s, reps, done };
}
/**
 * Sesiunea de azi, din etapa curentă: întâi ce e de reluat, apoi pasul următor, cât încape în timpul tău.
 * Se calculează din starea de dimineață, deci lista nu se schimbă sub ochii tăi când bifezi. Goală = plan terminat.
 */
export function todaySession(s: Skill, now = Date.now()): Step[] {
  const b = beforeToday(s, now);
  const open = (s.plan?.phases.find((ph) => ph.steps.some((x) => !b.done[x.id]))?.steps ?? []).filter((x) => !b.done[x.id]);
  const dueIn = (x: Step) => dayNo(lastRep(b, x)) + GAP[Math.min(repsOf(b, x), GAP.length) - 1] - dayNo(now);
  const back = open.filter((x) => repsOf(b, x) > 0).sort((x, y) => dueIn(x) - dueIn(y));
  const fresh = open.filter((x) => !repsOf(b, x));
  const due = back.filter((x) => dueIn(x) <= 0);
  // O reluare, un pas nou, apoi restul. Dacă nimic nu e scadent, îl luăm pe cel mai apropiat, ca să nu pierzi ziua.
  let queue = [...due.slice(0, 1), ...fresh.slice(0, 1), ...due.slice(1), ...fresh.slice(1)];
  if (!queue.length) queue = back.slice(0, 1);
  const out: Step[] = []; let t = 0;
  for (const x of queue) { if (out.length && t + x.minutes > s.minutes) break; out.push(x); t += x.minutes; }
  // Ce ai bifat azi în plus, din altă parte a planului, apare și el.
  return [...out, ...allSteps(s.plan).filter((x) => doneToday(s, x, now) && !out.includes(x))];
}

/** Planul refăcut de Kai: ce ai lucrat deja se închide în „Făcut”, iar de mâine urmează direct pașii noi. */
export function mergeAdapted(s: Skill, p: Plan, v: 'usor' | 'greu'): Skill {
  const keep = allSteps(s.plan).filter((st) => repsOf(s, st) > 0).map((st) => ({ ...st, rounds: repsOf(s, st) }));
  const done = { ...s.done };
  for (const st of keep) done[st.id] ??= lastRep(s, st) || Date.now();
  return { ...s, done, plan: { ...p, phases: keep.length ? [{ title: 'Făcut', outcome: '', weeks: 1, steps: keep }, ...p.phases] : p.phases }, feedback: [...s.feedback, { at: Date.now(), v }] };
}

export function newSkill(name: string, builtin?: 'es'): Skill {
  return { id: crypto.randomUUID(), name: name.trim().slice(0, 60).replace(/^./u, (x) => x.toUpperCase()), created: Date.now(), answers: [], plan: null, done: {}, feedback: [], minutes: 30, days: [1, 2, 3, 4, 5], time: '19:00', builtin };
}

/** Următorul reminder (ms) după `now`, după zilele și ora alese. */
export function nextReminder(s: Skill, now: number): number | null {
  if (!s.days.length) return null;
  const [h, mi] = s.time.split(':').map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(now); d.setDate(d.getDate() + i); d.setHours(h, mi, 0, 0); // zile de calendar, corect și la schimbarea orei
    if (s.days.includes(d.getDay()) && d.getTime() > now) return d.getTime();
  }
  return null;
}

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const esc = (t: string) => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n|\r/g, '\\n');
/** RFC 5545: liniile peste 75 de octeți se pliază (continuare cu spațiu). */
const fold = (line: string) => { const out: string[] = []; let cur = ''; const te = new TextEncoder();
  for (const ch of line) { if (te.encode(cur + ch).length > 74) { out.push(cur); cur = ' ' + ch; } else cur += ch; } out.push(cur); return out.join('\r\n'); };
/**
 * Calendar .ics cu evenimente recurente și alarmă: pe iPhone, deschis din Fișiere/Safari, se adaugă în Calendar
 * și dă notificări sigure, chiar fără server și cu aplicația închisă.
 */
export function remindersIcs(skills: Skill[], now: number): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = (t: number) => { const d = new Date(t); return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}00Z`; };
  const ev = skills.filter((s) => s.days.length).map((s) => {
    const first = nextReminder(s, now) ?? now;
    const d = new Date(first);
    const local = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
    return ['BEGIN:VEVENT', `UID:kairos-${s.id}@kairos`, `DTSTAMP:${stamp(now)}`, `DTSTART:${local}`, `DURATION:PT${s.minutes}M`,
      `RRULE:FREQ=WEEKLY;BYDAY=${s.days.map((x) => BYDAY[x]).join(',')}`, `SUMMARY:${esc(`Kai: ${s.name}`)}`,
      `DESCRIPTION:${esc(`${s.minutes}${s.minutes >= 20 ? ' de' : ''} minute: ${s.name}. Deschide Kairos → Învață.`)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`E timpul pentru ${s.name}`)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].map(fold).join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kairos//Kai//RO', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
}

/** Ajustare locală după feedback (cu server, Kai rescrie pașii rămași). */
export function adaptLocal(s: Skill, v: 'usor' | 'greu'): Skill {
  const f = v === 'usor' ? 1.25 : 0.8;
  if (!s.plan) return s;
  // Și pașii începuți, căci tocmai cu ei te lupți. Un pas nu crește peste o dată și jumătate din timpul tău.
  const size = (m: number) => (v === 'greu' ? Math.max(5, Math.round(m * f)) : Math.max(m, Math.min(Math.round(s.minutes * 1.5), Math.round(m * f))));
  const phases = s.plan.phases.map((ph) => ({ ...ph, steps: ph.steps.map((st) => (s.done[st.id] ? st : { ...st, minutes: size(st.minutes) })) }));
  return { ...s, plan: { ...s.plan, phases }, feedback: [...s.feedback, { at: Date.now(), v }] };
}

/** Validare strictă a unui plan venit de la server (nu ne încredem orbește în JSON-ul modelului). */
export function sanitizePlan(x: unknown): Plan | null {
  const o = x as Partial<Plan> | null;
  if (!o || !Array.isArray(o.phases) || !o.phases.length) return null;
  const url = (u: unknown) => { try { return typeof u === 'string' && u.length < 1000 && /^https:\/\/[^\s"<>]+$/.test(u) && new URL(u).hostname.includes('.') ? u : null; } catch { return null; } };
  const res = (r: unknown): Resource[] => (Array.isArray(r) ? r.flatMap((v) => { const u = url((v as Resource)?.url); return u ? [{ title: String((v as Resource).title ?? u).slice(0, 120), url: u }] : []; }).slice(0, 8) : []);
  const kinds: StepKind[] = ['learn', 'practice', 'project', 'review'];
  const phases: Phase[] = o.phases.slice(0, 8).map((ph) => ({
    title: String(ph?.title ?? 'Etapă').slice(0, 80), outcome: String(ph?.outcome ?? '').slice(0, 200), weeks: Math.min(52, Math.max(1, Number(ph?.weeks) || 1)),
    steps: (Array.isArray(ph?.steps) ? ph.steps : []).slice(0, 20).map((st) => ({
      id: uid(), title: String(st?.title ?? 'Pas').slice(0, 100), kind: kinds.includes(st?.kind as StepKind) ? (st.kind as StepKind) : 'learn',
      minutes: Math.min(180, Math.max(5, Number(st?.minutes) || 30)), detail: String(st?.detail ?? '').slice(0, 900), resources: res(st?.resources),
      rounds: Math.min(10, Math.max(1, Math.round(Number(st?.rounds) || 1))), mistake: st?.mistake ? String(st.mistake).slice(0, 300) : undefined, example: st?.example ? String(st.example).slice(0, 400) : undefined, video: st?.video ? String(st.video).slice(0, 100) : undefined, image: st?.image ? String(st.image).slice(0, 80) : undefined,
    })),
  })).filter((ph) => ph.steps.length);
  if (!phases.length) return null;
  return { summary: String(o.summary ?? '').slice(0, 300), phases, sources: res(o.sources), by: 'kai-web', at: Date.now() };
}
