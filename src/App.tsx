import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { clearUndo, ConfirmSheet, Icon, I, ToastProvider, toastAnywhere, useToast } from './components/ui';
import { Boundary } from './components/Boundary';
import { Kai } from './components/Kai';
import { requestPersistence } from './lib/db';
import { TermsGate } from './components/TermsGate';
import { auth, AuthError, TERMS, tookOtherAccount, type AuthUser } from './lib/auth';
import { deviceKey, eraseLocalTraces } from './lib/crypto/device';
import { Store, EMPTY, KEYS, IntegrityError, StaleError, type AppData, type Task, type Kai as KaiData, type Money, type Food } from './lib/store';
import type { LearnState } from './domain/spanish';
import { syncOnce } from './lib/sync';
import { exportData } from './lib/exportData';
import { importMoodle, parseMoodle } from './domain/moodle';
import { nextReminder } from './domain/learn';
import { quoteOfDay, QUOTES } from './domain/quotes';
import { dayKeyOf } from './domain/spanish';

import { Calendar } from './screens/Calendar';
import { Invata } from './screens/Invata';
import { Viata } from './screens/Viata';
import { AuthScreen } from './screens/Auth';
import { AccountSheet, Azi, MoodleSheet, QuickAdd } from './screens/Azi';
import { Focus, focusEnd, FOCUS0, type FocusState } from './screens/Focus';

const noonOf = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };

/** Cheia zilei curente; se schimbă la miezul nopții (un singur re-render pe zi, nu pe minut). */
function useDay() {
  const [d, setD] = useState(() => dayKeyOf(Date.now()));
  useEffect(() => { const t = setInterval(() => setD(dayKeyOf(Date.now())), 60000); return () => clearInterval(t); }, []);
  return d;
}

type Tab = 'azi' | 'cal' | 'focus' | 'es' | 'life';
const TABS: [Tab, string, string][] = [['azi', 'Azi', I.home], ['cal', 'Calendar', I.cal], ['focus', 'Focus', I.focus], ['es', 'Învață', I.learn], ['life', 'Viață', I.life]];
const HIDDEN_LOCK_MS = 5 * 60000;
const IDLE_LOCK_MS = 15 * 60000;

/** O promisiune care nu poate bloca ieșirea: după `ms` mergem mai departe. */
const within = (p: Promise<unknown> | undefined, ms = 4000) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((r) => { setTimeout(r, ms); })]);
const pushOnServer = () => auth.remote && !!import.meta.env.VITE_VAPID_PUBLIC;
const subscription = async () => (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription() ?? null;
/** Oprește notificările acestui dispozitiv (nu și pe ale celorlalte) și spune care abonament trebuie șters de pe server. */
async function dropPush(): Promise<string | null> {
  if (!pushOnServer()) return null;
  const sub = await subscription();
  if (!sub) return null;
  void sub.unsubscribe().catch(() => {});
  return sub.endpoint;
}

// Sesiunea de focus supraviețuiește reîncărcării. Pe disc ajung doar timpii și id-ul, nu titlul sarcinii.
const FOCUS_KEY = 'kairos.focus';
function loadFocus(tasks: Task[]): FocusState {
  try {
    const f = JSON.parse(localStorage.getItem(FOCUS_KEY) ?? 'null') as FocusState | null;
    if (!f || ![5, 30, 45, 60].includes(f.len) || !Number.isFinite(f.acc) || !Number.isFinite(f.startAt)) return FOCUS0;
    return { ...FOCUS0, ...f, taskTitle: tasks.find((t) => t.id === f.taskId)?.title ?? '' };
  } catch { return FOCUS0; }
}

// Temele de test din Moodle există doar local, în dezvoltare (fișier ignorat de git, eliminat din build).
const seedMods = import.meta.env.DEV ? import.meta.glob<{ seedTasks: () => Task[] }>('./domain/seed.local.ts') : {};
async function devSeed(): Promise<Task[]> {
  const load = Object.values(seedMods)[0];
  return load ? (await load()).seedTasks() : [];
}

/** Banner persistent (nu un toast care poate fi înlocuit): rămâne până actualizezi. */
function UpdatePrompt() {
  const { needRefresh: [need], updateServiceWorker } = useRegisterSW();
  if (!need) return null;
  return <div className="banner" role="status">Versiune nouă<button type="button" onClick={() => void updateServiceWorker(true)}>Actualizează</button></div>;
}

function RemindToast({ onOpen }: { onOpen: () => void }) {
  const toast = useToast();
  useEffect(() => {
    const h = (e: Event) => toast({ text: (e as CustomEvent<string>).detail, actLabel: 'Deschide', act: onOpen, ms: 15000, wait: true });
    window.addEventListener('kai-remind', h);
    return () => window.removeEventListener('kai-remind', h);
  }, [toast, onOpen]);
  return null;
}

export default function App() {
  const [phase, setPhase] = useState<'loading' | 'auth' | 'open' | 'error' | 'stale'>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [recovery, setRecovery] = useState(false);
  const [data, setData] = useState<AppData>(EMPTY);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (localStorage.getItem('kairos.theme') === 'light' ? 'light' : 'dark'));
  const [tab, setTab] = useState<Tab>(() => TABS.find((t) => t[0] === new URLSearchParams(location.search).get('tab'))?.[0] ?? 'azi');
  const [adding, setAdding] = useState(false);
  const [keysOn, setKeysOn] = useState(() => localStorage.getItem('kairos.keys') !== 'off');
  const [termsSkip, setTermsSkip] = useState<'' | 'later' | 'offline'>(''); // amânat până la următoarea deschidere sau până revine netul
  const accepted = !auth.remote || !!user?.terms; // până atunci nimic nu pleacă spre server sau spre AI
  useEffect(() => {
    if (termsSkip !== 'offline') return;
    const on = () => { if (!document.hidden && navigator.onLine) setTermsSkip(''); };
    const t = setInterval(on, 60000);
    window.addEventListener('online', on);
    document.addEventListener('visibilitychange', on);
    return () => { clearInterval(t); window.removeEventListener('online', on); document.removeEventListener('visibilitychange', on); };
  }, [termsSkip]);
  const [panel, setPanel] = useState<'' | 'account' | 'ase'>('');
  const [calDay, setCalDay] = useState<Date | null>(null);
  const [focus, setFocus] = useState<FocusState>(FOCUS0);
  const [cover, setCover] = useState(false);
  const [fresh, setFresh] = useState(false);
  const focusRef = useRef(focus);
  const store = useRef<Store | null>(null);
  const saved = useRef<AppData>(EMPTY);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastActive = useRef(0);
  const today = useDay();
  const hiddenAt = useRef(0);
  const opening = useRef(false);
  const serverGone = useRef('');
  const live = useRef<AppData>(EMPTY); // ultima stare desenată, pentru sincronizare
  const syncing = useRef(false), again = useRef(false), synced = useRef<AppData | null>(null);
  const [syncState, setSyncState] = useState<'' | 'busy' | 'ok' | 'err'>('');
  const [moodleState, setMoodleState] = useState<'' | 'busy' | 'ok' | 'link' | 'down'>('');

  async function open(u: AuthUser) {
    if (opening.current) return; // StrictMode / dublu-click: o singură deschidere
    opening.current = true;
    try {
      const s = new Store(await deviceKey(u.id), u.id, (e) => {
        // Altă fereastră a salvat: oprim lucrul aici, ca nimic scris de acum să nu se piardă pe tăcute.
        if (e instanceof StaleError) { store.current = null; setAdding(false); setPanel(''); setPhase('stale'); return; }
        toastAnywhere({ text: 'Nu am putut salva. Reîncerc…', actLabel: 'Acum', act: () => void s.flush(), ms: 8000 });
      });
      const loaded = await s.load();
      let d = loaded;
      if (s.isNew && !auth.remote) { const seed = await devSeed(); if (seed.length) d = { ...d, tasks: seed }; }
      if (!d.settings.name) d = { ...d, settings: { ...d.settings, name: u.username } };
      // Notificările pot fi oprite din telefon: arătăm starea reală, nu cea ținută minte.
      if (d.kai.push && pushOnServer() && (await within(subscription(), 1500)) === null) d = { ...d, kai: { ...d.kai, push: false } };
      store.current = s;
      saved.current = { ...loaded, tasks: d.tasks === loaded.tasks ? loaded.tasks : EMPTY.tasks, settings: d.settings === loaded.settings ? loaded.settings : EMPTY.settings, kai: d.kai === loaded.kai ? loaded.kai : EMPTY.kai }; // salvează doar ce s-a schimbat
      setUser(u); setData(d); setTheme(d.settings.theme); setFocus(loadFocus(d.tasks)); setPhase('open');
      void requestPersistence();
    } catch (e) {
      setUser(u);
      setPhase(e instanceof IntegrityError ? 'error' : 'auth');
    } finally { opening.current = false; }
  }

  useEffect(() => {
    const off = auth.onRecovery(() => { setRecovery(true); setPhase('auth'); });
    void auth.current().then((u) => {
      if (tookOtherAccount()) toastAnywhere({ text: 'Ai ales alt cont Google. Intră din nou în contul tău.', ms: 10000 });
      return u && !auth.isRecovering() ? open(u) : setPhase('auth');
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persistență: efectele (nu updater-ele) salvează, deci StrictMode nu dublează scrieri.
  // useLayoutEffect: după flushSync din sincronizare, datele îmbinate sunt deja în coada de salvare.
  useLayoutEffect(() => {
    live.current = data;
    const s = store.current;
    if (!s || phase !== 'open') return;
    for (const k of KEYS) if (data[k] !== saved.current[k]) s.save(k, data[k]);
    saved.current = data;
  }, [data, phase]);

  /** O rundă de sincronizare. Întoarce true dacă tot ce e aici a ajuns și pe server. */
  const sync = useCallback(async (): Promise<boolean> => {
    const s = store.current, docs = s ? auth.docsFor?.(s.uid) : undefined;
    if (!s || !docs) return false;
    if (syncing.current) { again.current = true; return false; }
    syncing.current = true;
    let ok = false;
    try {
      do {
        again.current = false;
        setSyncState('busy');
        await syncOnce(docs, {
          get: () => live.current,
          apply: (f, st) => {
            flushSync(() => setData(f));
            synced.current = live.current;
            s.saveSync(st);
          },
        }, s.sync, () => store.current === s);
      } while (again.current && store.current === s);
      ok = store.current === s;
      if (ok) { setSyncState('ok'); setTheme(live.current.settings.theme); }
    } catch { if (store.current === s) setSyncState('err'); } finally { syncing.current = false; }
    if (store.current && store.current !== s) window.dispatchEvent(new Event('kairos-sync')); // între timp s-a deschis alt cont
    return ok;
  }, []);

  /** Aduce termenele de pe online.ase.ro. */
  const refreshMoodle = useCallback(async (): Promise<'' | 'ok' | 'link' | 'down'> => {
    const s = store.current, { url } = live.current.moodle;
    if (!s || !auth.remote || !url) return '';
    setMoodleState('busy');
    let st: 'ok' | 'link' | 'down' = 'down';
    try {
      const r = await auth.invoke<{ ics?: string; error?: string }>('moodle', { url });
      const events = r.ics ? parseMoodle(r.ics) : null;
      if (store.current !== s || live.current.moodle.url !== url) return '';
      if (events) {
        st = 'ok';
        setData((d) => {
          const x = importMoodle(d.tasks, d.moodle.seen, events, Date.now());
          return x.tasks === d.tasks && x.seen === d.moodle.seen ? d : { ...d, tasks: x.tasks, moodle: { ...d.moodle, seen: x.seen } };
        });
      } else if (r.error === 'link') st = 'link';
    } catch { /* fără net: rămâne „down” */ }
    if (store.current === s) setMoodleState(st);
    return st;
  }, []);

  // Sincronizăm la deschidere, la revenirea în aplicație sau pe net, din minut în minut și la 2 s după o modificare.
  useEffect(() => {
    if (phase !== 'open' || !auth.docsFor || !accepted) return;
    let lastMoodle = 0;
    const run = async () => {
      if (document.hidden) return;
      await sync();
      if (Date.now() - lastMoodle > 30 * 60000) { lastMoodle = Date.now(); if ((await refreshMoodle()) === 'link') toastAnywhere({ text: 'Linkul de la ASE a expirat. Pune altul din Cont.', ms: 10000 }); }
    };
    // La ieșire trimitem ce a rămas: o bifă făcută chiar înainte să închizi telefonul ajunge și pe PC.
    const go = () => { if (document.hidden) { if (live.current !== synced.current) void sync(); } else void run(); };
    go();
    const t = setInterval(go, 60000);
    document.addEventListener('visibilitychange', go);
    window.addEventListener('online', go);
    window.addEventListener('kairos-sync', go);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go); window.removeEventListener('online', go); window.removeEventListener('kairos-sync', go); };
  }, [phase, accepted, sync, refreshMoodle]);
  useEffect(() => {
    if (phase !== 'open' || !auth.docsFor || !accepted || data === synced.current) return;
    const t = setTimeout(() => void sync(), 2000);
    return () => clearTimeout(t);
  }, [phase, accepted, data, sync]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('kairos.theme', theme); // datele sunt criptate și se deschid după prima imagine; tema trebuie știută dinainte
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#F3F3EF' : '#0C0D11');
  }, [theme]);

  useEffect(() => {
    focusRef.current = focus;
    if (phase !== 'open') return;
    if (focus.running || focus.acc) localStorage.setItem(FOCUS_KEY, JSON.stringify({ ...focus, taskTitle: undefined })); else localStorage.removeItem(FOCUS_KEY);
  }, [focus, phase]);
  useEffect(() => { clearUndo(); }, [tab]);

  /** `leaving`: ai apăsat tu „Ieși din cont”, deci nici notificările nu mai vin aici. */
  const lock = useCallback(async (signOut = false, leaving = false) => {
    // Nu închidem cu modificări nescrise: dacă salvarea eșuează, rămânem în aplicație și spunem asta.
    const s = store.current;
    // Excepție: dacă altă fereastră a salvat deja, ce era aici e pierdut oricum, iar ieșirea cerută trebuie să se întâmple.
    if (s && !(await s.flush()) && !(signOut && s.isStale)) { if (!s.isStale) toastAnywhere({ text: 'Încă nu am putut salva. Nu închid ca să nu pierzi date.', ms: 8000 }); return; }
    store.current = null;
    saved.current = EMPTY;
    setData(EMPTY); if (signOut) setFocus(FOCUS0); setAdding(false); setPanel(''); setTermsSkip(''); setTab('azi'); setUser(null); setCover(false);
    if (signOut) { setPhase('loading'); localStorage.removeItem(FOCUS_KEY); await within(auth.signOut(leaving ? dropPush() : undefined), 6000); }
    setPhase('auth');
  }, []);

  // Salvare imediată la ieșire, ecran de confidențialitate în app switcher, blocare după 5 min în fundal
  // sau 15 min de inactivitate (doar dacă „Ține-mă minte” e oprit, sesiunea oricum dispare la închidere).
  useEffect(() => {
    if (phase !== 'open') return;
    const onVis = () => {
      const remembered = localStorage.getItem('kairos.remember') === '1';
      if (document.hidden) {
        void store.current?.flush();
        setCover(true);
        hiddenAt.current = Date.now();
        if (!remembered) hideTimer.current = setTimeout(() => void lock(true), Math.max(0, focusEnd(focusRef.current) - Date.now()) + HIDDEN_LOCK_MS); // o rundă de focus nu se întrerupe
      } else {
        clearTimeout(hideTimer.current);
        // iOS îngheață timerele în fundal: verificăm la revenire cât timp a trecut de fapt.
        if (!remembered && hiddenAt.current && Date.now() - Math.max(hiddenAt.current, focusEnd(focusRef.current)) > HIDDEN_LOCK_MS) { void lock(true); return; }
        setCover(false);
      }
    };
    lastActive.current = Date.now();
    const onHide = () => { void store.current?.flush(); };
    const touch = () => { lastActive.current = Date.now(); };
    const idle = setInterval(() => { if (localStorage.getItem('kairos.remember') !== '1' && Date.now() - Math.max(lastActive.current, focusEnd(focusRef.current)) > IDLE_LOCK_MS) void lock(true); }, 60000);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pointerdown', touch);
    window.addEventListener('keydown', touch, true); // în captură: ferestrele opresc tastele
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('keydown', touch, true);
      clearInterval(idle); clearTimeout(hideTimer.current); setCover(false);
    };
  }, [phase, lock]);

  // Un singur tab scrie: dacă aplicația se deschide în alt tab, acesta se blochează.
  useEffect(() => {
    if (phase !== 'open' || typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('kairos');
    const me = crypto.randomUUID();
    ch.postMessage(me);
    ch.onmessage = (e) => { if (e.data !== me) void lock(); };
    return () => ch.close();
  }, [phase, lock]);

  // Remindere în aplicație: dacă e deschisă la ora unei sesiuni, Kai te anunță (și cu notificare, dacă ai permis).
  const kaiRef = useRef(data.kai);
  useEffect(() => { kaiRef.current = data.kai; }, [data.kai]);
  useEffect(() => {
    if (phase !== 'open') return;
    let last = Date.now(), missed: string[] = [];
    const list = (n: string[]) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} și ${n.at(-1)}` : n[0]);
    // Ce a căzut cât aplicația era ascunsă și fără notificări îți spune Kai la întoarcere.
    const back = () => { if (!document.hidden && missed.length) { window.dispatchEvent(new CustomEvent('kai-remind', { detail: `Te așteaptă ${list([...new Set(missed)])}` })); missed = []; } };
    document.addEventListener('visibilitychange', back);
    const t = setInterval(() => {
      const now = Date.now();
      // doar ce a căzut între două verificări și nu e mai vechi de 10 min (iOS îngheață aplicația în fundal)
      const due = kaiRef.current.skills.filter((s) => { const r = nextReminder(s, last); return !!r && r <= now && now - r < 10 * 60000; }).map((s) => s.name);
      if (due.length) {
        // Mai multe la aceeași oră: un singur mesaj, cu toate.
        const msg = `E timpul pentru ${list(due)}`;
        const { push } = kaiRef.current;
        if (!document.hidden) window.dispatchEvent(new CustomEvent('kai-remind', { detail: msg }));
        else if (push && pushOnServer()) { /* serverul trimite deja notificarea */ } else if (push && 'Notification' in window && Notification.permission === 'granted') {
          void navigator.serviceWorker?.ready.then((reg) => reg.showNotification('Kai', { body: 'E timpul pentru sesiunea de azi.', /* pe ecranul blocat nu apare ce înveți */ tag: 'kai', data: { url: '/?tab=es' } }));
        } else missed.push(...due);
      }
      last = now;
    }, 30000);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, [phase]);

  // Citatul zilei de la Kai (cercetat pe net, verificat); offline rămâne lista verificată din aplicație.
  useEffect(() => {
    if (phase !== 'open' || !auth.remote || !accepted) return;
    const day = today;
    if (kaiRef.current.quote?.day === day) return;
    let cancelled = false;
    auth.invoke<{ text: string; author: string; source: string }>('kai', { mode: 'quote', date: day, avoid: QUOTES.slice(0, 10).map((q) => q.author).join(', ') })
      .then((q) => { if (!cancelled && q?.text && q.author) setData((d) => ({ ...d, kai: { ...d.kai, quote: { day, q: { text: String(q.text).slice(0, 300), author: String(q.author).slice(0, 80), source: String(q.source ?? '').slice(0, 120) } } } })); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [phase, accepted, today]);

  // Programul de push de pe server urmează automat orele/zilele alese (fără numele abilităților).
  const pushSched = JSON.stringify(data.kai.skills.map((s) => ({ days: s.days, time: s.time })));
  useEffect(() => {
    if (phase !== 'open' || !data.kai.push || !auth.remote || !import.meta.env.VITE_VAPID_PUBLIC) return;
    const t = setTimeout(() => {
      void subscription().then((sub) => sub && auth.savePush(sub.toJSON(), JSON.parse(pushSched))).catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [phase, data.kai.push, pushSched]);

  /**
   * Ieși și șterge tot de pe acest dispozitiv. Cu cont online trimitem întâi ce nu a ajuns pe server; dacă nu se poate,
   * spunem asta, iar încă o apăsare în 30 de secunde șterge oricum. Restul rețelei nu poate bloca ștergerea.
   */
  const wipeAnyway = useRef({ uid: '', until: 0 });
  async function wipe(gone = false): Promise<boolean> {
    const u = user, s = store.current;
    if (!u || !s) return false;
    const anyway = wipeAnyway.current.uid === u.id && Date.now() < wipeAnyway.current.until;
    if (auth.docsFor && !gone) {
      again.current = false;
      if (live.current !== synced.current || syncing.current) toastAnywhere({ text: 'Trimit ultimele modificări în cont…', ms: 8000 });
      const until = Date.now() + 8000;
      let sent = false;
      while (!sent && Date.now() < until && store.current === s) { sent = (await Promise.race([sync(), new Promise<false>((r) => { setTimeout(() => r(false), 8000); })])) || false; if (!sent) await new Promise((r) => { setTimeout(r, 500); }); }
      if (!sent && !anyway) { wipeAnyway.current = { uid: u.id, until: Date.now() + 30000 }; toastAnywhere({ text: 'Ultimele modificări nu au ajuns în cont. Verifică netul sau apasă din nou ca să ștergi oricum.', ms: 10000 }); return false; }
    }
    wipeAnyway.current = { uid: '', until: 0 };
    try { await s.erase(u.id); } catch { toastAnywhere({ text: 'Nu am putut șterge datele. Închide celelalte ferestre și mai încearcă.', ms: 8000 }); return false; }
    store.current = null;
    saved.current = EMPTY; setData(EMPTY); setFocus(FOCUS0); setUser(null); setPanel(''); setTermsSkip(''); setTab('azi'); setCover(false); setPhase('loading');
    await within(auth.signOut(dropPush()), 6000);
    await eraseLocalTraces(u.username);
    setPhase('auth');
    return true;
  }

  /** Întoarce mesajul de eroare sau '' dacă a mers. */
  async function deleteAccount(password: string): Promise<string> {
    // A doua încercare, după ce contul online a dispărut deja, șterge doar ce a rămas aici.
    if (serverGone.current !== user?.id) try { await auth.deleteAccount(password); serverGone.current = user?.id ?? ''; } catch (e) {
      const code = e instanceof AuthError ? e.code : '';
      return code === 'BAD_LOGIN' ? 'Parola nu e bună.' : code === 'RATE' ? 'Prea multe încercări. Așteaptă puțin.' : code === 'REAUTH' ? 'Ieși din cont, intră din nou cu Google, apoi șterge-l.' : 'Contul nu a fost șters. Verifică netul și mai încearcă.';
    }
    return (await wipe(true)) ? '' : 'Contul online e șters, dar datele de aici nu. Închide celelalte ferestre și apasă din nou.';
  }

  /** Din „Datele par modificate”: renunți la copia de aici și pornești curat. */
  async function startFresh() {
    const u = user;
    if (!u) return;
    setFresh(false); setPhase('loading');
    try { await Store.reset(u.id); await open(u); } catch { setPhase('error'); }
  }

  const setKai = useCallback((f: (k: KaiData) => KaiData) => setData((d) => ({ ...d, kai: f(d.kai) })), []);
  const setLearn = useCallback((f: (l: LearnState) => LearnState) => setData((d) => ({ ...d, learn: f(d.learn) })), []);
  const setMoney = useCallback((f: (m: Money) => Money) => setData((d) => ({ ...d, money: f(d.money) })), []);
  const setFood = useCallback((f: (x: Food) => Food) => setData((d) => ({ ...d, food: f(d.food) })), []);
  const openLearn = useCallback(() => setTab('es'), []);
  const setTasks = useCallback((f: (t: Task[]) => Task[]) => setData((d) => ({ ...d, tasks: f(d.tasks) })), []);
  const toggleTheme = useCallback(() => {
    setData((d) => ({ ...d, settings: { ...d.settings, theme: d.settings.theme === 'light' ? 'dark' : 'light' } }));
    setTheme((t) => (t === 'light' ? 'dark' : 'light'));
  }, []);

  // Pe PC: N adaugă, 1–5 schimbă ecranul. Nu și cât scrii sau cât e deschisă o fereastră.
  useEffect(() => {
    if (phase !== 'open' || !keysOn) return;
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as Element).closest?.('input, textarea, select, [contenteditable]') || document.getElementById('root')?.hasAttribute('inert')) return;
      if (e.key.toLowerCase() === 'n') { e.preventDefault(); setAdding(true); return; }
      const t = TABS[Number(e.key) - 1];
      if (t && e.key !== ' ') { clearUndo(); setTab(t[0]); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [phase, keysOn]);

  useEffect(() => { document.body.classList.toggle('app-open', phase === 'open'); }, [phase]); // pe PC, mesajele stau centrate lângă meniu

  let body: React.ReactNode;
  if (phase === 'loading') body = <div className="page" aria-busy="true" style={{ alignItems: 'center', justifyContent: 'center', minHeight: '100dvh' }}><Kai mood="calm" size={72} /></div>;
  else if (phase === 'error') body = (
    <main className="page" style={{ minHeight: '100dvh', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
      <Kai mood="worried" size={96} />
      <h1 className="h2">Datele par modificate</h1>
      <p className="sub" style={{ margin: 0 }}>Nu le deschid, ca să nu lucrezi pe o copie alterată.</p>
      <button type="button" className="btn press" style={{ alignSelf: 'stretch' }} onClick={() => void within(auth.signOut(), 6000).then(() => { setUser(null); setPhase('auth'); })}>Ieși din cont</button>
      <button type="button" className="link-btn" style={{ color: 'var(--bad)' }} onClick={() => setFresh(true)}>Șterge și ia-o de la capăt</button>
      {fresh && <ConfirmSheet title="O iei de la capăt?" text="Tot ce era salvat pe acest dispozitiv se pierde. Contul rămâne." yes="Șterge datele" onYes={() => void startFresh()} onClose={() => setFresh(false)} />}
    </main>
  );
  else if (phase === 'stale') body = (
    <main className="page" style={{ minHeight: '100dvh', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
      <Kai mood="calm" size={96} />
      <h1 className="h2">Ai continuat în altă fereastră</h1>
      <p className="sub" style={{ margin: 0 }}>Ultima modificare de aici nu s-a salvat.</p>
      <button type="button" className="btn press" style={{ alignSelf: 'stretch' }} onClick={() => location.reload()}>Reîncarcă</button>
      <button type="button" className="link-btn" onClick={() => void lock(true, true)}>Ieși din cont</button>
    </main>
  );
  else if (phase === 'auth' || !user) body = <AuthScreen recovery={recovery} onAuthed={(u) => void open(u)} onRecovered={() => { setRecovery(false); void auth.current().then((u) => (u ? open(u) : setPhase('auth'))); }} />;
  else {
    const idx = TABS.findIndex((t) => t[0] === tab);
    const moodle = auth.remote ? { url: data.moodle.url, state: moodleState, save: async (url: string) => { flushSync(() => setData((d) => ({ ...d, moodle: { url, seen: url ? d.moodle.seen : [] } }))); return url ? refreshMoodle() : '' as const; } } : undefined;
    body = (
      <div className="app">
        <nav className="tabbar" aria-label="Navigare">
          <div className="brand only-d" aria-hidden="true"><Kai mood="calm" size={36} />Kairos</div>
          <button type="button" className="btn side-add only-d press" aria-keyshortcuts={keysOn ? 'N' : undefined} onClick={() => setAdding(true)}><Icon d={I.plus} size={18} sw={2.8} />Adaugă{keysOn && <kbd aria-hidden="true">N</kbd>}</button>
          <div className="tabs" style={{ ['--idx' as string]: idx }}>
          <span className="tab-ind" aria-hidden="true" />
          {TABS.map(([k, label, icon], n) => (
            <button key={k} type="button" className="tab press" aria-current={tab === k ? 'page' : undefined} aria-keyshortcuts={keysOn ? String(n + 1) : undefined} onClick={() => setTab(k)}>
              <Icon d={icon} size={23} sw={2.1} /><span>{label}</span>{keysOn && <kbd className="only-d" aria-hidden="true">{n + 1}</kbd>}
            </button>
          ))}
          </div>
          <button type="button" className="side-user only-d press" aria-label={data.settings.name ? `${data.settings.name}, cont` : 'Cont'} onClick={() => setPanel('account')}><Icon d={I.user} /><span>{data.settings.name || 'Cont'}</span></button>
        </nav>
        <Boundary key={tab}>
        {tab === 'azi' && <Azi tasks={data.tasks} name={data.settings.name} setTasks={setTasks}
          quote={data.kai.quote?.day === today ? data.kai.quote.q : quoteOfDay(noonOf(today))}
          onAdd={() => setAdding(true)} onAccount={() => setPanel('account')} onAse={() => setPanel('ase')} canLink={!!moodle && !moodle.url}
          startFocus={(t) => {
            if (focus.running && focus.taskId !== t.id) { setTab('focus'); return; } // nu înlocuim o sesiune pornită
            setFocus({ ...FOCUS0, len: t.est <= 30 ? 30 : 45, prevLen: t.est <= 30 ? 30 : 45, taskId: t.id, taskTitle: t.title, running: true, startAt: Date.now() }); setTab('focus');
          }} />}
        {tab === 'focus' && <Focus f={focus} setF={setFocus} onFinish={(id) => { if (id) { const at = Date.now(); setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: at } : t))); } setTab('azi'); }} />}
        {tab === 'cal' && <Calendar tasks={data.tasks} setTasks={setTasks} onDay={setCalDay} />}
        {tab === 'es' && <Invata kai={data.kai} setKai={setKai} learn={data.learn} setLearn={setLearn} />}
        {tab === 'life' && <Viata money={data.money} setMoney={setMoney} food={data.food} setFood={setFood} />}
        </Boundary>
        {tab === 'cal' && <button type="button" className="fab press" aria-label="Adaugă" onClick={() => setAdding(true)}><Icon d={I.plus} size={26} sw={2.8} /></button>}
        {auth.remote && user && user.terms !== TERMS && termsSkip !== 'offline' && (!user.terms || !termsSkip) && panel !== 'account' && <TermsGate onAccount={() => setPanel('account')} first={!user.terms} onLater={() => setTermsSkip('later')} onOffline={() => setTermsSkip('offline')} onDone={() => setUser((u) => (u && u.id === user.id ? { ...u, terms: TERMS } : u))} onLeave={() => void lock(true, true)} />}
        {panel === 'account' && <AccountSheet name={data.settings.name} theme={theme} toggleTheme={toggleTheme} keysOn={keysOn} toggleKeys={() => { localStorage.setItem('kairos.keys', keysOn ? 'off' : 'on'); setKeysOn(!keysOn); }}
          onExport={() => void exportData({ username: user?.username, email: user?.email }, data).then((ok) => { if (!ok) toastAnywhere({ text: 'Nu am putut crea fișierul. Mai încearcă.' }); })} moodle={moodle} syncState={syncState} onSync={() => { void sync(); void refreshMoodle(); }}
          onSignOut={() => { setPanel(''); void lock(true, true); }} onWipe={() => { setPanel(''); void wipe(); }} askPassword={auth.hasPassword()} onDelete={auth.remote ? deleteAccount : undefined} onClose={() => setPanel('')} />}
        {panel === 'ase' && moodle && <MoodleSheet m={moodle} onClose={() => setPanel('')} />}
        {adding && <QuickAdd day={tab === 'cal' ? calDay : null} onClose={() => setAdding(false)} onAdd={(t) => { setTasks((ts) => [...ts, t]); setAdding(false); }} />}
      </div>
    );
  }

  return (
    <ToastProvider bottom={adding ? 110 : phase === 'open' && tab === 'cal' ? 168 : 98}>
      <UpdatePrompt />
      <RemindToast onOpen={openLearn} />
      {theme === 'light' && <div className="status-scrim" aria-hidden="true" />}
      {body}
      {cover && phase === 'open' && <div className="privacy" aria-hidden="true"><Kai mood="sleepy" size={96} /></div>}
    </ToastProvider>
  );
}
