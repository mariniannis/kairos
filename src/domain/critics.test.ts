// Greșelile reale găsite de critici: fiecare are un test, ca să nu se întoarcă.
import { describe, expect, it } from 'vitest';
import { eventsOn, eventTime, type GEvent } from './events';
import { adaptLocal, allSteps, baseQuestions, localPlan, mergeAdapted, planWeeks, progress, tick, todaySession, type Skill, newSkill, nextReminder, sanitizePlan } from './learn';
import { category, template, type Cat } from './learnTemplates';
import { moneyStats, parseNum } from './money';
import { parseFood } from './nutrition';
import { quoteOfDay, QUOTES } from './quotes';
import { buildLesson, currentUnit, LEARN0, review, WORDS } from './spanish';
import { parseQuickAdd, placeOnDay } from './tasks';
import { DAY } from './time';
import { FOCUS0, focusEnd } from '../screens/Focus';

const NOW = new Date(2026, 11, 23, 9, 41).getTime(); // miercuri

describe('adăugare rapidă', () => {
  it('„marți” e o zi, nu luna martie', () => {
    const d = new Date(parseQuickAdd('tema 18 marți', NOW).due);
    expect(d.getDay()).toBe(2); expect(d.getMonth()).toBe(11); expect(d.getDate()).toBe(29);
  });
  it('lunile scrise întreg sau scurt merg', () => {
    for (const t of ['18 martie', '18 mar']) { const d = new Date(parseQuickAdd(`referat ${t}`, NOW).due); expect([d.getMonth(), d.getDate()]).toEqual([2, 18]); }
  });
  it('din calendar: ziua aleasă, dar niciodată în trecut', () => {
    const p = parseQuickAdd('sală la 8', NOW);
    expect(placeOnDay(p, new Date(2026, 11, 23), NOW).due).toBe(p.due); // 8:00 a trecut azi → mâine
    expect(new Date(placeOnDay(p, new Date(2026, 11, 28), NOW).due).getDate()).toBe(28);
    expect(placeOnDay(p, new Date(2026, 11, 20), NOW).due).toBeGreaterThan(NOW);
  });
});

describe('numere scrise românește', () => {
  it('punct la mii, virgulă la zecimale', () => {
    expect(parseNum('1.500')).toBe(1500); expect(parseNum('1.500,50')).toBe(1500.5); expect(parseNum('70,5')).toBe(70.5); expect(parseNum('70.5')).toBe(70.5);
    expect(parseNum('')).toBeNaN(); expect(parseNum('1,2,3')).toBeNaN();
  });
  it('„0,5 pizza” e o jumătate, iar virgula cu spațiu desparte', () => {
    const half = parseFood('0,5 pizza').items, one = parseFood('1 pizza').items;
    expect(half).toHaveLength(1); expect(half[0].g).toBeCloseTo(one[0].g / 2, 0);
    expect(parseFood('2 ouă, 1 iaurt').items).toHaveLength(2);
  });
});

describe('ora de vară', () => {
  it('mementoul rămâne la ora aleasă după schimbarea orei', () => {
    for (const from of [new Date(2027, 2, 27, 23, 30), new Date(2026, 9, 24, 23, 30)]) {
      const r = new Date(nextReminder({ ...newSkill('x'), days: [0], time: '00:15' }, from.getTime())!);
      expect([r.getDay(), r.getHours(), r.getMinutes()]).toEqual([0, 0, 15]);
      expect(r.getTime() - from.getTime()).toBeLessThan(DAY);
    }
  });
  it('media pe zi numără zilele de calendar', () => {
    const xs = [{ id: 'a', at: new Date(2027, 2, 27, 12).getTime(), amt: 10, cat: 'x' }, { id: 'b', at: new Date(2027, 2, 29, 12).getTime(), amt: 20, cat: 'x' }];
    expect(moneyStats(xs, new Date(2027, 2, 29, 13).getTime()).avg7).toBeCloseTo(10);
  });
});

describe('evenimente Google', () => {
  const ev = (a: Date, b: Date, allDay = false): GEvent => ({ id: '1', title: 'x', start: a.getTime(), end: b.getTime(), allDay });
  const d = (n: number) => new Date(2026, 11, n);
  it('cele pe mai multe zile apar în fiecare zi, fără ziua de final exclusivă', () => {
    const trip = [ev(d(20), d(23), true)];
    expect([19, 20, 21, 22, 23].map((n) => eventsOn(trip, d(n)).length)).toEqual([0, 1, 1, 1, 0]);
  });
  it('orele la miezul nopții', () => {
    expect(eventTime(ev(new Date(2026, 11, 20, 0), new Date(2026, 11, 20, 1)), d(20))).toBe('00:00–01:00');
    const party = ev(new Date(2026, 11, 20, 22), new Date(2026, 11, 21, 3));
    expect(eventTime(party, d(21))).toBe('până la 03:00');
  });
});

describe('planuri', () => {
  const ans = (o: Record<string, string>) => baseQuestions('x').map((q) => ({ id: q.id, q: q.q, a: o[q.id] ?? q.options?.[0] ?? 'să reușesc' }));
  it('categoriile nu se păcălesc de bucăți de cuvinte', () => {
    const want: [string, Cat][] = [['Marketing digital', 'materie'], ['Desen digital', 'creativ'], ['Fotografie digitală', 'creativ'], ['Limbaje de programare', 'cod'], ['Limbajul corpului', 'general'], ['Reacții chimice', 'materie'], ['Șah', 'general'], ['Git', 'cod'], ['Limba germană', 'limba'], ['Chitară', 'instrument'], ['Alergare', 'sport'], ['Gătit', 'general'], ['Producție muzicală', 'general'], ['DJ', 'general'], ['Navigație', 'general']];
    for (const [n, c] of want) expect([n, category(n)]).toEqual([n, c]);
  });
  it('fiecare pas are explicație, exemplu și greșeală tipică', () => {
    for (const c of ['limba', 'instrument', 'cod', 'sport', 'materie', 'creativ', 'general'] as Cat[]) {
      const ps = template(c, 'Test', 'g');
      expect(ps.reduce((a, p) => a + p.share, 0)).toBeCloseTo(1);
      for (const s of ps.flatMap((p) => p.steps)) { expect(s.teach.length).toBeGreaterThan(40); expect(s.example.length).toBeGreaterThan(30); expect(s.mistake).toBeTruthy(); }
    }
  });
  it('umple săptămânile promise, fără pași identici într-o etapă', () => {
    const p = localPlan('statistică', ans({ time: '30 min', deadline: '3 luni' }));
    let s: Skill = { ...newSkill('statistică'), plan: p, minutes: 30 }, days = 0;
    for (; todaySession(s, NOW + days * DAY).length && days < 400; days++) {
      const now = NOW + days * DAY, list = todaySession(s, now);
      expect(list.reduce((a, x) => a + x.minutes, 0)).toBeLessThanOrEqual(Math.max(30, list[0].minutes));
      for (const st of list) s = tick(s, st, now);
      expect(todaySession(s, now).map((x) => x.id).sort()).toEqual(list.map((x) => x.id).sort()); // „gata pe azi”, nu apar altele
    }
    expect(progress(s)).toBe(1); expect(days).toBeGreaterThan(40); expect(days).toBeLessThan(90); // 12 săptămâni × 5 zile = 60
    for (const ph of p.phases) expect(new Set(ph.steps.map((s) => s.title)).size).toBe(ph.steps.length);
  });
  it('bifa se poate lua înapoi, iar mâine pasul nu se repetă imediat dacă e altceva de făcut', () => {
    const s = { ...newSkill('chitară'), plan: localPlan('chitară', ans({})), minutes: 5 };
    const [one] = todaySession(s, NOW);
    const a = tick(s, one, NOW); expect(progress(a)).toBeGreaterThan(0); expect(progress(tick(a, one, NOW))).toBe(0);
  });
  it('fiecare plan spune cât ține cu adevărat', () => {
    for (const n of ['statistică', 'chitară', 'Python', 'alergare', 'desen', 'engleză', 'șah'])
      for (const level of ['Zero', 'Avansat']) for (const deadline of ['O lună', '3 luni', '6 luni']) {
        const p = localPlan(n, ans({ level, deadline, time: '30 min' }));
        const said = +p.summary.match(/^\d+/)![0], real = planWeeks(p.phases, 30);
        expect(Math.abs(said - real), `${n} ${level} ${deadline}: ${said} vs ${real}`).toBeLessThanOrEqual(Math.max(1, said * 0.25));
      }
  });
  it('„Prea greu” ajută la pașii începuți, iar planul refăcut începe imediat', () => {
    let s: Skill = { ...newSkill('chitară'), plan: localPlan('chitară', ans({})), minutes: 30 };
    for (let d = 0; d < 6; d++) for (const st of todaySession(s, NOW + d * DAY)) s = tick(s, st, NOW + d * DAY);
    const easy = adaptLocal(s, 'greu');
    const open = allSteps(s.plan).find((x) => !s.done[x.id] && s.reps?.[x.id]?.length)!;
    expect(allSteps(easy.plan).find((x) => x.id === open.id)!.minutes).toBeLessThan(open.minutes);
    let big = s; for (let k = 0; k < 20; k++) big = adaptLocal(big, 'usor');
    expect(Math.max(...allSteps(big.plan).map((x) => x.minutes))).toBeLessThanOrEqual(45);
    const p = localPlan('pian', ans({})), m = mergeAdapted(s, p, 'greu');
    expect(p.phases[0].steps.map((x) => x.id)).toContain(todaySession(m, NOW + 6 * DAY)[0].id);
  });
  it('exemplele se potrivesc cu nivelul și unealta', () => {
    const txt = (n: string, o = {}) => JSON.stringify(localPlan(n, ans(o)));
    expect(txt('alergare', { level: 'Avansat' })).not.toMatch(/1 minut alergat|începători/);
    expect(txt('Git')).toContain('git add note.txt');
    expect(txt('Power BI')).not.toContain('A1:A5');
    expect(txt('ciclism')).not.toMatch(/genuflexiuni|3×8/);
    expect(txt('istorie')).not.toContain('Cererea și oferta');
    expect(txt('alergare', { why: 'Pentru job' })).not.toContain('interviu');
  });
  it('avansatul nu ia bazele de la capăt', () => {
    const p = localPlan('chitară', ans({ level: 'Avansat' }));
    expect(p.phases[0].steps[0].title).toBe('Vezi unde ești');
    expect(allSteps(p).some((s) => /Primele 3 acorduri/.test(s.title) || s.title === 'Cum ții instrumentul')).toBe(false);
  });
  it('linkurile stricate de la server nu ajung în plan', () => {
    const p = sanitizePlan({ phases: [{ title: 'A', steps: [{ title: 't', resources: [{ title: 'r', url: 'https://[link]' }, { title: 'r', url: 'https://exemplu' }, { title: 'ok', url: 'https://a.ro/x' }] }] }], sources: [{ title: 's', url: 'https://[x' }] })!;
    expect(p.phases[0].steps[0].resources!.map((r) => r.url)).toEqual(['https://a.ro/x']); expect(p.sources).toEqual([]);
  });
});

describe('lecția de spaniolă', () => {
  it('o lecție greșită nu te trece la unitatea următoare și se reia cu aceleași cuvinte', () => {
    const now = Date.now(), first = WORDS.filter((w) => w.unit === 0);
    const st = { ...LEARN0, cards: Object.fromEntries(first.map((w) => [w.id, review(undefined, false, now)])) };
    expect(currentUnit(st)).toBe(0);
    const ids = buildLesson(st, now).flatMap((e) => (e.kind === 'match' ? [] : [e.word.unit]));
    expect(ids.length).toBeGreaterThan(3); expect(ids.every((u) => u === 0)).toBe(true);
    const ok = { ...LEARN0, cards: Object.fromEntries(first.map((w) => [w.id, review(undefined, true, now)])) };
    expect(currentUnit(ok)).toBe(1);
  });
  it('cu șase cuvinte scadente, fiecare e repetat și cele noi sunt și produse', () => {
    const old = Date.now() - 60 * DAY;
    const cards = Object.fromEntries(WORDS.slice(0, 6).map((w) => [w.id, review(undefined, true, old)]));
    for (let k = 0; k < 30; k++) {
      const ex = buildLesson({ ...LEARN0, cards }, Date.now());
      const single = ex.flatMap((e) => (e.kind === 'match' ? [] : [e]));
      for (const id of Object.keys(cards)) expect(single.some((e) => e.word.id === id)).toBe(true);
      const fresh = [...new Set(single.map((e) => e.word.id))].filter((id) => !(id in cards));
      for (const id of fresh) expect(single.some((e) => e.word.id === id && e.kind === 'pick' && e.dir === 'ro-es')).toBe(true);
      expect(single.length).toBeLessThanOrEqual(14);
    }
  });
});

it('același autor nu vine două zile la rând', () => {
  const t0 = new Date(2027, 0, 1, 12).getTime();
  for (let i = 0; i < QUOTES.length; i++) expect(quoteOfDay(t0 + i * DAY).author).not.toBe(quoteOfDay(t0 + (i + 1) * DAY).author);
});

it('cantități: kilograme, litri și fracții', () => {
  const g = (t: string) => parseFood(t).items[0]?.g;
  expect(g('1 kg pui')).toBe(1000); expect(g('0,5 kg pui')).toBe(500); expect(g('jumătate de kg de pui')).toBe(500); expect(g('150 g pui')).toBe(150);
  expect(g('iaurt 3,5%')).toBe(g('iaurt')); expect(g('lapte 1,5% 200 ml')).toBe(200);
  expect(g('doi litri de lapte')).toBe(2000); expect(g('două kile de cartofi')).toBe(2000);
  expect(g('un sfert de pizza')).toBe(Math.round(g('o pizza') / 4)); expect(g('2 1/2 pizza')).toBe(Math.round(g('o pizza') * 2.5));
  expect(g('2 kg și jumătate de cartofi')).toBe(2500); expect(g('un litru și jumătate de lapte')).toBe(1500);
  expect(g('o pizza și jumătate')).toBe(Math.round(g('o pizza') * 1.5)); expect(g('trei sferturi de pizza')).toBe(Math.round(g('o pizza') * 0.75));
  expect(parseFood('2 ouă și jumătate de pizza').items.length).toBe(2);
  expect(parseFood('6 kg cartofi').unknown.length).toBe(1);
  expect(g('1/2 pizza')).toBe(Math.round(g('o pizza') / 2));
});
it('o rundă de focus terminată nu ține aplicația deblocată', () => {
  const f = { ...FOCUS0, len: 30 as const, running: true, startAt: NOW, acc: 0 };
  expect(focusEnd(f)).toBe(NOW + 30 * 60000); expect(focusEnd({ ...f, running: false })).toBe(0);
});
