import { useMemo, useState } from 'react';
import { Kai } from '../components/Kai';
import { Checkbox, clearUndo, Icon, I, Ring, Sheet, useNow, useToast } from '../components/ui';
import { ScanSheet, SlotPicker } from './ScanSheet';
import type { Food as FoodData, Money } from '../lib/store';
import { moneyStats, moneyTips, parseExpense, parseNum, type Expense } from '../domain/money';
import { customItem, itemKcal, itemName, nut, parseFood, PLAN_KINDS, scaledPlan, slotFor, SLOTS, targets, type Body, type Meal, type Slot } from '../domain/nutrition';
import { FOODS } from '../domain/foods';
import { cap, hm, MO, MS } from '../domain/time';

/** Inelul mare, cu Kai în mijloc. */
function KaiRing({ p, color, children }: { p: number; color: string; children: React.ReactNode }) {
  return (
    <div style={{ position: 'relative', width: 132, height: 132, flex: 'none', display: 'grid', placeItems: 'center' }}>
      <svg width={132} height={132} viewBox="0 0 132 132" aria-hidden="true" style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}><Ring r={61} stroke={8} p={p} color={color} size={132} /></svg>
      {children}
    </div>
  );
}

const lei = (n: number) => `${n.toLocaleString('ro-RO', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} lei`;
const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

interface Props { money: Money; setMoney: (f: (m: Money) => Money) => void; food: FoodData; setFood: (f: (x: FoodData) => FoodData) => void }

export function Viata(p: Props) {
  const [tab, setTab] = useState<'food' | 'money'>('food');
  return (
    <main className="page">
      <header className="in" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 className="h2" style={{ margin: 0 }}>Viață</h1>
        <div role="group" aria-label="Secțiune" className="pill">
          <span aria-hidden="true" style={{ transform: tab === 'money' ? 'translateX(100%)' : undefined }} />
          {([['food', 'Mâncare'], ['money', 'Bani']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => { clearUndo(); setTab(k); }}>{l}</button>
          ))}
        </div>
      </header>
      {tab === 'food' ? <FoodView food={p.food} setFood={p.setFood} /> : <MoneyView money={p.money} setMoney={p.setMoney} />}
    </main>
  );
}

/* ——— Bani ——— */
function MoneyView({ money, setMoney }: { money: Money; setMoney: Props['setMoney'] }) {
  const now = useNow(60000);
  const toast = useToast();
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [budget, setBudget] = useState(false);
  const [all, setAll] = useState(false);
  const del = (x: Expense) => {
    setMoney((m) => ({ ...m, expenses: m.expenses.filter((y) => y.id !== x.id) }));
    toast({ text: 'Ștearsă', actLabel: 'Anulează', act: () => setMoney((m) => ({ ...m, expenses: [...m.expenses.filter((y) => y.id !== x.id), x] })) });
  };
  const st = useMemo(() => moneyStats(money.expenses, now), [money.expenses, now]);
  const tips = useMemo(() => moneyTips(money.expenses, now, money.budget), [money.expenses, now, money.budget]);
  const max = Math.max(1, ...st.days7);
  const today = money.expenses.filter((x) => x.at >= startOfDay(now)).sort((a, b) => b.at - a.at);
  const add = () => {
    const r = parseExpense(text);
    if (!r.amt) { setErr(r.err ?? ''); return; }
    const x = { id: crypto.randomUUID(), at: Date.now(), amt: r.amt, cat: r.cat!, note: text.trim().slice(0, 60) };
    setMoney((m) => ({ ...m, expenses: [...m.expenses.slice(-5000), x] }));
    setText(''); setErr('');
    toast({ text: `${lei(x.amt)} · ${x.cat}`, actLabel: 'Anulează', act: () => setMoney((m) => ({ ...m, expenses: m.expenses.filter((y) => y.id !== x.id) })) });
  };
  const DL = ['Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ', 'Du'];
  const over = money.budget > 0 && st.month > money.budget;
  const d0 = new Date(now);
  const dayAt = (i: number) => new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - (6 - i));
  return (
    <div className="split money"><div>
      <div className="card in" style={{ ['--i' as string]: 1, display: 'flex', alignItems: 'center', gap: 18 }}>
        <KaiRing p={money.budget ? st.month / money.budget : 0} color={over ? 'var(--bad)' : 'var(--ok)'}><Kai hold="money" mood={over ? 'worried' : 'happy'} size={82} interactive eventKey={money.expenses.length} /></KaiRing>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="sub">{cap(MO[d0.getMonth()])}</span>
          <span className="num" style={{ fontWeight: 800, fontSize: 24, overflowWrap: 'anywhere' }}>{lei(Math.round(st.month))}</span>
          {money.budget > 0 && <span className="sub">{over ? `cu ${lei(Math.round(st.month - money.budget))} peste buget` : `${lei(Math.round(money.budget - st.month))} rămași`}</span>}
          <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => setBudget(true)}>{money.budget ? 'Schimbă bugetul' : 'Pune un buget'}</button>
        </div>
      </div>
      <form className="card in" style={{ ['--i' as string]: 1, display: 'flex', flexDirection: 'column', gap: 8 }} onSubmit={(e) => { e.preventDefault(); add(); }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="field" style={{ flex: 1 }} aria-label="Cheltuială" aria-invalid={!!err} aria-describedby={err ? 'mx-err' : undefined} value={text} maxLength={80} onChange={(e) => { setText(e.target.value); setErr(''); }} placeholder="25 cafea" />
          <button type="submit" className="icon-btn press" style={{ width: 56, height: 56, flex: 'none' }} aria-label="Adaugă cheltuiala" disabled={!text.trim()}><Icon d={I.plus} sw={2.6} /></button>
        </div>
        {err && <p id="mx-err" role="alert" style={{ margin: 0, color: 'var(--bad)', fontSize: 14 }}>{err}</p>}
      </form>
      </div><div className="b">
      {st.days7.filter((v) => v > 0).length > 1 && <div className="card in" style={{ ['--i' as string]: 2, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
          {[['Azi', st.today], ['Medie pe zi', st.avg7]].map(([l, v]) => (
            <div key={l as string}><div className="sub" style={{ fontSize: 13 }}>{l}</div><div className="num" style={{ fontWeight: 800, fontSize: 22 }}>{lei(Math.round(v as number))}</div></div>
          ))}
        </div>
        <div aria-label={`Ultimele 7 zile: ${st.days7.map((v, i) => `${DL[(dayAt(i).getDay() + 6) % 7]} ${Math.round(v)} lei`).join(', ')}`} role="img" style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 72 }}>
          {st.days7.map((v, i) => {
            const d = dayAt(i);
            return (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
                <span className="col"><span style={{ transform: `translateY(${100 - Math.max(8, (v / max) * 100)}%)`, animationDelay: `${i * 40}ms`, background: i === 6 ? 'var(--kaiG)' : 'color-mix(in srgb, var(--mu) 45%, transparent)' }} /></span>
                <span className="sub" style={{ fontSize: 11 }}>{DL[(d.getDay() + 6) % 7]}</span>
              </div>
            );
          })}
        </div>
      </div>}

      {tips.length > 0 && (
        <section aria-label="Sfaturi" className="card in" style={{ ['--i' as string]: 3, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {tips.map((t) => { const i = t.indexOf(':'); return <p key={t} style={{ margin: 0, lineHeight: 1.45 }}>{i > 0 ? <><b>{t.slice(0, i)}.</b>{t.slice(i + 1)}</> : t}</p>; })}
        </section>
      )}

      {st.byCat.length > 0 && (
        <section aria-label="Pe categorii, 30 de zile" className="card in" style={{ ['--i' as string]: 4, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {st.byCat.slice(0, 6).map(([c, v]) => (
            <div key={c}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ fontWeight: 600 }}>{c}</span><span className="num sub">{lei(Math.round(v * 100) / 100)}</span></div>
              <div aria-hidden="true" style={{ height: 4, borderRadius: 2, background: 'var(--trk)', overflow: 'hidden', marginTop: 4 }}>
                <span className="bar" style={{ display: 'block', height: '100%', width: `${(v / st.byCat[0][1]) * 100}%`, background: 'var(--t2)' }} />
              </div>
            </div>
          ))}
        </section>
      )}

      </div><div className="c">
      {money.expenses.length === 0 && <p className="card sub only-d empty">Aici vezi pe ce se duc banii.</p>}
      {today.length > 0 && <section aria-label="Azi" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{today.map((x) => <ExpenseRow key={x.id} x={x} onDelete={() => del(x)} />)}</section>}
      {money.expenses.length > today.length && <button type="button" className="link-btn" style={{ alignSelf: 'center' }} onClick={() => setAll(true)}>Istoric</button>}
      {all && <HistorySheet expenses={money.expenses} onDelete={del} onClose={() => setAll(false)} />}
      {budget && <BudgetSheet value={money.budget} onClose={() => setBudget(false)} onSave={(b) => { setMoney((m) => ({ ...m, budget: b })); setBudget(false); }} />}
    </div></div>
  );
}

/** Ce ai scris, fără suma care apare oricum în dreapta: „Mega 87 lei” → „Mega”. */
const noteOf = (x: Expense) => cap((x.note ?? '').replace(/(\d+(?:[.,]\d+)?)\s*(?:lei|ron)?(?!\p{L})/giu, (all, n: string) => (Number(n.replace(',', '.')) === x.amt ? '' : all)).replace(/\s+/g, ' ').trim());

function ExpenseRow({ x, onDelete, date }: { x: Expense; onDelete: () => void; date?: boolean }) {
  const d = new Date(x.at);
  const note = noteOf(x);
  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 6px 6px 16px' }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{note || x.cat}</span>
        <span className="sub">{note ? `${x.cat} · ` : ''}{date ? `${d.getDate()} ${MS[d.getMonth()]}` : hm(x.at)}</span>
      </span>
      <span className="num" style={{ fontWeight: 700, flex: 'none' }}>{lei(x.amt)}</span>
      <button type="button" className="icon-btn plain press" aria-label={`Șterge ${x.note ?? x.cat}`} onClick={onDelete}><Icon d={I.trash} size={18} /></button>
    </div>
  );
}

function HistorySheet({ expenses, onDelete, onClose }: { expenses: Expense[]; onDelete: (x: Expense) => void; onClose: () => void }) {
  const [n, setN] = useState(60);
  const list = [...expenses].sort((a, b) => b.at - a.at);
  return (
    <Sheet title="Istoric" labelId="hs-t" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{list.slice(0, n).map((x) => <ExpenseRow key={x.id} x={x} date onDelete={() => onDelete(x)} />)}</div>
      {list.length > n && <button type="button" className="btn secondary press" onClick={() => setN(n + 60)}>Mai multe</button>}
    </Sheet>
  );
}

function BudgetSheet({ value, onClose, onSave }: { value: number; onClose: () => void; onSave: (b: number) => void }) {
  const [v, setV] = useState(value ? String(value) : '');
  const n = v.trim() ? Math.round(parseNum(v)) : 0; // gol = fără buget
  const ok = n >= 0 && n < 1e6;
  return (
    <Sheet title="Buget lunar" labelId="bg-t" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (ok) onSave(n); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label className="sub" htmlFor="bg-v">Lei pe lună</label>
        <input id="bg-v" className="field" inputMode="numeric" autoFocus value={v} onChange={(e) => setV(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="1500" />
        <button type="submit" className="btn press" disabled={!ok}>Salvează</button>
      </form>
    </Sheet>
  );
}

/* ——— Mâncare ——— */
function FoodView({ food, setFood }: { food: FoodData; setFood: Props['setFood'] }) {
  const now = useNow(60000);
  const toast = useToast();
  const [text, setText] = useState('');
  const [profile, setProfile] = useState<'' | 'only' | 'plan'>(''); // 'plan': după profil urmează planul
  const [plan, setPlan] = useState(false);
  const [scan, setScan] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const [slotPick, setSlotPick] = useState<Slot | null>(null);
  const day0 = startOfDay(now);
  const meals = food.meals.filter((m) => m.at >= day0).sort((a, b) => a.at - b.at);
  const eaten = nut(meals.flatMap((m) => m.items));
  const tg = food.body?.consent ? targets(food.body) : null; // fără acordul tău, datele despre corp nu se folosesc
  const preview = useMemo(() => (text.trim() ? parseFood(text) : null), [text]);

  const slot = slotPick ?? slotFor(new Date(now).getHours());
  const log = (sl: Slot, name: string, items: Meal['items']) => {
    const m: Meal = { id: crypto.randomUUID(), at: Date.now(), slot: sl, name: name.slice(0, 60), items };
    setFood((f) => ({ ...f, meals: [...f.meals.slice(-2000), m] }));
    toast({ text: food.body?.noNumbers ? 'Masă adăugată' : `Masă adăugată · ${Math.round(nut(items).k)} kcal`, actLabel: 'Anulează', act: () => setFood((f) => ({ ...f, meals: f.meals.filter((x) => x.id !== m.id) })) });
  };
  const add = () => { if (preview?.items.length) { log(slot, text.trim(), preview.items); setText(''); setSlotPick(null); } };
  const del = (m: Meal) => {
    setFood((f) => ({ ...f, meals: f.meals.filter((x) => x.id !== m.id) }));
    toast({ text: 'Ștearsă', actLabel: 'Anulează', act: () => setFood((f) => ({ ...f, meals: [...f.meals.filter((y) => y.id !== m.id), m] })) });
  };
  const pct = (a: number, b: number) => (b ? Math.min(1, a / b) : 0);
  const hide = food.body?.noNumbers;

  return (
    <div className="split"><div>
      <div className="card in" style={{ ['--i' as string]: 1, display: 'flex', alignItems: 'center', gap: 18 }}>
        <KaiRing p={tg && !hide ? pct(eaten.k, tg.k) : 0} color={tg && !hide && eaten.k > tg.k * 1.05 ? 'var(--bad)' : 'var(--kaiG)'}><Kai hold="food" mood={meals.length ? 'happy' : 'calm'} size={82} interactive eventKey={meals.length} /></KaiRing>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {hide ? <span style={{ fontWeight: 700, fontSize: 18 }}>{meals.length} {meals.length === 1 ? 'masă' : 'mese'} azi</span> : (
            <>
              <span className="num" style={{ fontWeight: 800, fontSize: 26 }}>{Math.round(eaten.k).toLocaleString('ro-RO')}{tg && <span className="sub" style={{ fontSize: 15, fontWeight: 500 }}> / {tg.k.toLocaleString('ro-RO')}</span>}</span>
              <span className="sub" style={{ fontSize: 13 }}>kcal{tg ? ` · ${Math.max(0, tg.k - Math.round(eaten.k)).toLocaleString('ro-RO')} rămase` : ''}</span>
            </>
          )}
          {!tg && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => setProfile('only')}>Calculează-ți ținta</button>}
        </div>
      </div>

      {tg && !hide && (
        <div className="card in" style={{ ['--i' as string]: 2, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          {([['Proteine', eaten.p, tg.p, 'var(--t1)'], ['Carbo', eaten.c, tg.c, 'var(--t2)'], ['Grăsimi', eaten.f, tg.f, 'var(--t0)']] as const).map(([l, v, t, col]) => (
            <div key={l}>
              <div className="sub" style={{ fontSize: 13 }}>{l}</div>
              <div className="num" style={{ fontWeight: 700 }}>{Math.round(v)}<span className="sub" style={{ fontWeight: 400 }}>/{t}g</span></div>
              <div aria-hidden="true" style={{ height: 4, borderRadius: 2, background: 'var(--trk)', overflow: 'hidden', marginTop: 4 }}><span className="bar" style={{ display: 'block', height: '100%', width: `${pct(v, t) * 100}%`, background: col }} /></div>
            </div>
          ))}
        </div>
      )}

      <form className="card in" style={{ ['--i' as string]: 3, display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={(e) => { e.preventDefault(); add(); }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="field" style={{ flex: 1 }} aria-label="Ce ai mâncat" value={text} maxLength={160} onChange={(e) => setText(e.target.value)} placeholder="2 ouă și o felie de pâine" />
          <button type="button" className="icon-btn press" style={{ width: 56, height: 56, flex: 'none' }} aria-label="Scanează cu camera" onClick={() => setScan(true)}><Icon d={I.cam} size={24} /></button>
        </div>
        {preview && preview.items.length > 0 && (
          <ul aria-label="Ce am înțeles" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {preview.items.map((it, k) => (
              <li key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 14 }}>
                <span>{itemName(it)} <span className="sub">{it.g} g</span></span>
                {!hide && <span className="num sub">{Math.round(itemKcal(it))}</span>}
              </li>
            ))}
          </ul>
        )}
        {preview && preview.unknown.length > 0 && <button type="button" className="chip press" style={{ alignSelf: 'flex-start' }} onClick={() => setManual(preview.unknown.join(' '))}><Icon d={I.plus} size={14} />Adaugă „{preview.unknown.join(', ')}” manual</button>}
        {preview && preview.items.length > 0 && <><SlotPicker value={slot} onChange={setSlotPick} /><button type="submit" className="btn press">Adaugă</button></>}
      </form>
      </div><div>
      {meals.length === 0 && <p className="card sub only-d empty">Aici apar mesele de azi.</p>}
      {SLOTS.map(([slot, label]) => {
        const ms = meals.filter((m) => m.slot === slot);
        if (!ms.length) return null;
        return (
          <section key={slot} aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <h2 className="sub" style={{ margin: '4px 0 0', fontSize: 13, fontWeight: 700 }}>{label}</h2>
            {ms.map((m) => (
              <div key={m.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 6px 6px 16px' }}>
                <span style={{ flex: 1, minWidth: 0, fontWeight: 600, overflowWrap: 'anywhere' }}>{m.name}</span>
                {!hide && <span className="num sub">{Math.round(nut(m.items).k)}</span>}
                <button type="button" className="icon-btn plain press" aria-label={`Șterge ${m.name}`} onClick={() => del(m)}><Icon d={I.trash} size={18} /></button>
              </div>
            ))}
          </section>
        );
      })}

      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn ghost press act" style={{ flex: 1 }} onClick={() => (tg ? setPlan(true) : setProfile('plan'))}>Plan pe azi</button>
        <button type="button" className="btn ghost press act" style={{ flex: 1 }} onClick={() => setProfile('only')}>Profil</button>
      </div>

      {profile && <ProfileSheet onDelete={() => { setFood((f) => ({ ...f, body: null, weights: [] })); setProfile(''); toast({ text: 'Profil șters' }); }} body={food.body} onClose={() => setProfile('')} onSave={(b) => { setFood((f) => ({ ...f, body: b, weights: [...f.weights, { at: Date.now(), kg: b.weight }].slice(-400) })); if (profile === 'plan') setPlan(true); setProfile(''); }} />}
      {plan && tg && <PlanSheet kind={food.plan} kcal={tg.k} hide={!!hide} onKind={(k) => setFood((f) => ({ ...f, plan: k }))} onClose={() => setPlan(false)}
        onLog={log} />}
      {scan && <ScanSheet hide={!!hide} onClose={() => setScan(false)} onSave={(sl, n, it) => { log(sl, n, it); setScan(false); }} />}
      {manual !== null && <ManualSheet name={manual} onClose={() => setManual(null)} onSave={(n, k, p) => { log(slot, [text.trim() && preview?.items.length ? text.trim() : n].join(''), [...(preview?.items ?? []), customItem(n, k, p)]); setManual(null); setText(''); setSlotPick(null); }} />}
    </div></div>
  );
}

function ManualSheet({ name, onClose, onSave }: { name: string; onClose: () => void; onSave: (n: string, kcal: number, protein: number) => void }) {
  const [n, setN] = useState(cap(name));
  const [k, setK] = useState(''), [p, setP] = useState('');
  const kc = parseNum(k), pr = p.trim() ? parseNum(p) : 0;
  const ok = n.trim().length > 1 && kc > 0 && kc <= 5000 && pr >= 0 && pr <= 300;
  return (
    <Sheet title="Aliment nou" labelId="mn-t" onClose={onClose}>
      <form style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={(e) => { e.preventDefault(); if (ok) onSave(n.trim(), kc, pr); }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="sub">Nume</span><input className="field" value={n} maxLength={40} onChange={(e) => setN(e.target.value)} /></label>
        <div style={{ display: 'flex', gap: 8 }}>
          <label style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}><span className="sub">kcal, toată porția</span><input className="field" inputMode="decimal" value={k} maxLength={6} onChange={(e) => setK(e.target.value.replace(/[^\d.,]/g, ''))} /></label>
          <label style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}><span className="sub">Proteine, g (opțional)</span><input className="field" inputMode="decimal" value={p} maxLength={5} onChange={(e) => setP(e.target.value.replace(/[^\d.,]/g, ''))} /></label>
        </div>
        <button type="submit" className="btn press" disabled={!ok}>Adaugă</button>
      </form>
    </Sheet>
  );
}

function ProfileSheet({ body, onClose, onSave, onDelete }: { onDelete: () => void; body: Body | null; onClose: () => void; onSave: (b: Body) => void }) {
  const [b, setB] = useState<Body>(body ?? { sex: 'm', age: 20, height: 175, weight: 70, activity: 1.375, goal: 'mentine', noNumbers: false });
  // Textul rămâne exact cum îl scrii („70,5”); numărul se calculează alături.
  const [raw, setRaw] = useState({ age: String(b.age), height: String(b.height), weight: String(b.weight).replace('.', ',') });
  const num = (k: 'age' | 'height' | 'weight', min: number, max: number, label: string, unit: string) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
      <span className="sub" style={{ fontSize: 13 }}>{label}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input className="field" inputMode="decimal" style={{ width: '100%' }} value={raw[k]} maxLength={6} onChange={(e) => { const t = e.target.value.replace(/[^\d.,]/g, ''); setRaw({ ...raw, [k]: t }); setB({ ...b, [k]: parseNum(t) || 0 }); }} aria-describedby={`u-${k}`} />
        <span id={`u-${k}`} className="sub">{unit}</span>
      </span>
      {(b[k] < min || b[k] > max) && <span style={{ color: 'var(--bad)', fontSize: 12 }}>{min}–{max}</span>}
    </label>
  );
  const valid = !!b.consent && b.age >= 16 && b.age <= 100 && b.height >= 120 && b.height <= 230 && b.weight >= 30 && b.weight <= 300;
  const seg = <T extends string | number>(val: T, opts: [T, string][], on: (v: T) => void, label: string, two = false) => (
    <div role="radiogroup" aria-label={label} style={{ display: 'grid', gap: 6, gridTemplateColumns: `repeat(${two ? 2 : opts.length}, minmax(0, 1fr))` }}>
      {opts.map(([v, l]) => <button key={String(v)} type="button" role="radio" aria-checked={val === v} className="chip press" onClick={() => on(v)} style={{ flex: 1, minHeight: 44, justifyContent: 'center', background: val === v ? 'var(--btn)' : undefined, color: val === v ? 'var(--btnTx)' : undefined }}>{l}</button>)}
    </div>
  );
  return (
    <Sheet title="Profil" labelId="pf-t" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {seg(b.sex, [['m', 'Bărbat'], ['f', 'Femeie']], (v) => setB({ ...b, sex: v }), 'Sex')}
        <div style={{ display: 'flex', gap: 8 }}>{num('age', 16, 100, 'Vârstă', 'ani')}{num('height', 120, 230, 'Înălțime', 'cm')}{num('weight', 30, 300, 'Greutate', 'kg')}</div>
        <span className="sub" style={{ fontSize: 13 }}>Activitate</span>
        {seg(b.activity, [[1.2, 'Sedentar'], [1.375, 'Ușoară'], [1.55, 'Moderată'], [1.725, 'Intensă']], (v) => setB({ ...b, activity: v }), 'Activitate', true)}
        <span className="sub" style={{ fontSize: 13 }}>Obiectiv</span>
        {seg(b.goal, [['slabeste', 'Slăbesc'], ['mentine', 'Mențin'], ['masa', 'Masă']], (v) => setB({ ...b, goal: v }), 'Obiectiv')}
        <Checkbox value={b.noNumbers} onChange={(v) => setB({ ...b, noNumbers: v })}>Fără cifre, doar obiceiuri</Checkbox>
        {!body?.consent && <Checkbox value={!!b.consent} onChange={(v) => setB({ ...b, consent: v ? Date.now() : undefined })}>Sunt de acord ca Kairos să păstreze în contul meu datele de mai sus și istoricul greutății, care pot spune ceva despre sănătatea mea, ca să-mi calculeze ținta și s-o compare cu mesele mele. Îmi pot retrage acordul oricând, de aici.</Checkbox>}
        {valid && !b.noNumbers && <p className="sub" style={{ margin: 0 }}>Ținta ta: <b className="num">{targets(b).k.toLocaleString("ro-RO")} kcal</b> pe zi</p>}
        <button type="button" className="btn press" disabled={!valid} onClick={() => onSave(b)}>Salvează</button>
        {!b.consent && <p className="sub" style={{ margin: 0, fontSize: 13 }}>Bifează acordul ca să poți salva.</p>}
        {body && <button type="button" className="link-btn" style={{ alignSelf: 'center', color: 'var(--bad)' }} onClick={onDelete}>Retrag acordul și șterg profilul</button>}
        <p className="sub" style={{ margin: 0, fontSize: 12 }}>Estimare orientativă, nu sfat medical.</p>
      </div>
    </Sheet>
  );
}

function PlanSheet({ kind, kcal, hide, onKind, onClose, onLog }: { kind: string; kcal: number; hide: boolean; onKind: (k: string) => void; onClose: () => void; onLog: (s: Slot, n: string, i: Meal['items']) => void }) {
  const plan = scaledPlan(kind, kcal);
  return (
    <Sheet title="Plan pe azi" labelId="pl-t" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div role="radiogroup" aria-label="Tip de plan" style={{ display: 'flex', gap: 6 }}>
          {PLAN_KINDS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={kind === k} className="chip press" onClick={() => onKind(k)} style={{ flex: 1, minHeight: 44, justifyContent: 'center', background: kind === k ? 'var(--btn)' : undefined, color: kind === k ? 'var(--btnTx)' : undefined }}>{l}</button>)}
        </div>
        {plan.map((m) => (
          <div key={m.slot} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span className="sub" style={{ fontSize: 13, fontWeight: 700 }}>{SLOTS.find((s) => s[0] === m.slot)?.[1]}</span>
              {!hide && <span className="num sub">{Math.round(nut(m.items).k)} kcal</span>}
            </div>
            <span style={{ fontWeight: 700 }}>{m.name}</span>
            <span className="sub" style={{ fontSize: 13 }}>{m.items.map((i) => `${FOODS[i.k].n} ${i.g} g`).join(' · ')}</span>
            <button type="button" className="chip press" style={{ alignSelf: 'flex-start' }} onClick={() => onLog(m.slot, m.name, m.items)}><Icon d={I.check} size={14} sw={2.8} />Am mâncat asta</button>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
