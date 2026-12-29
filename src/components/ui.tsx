import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Ceas local: doar componenta care are nevoie de timp se re-randează, nu toată aplicația. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const up = () => setNow(Date.now());
    const t = setInterval(up, ms);
    document.addEventListener('visibilitychange', up); // iOS oprește ceasul în fundal
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', up); };
  }, [ms]);
  return now;
}

/** Cifre care se rostogolesc ca un contor mecanic. Doar cifrele se animă; restul caracterelor rămân. */
export function Odometer({ text, label }: { text: string; label?: string }) {
  return (
    <span role={label ? 'img' : undefined} aria-label={label} style={{ display: 'inline-flex', alignItems: 'baseline' }}>
      {text.split('').map((ch, i) => /\d/.test(ch) ? (
        <span key={i} className="odo" aria-hidden="true">
          <span className="odo-col" style={{ transform: `translateY(-${Number(ch) * 10}%)` }}>
            {'0123456789'.split('').map((d) => <span key={d}>{d}</span>)}
          </span>
        </span>
      ) : <span key={i} aria-hidden="true">{ch}</span>)}
    </span>
  );
}

/** Căsuța de bifat, aceeași peste tot. */
export function Tick({ on, size = 24, radius = '50%', color }: { on: boolean; size?: number; radius?: number | string; color?: string }) {
  return (
    <span aria-hidden="true" className={`tick${on ? ' on' : ''}`} style={{ ['--tc' as string]: color, width: size, height: size, borderRadius: radius }}>
      <Icon d={I.check} size={Math.round(size * 0.6)} sw={3.4} />
    </span>
  );
}

/** Un număr care urcă de la 0, o singură dată. */
export function CountUp({ to, ms = 700, unit = '' }: { to: number; ms?: number; unit?: string }) {
  const [v, setV] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? to : 0));
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t0 = performance.now() + 300; let id = 0; // pornește când cardul e deja pe ecran
    const step = (t: number) => { const p = Math.min(1, Math.max(0, (t - t0) / ms)); setV(Math.round(to * (1 - (1 - p) ** 3))); if (p < 1) id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [to, ms]);
  return <>{v}{unit}</>;
}

export function Ring({ r, stroke = 5, p, color, size }: { r: number; stroke?: number; p: number; color: string; size: number }) {
  const c = 2 * Math.PI * r;
  const cx = size / 2;
  return (
    <>
      <circle cx={cx} cy={cx} r={r} style={{ fill: 'none', strokeWidth: stroke, stroke: `color-mix(in srgb, ${color} 20%, transparent)` }} />
      {p > 0 && <circle className="ring-v draw" cx={cx} cy={cx} r={r}
        style={{ ['--c' as string]: c.toFixed(1), fill: 'none', strokeWidth: stroke, strokeLinecap: 'round', stroke: color, strokeDasharray: c.toFixed(1), strokeDashoffset: (c * (1 - Math.max(0.001, Math.min(1, p)))).toFixed(1) }} />}
    </>
  );
}

// ---- Toast cu „Anulează”
interface ToastMsg { text: string; actLabel?: string; act?: () => void; ms?: number; key: number; /** Așteaptă după un „Anulează” aflat pe ecran. */ wait?: boolean }
const ToastCtx = createContext<(t: Omit<ToastMsg, 'key'>) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

/** Pentru cod din afara arborelui (ex. erorile de salvare din App): același toast. */
let globalToast: (t: Omit<ToastMsg, 'key'>) => void = () => {};
export const toastAnywhere = (t: Omit<ToastMsg, 'key'>) => globalToast(t);

/** La schimbarea ecranului, „Anulează” pentru ceva ce nu mai vezi doar încurcă. */
let globalClear: () => void = () => {};
export const clearUndo = () => globalClear();

/** Un mesaj cu acțiune e mereu despre ultimul lucru făcut, deci îl înlocuiește pe cel vechi. Cele informative așteaptă în spate. */
export function ToastProvider({ children, bottom }: { children: ReactNode; bottom: number }) {
  const [q, setQ] = useState<ToastMsg[]>([]);
  const t = q[0] ?? null;
  const timer = useRef<number>(0);
  const show = useCallback((m: Omit<ToastMsg, 'key'>) => {
    setQ((cur) => {
      const item = { ...m, key: Date.now() + Math.random() };
      if (!cur.length) return [item];
      if ((m.act && !(m.wait && cur[0].act)) || !cur[0].act) return [item, ...cur.filter((x) => x.wait && !m.wait)]; // altfel „Anulează” ar putea lovi elementul greșit
      return [cur[0], ...cur.slice(1).filter((x) => x.text !== m.text), item].slice(0, 3);
    });
  }, []);
  useEffect(() => {
    globalToast = show;
    globalClear = () => setQ((cur) => cur.filter((x) => x.actLabel !== 'Anulează'));
    return () => { globalToast = () => {}; globalClear = () => {}; };
  }, [show]);
  useEffect(() => {
    if (!t) return;
    timer.current = window.setTimeout(() => setQ((cur) => cur.slice(1)), t.ms ?? 4500);
    return () => clearTimeout(timer.current);
  }, [t]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {/* regiunea live rămâne montată, ca cititoarele de ecran să anunțe fiecare mesaj */}
      <div role="status" aria-live="polite" className="sr-only">{t?.text ?? ''}</div>
      {/* în body, nu în #root: rămâne apăsabil și când o foaie face restul aplicației inert */}
      {t && createPortal(
        <div key={t.key} className="toast toast-in" style={{ ['--b' as string]: `${bottom}px` }}>
          <span aria-hidden="true">{t.text}</span>
          {t.act && <button type="button" className="press" onClick={() => { t.act?.(); setQ((cur) => cur.slice(1)); }}>{t.actLabel}</button>}
        </div>,
        document.body,
      )}
    </ToastCtx.Provider>
  );
}

// ---- Foaie de jos (dialog modal): portal în body, restul aplicației devine `inert` (nefocusabil, ascuns
// pentru cititoare), Tab rămâne în dialog, Escape închide, focusul revine (sau pe butonul +).
/** Același prag ca în base.css. Pe PC foaia e o fereastră centrată, nu se trage. */
const DESK = '(min-width: 900px) and (min-height: 500px)';
const sheetStack: HTMLElement[] = [];
/** `guard` întors false oprește închiderea (ex. ceri confirmare înainte). */
export function Sheet({ title, onClose, children, labelId, guard, wide, noClose }: { wide?: boolean; /** Cere un răspuns: fără X, Escape sau tras în jos. */ noClose?: boolean; guard?: () => boolean; title: string; onClose: () => void; children: ReactNode; labelId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const closeT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(closeT.current), []);
  // Foaia coboară înainte să dispară (la „reduce motion” dispare direct).
  const close = () => {
    if (closing || noClose || (guard && !guard())) return;
    finish();
  };
  const finish = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { onClose(); return; }
    setClosing(true);
    closeT.current = setTimeout(onClose, 200);
  };
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const root = document.getElementById('root');
    const me = ref.current!.parentElement as HTMLElement; // .overlay
    sheetStack.forEach((o) => o.setAttribute('inert', '')); // foaia de dedesubt devine și ea inertă
    sheetStack.push(me);
    root?.setAttribute('inert', '');
    document.body.classList.add('locked-scroll');
    // Doar un câmp de text primește focus direct; altfel focusul merge pe foaie, ca titlul să fie citit primul.
    if (!ref.current?.contains(document.activeElement)) (ref.current?.querySelector<HTMLElement>('input:not([type]), input[type="text"]') ?? ref.current)?.focus();
    return () => {
      sheetStack.splice(sheetStack.indexOf(me), 1);
      const top = sheetStack[sheetStack.length - 1];
      top?.removeAttribute('inert');
      if (!top) { root?.removeAttribute('inert'); document.body.classList.remove('locked-scroll'); }
      const target = prev && prev.isConnected ? prev : [...document.querySelectorAll<HTMLElement>('.fab, .side-add, .tab[aria-current]')].find((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed' && getComputedStyle(e).display !== 'none');
      target?.focus?.();
    };
  }, []);
  const trap = (e: React.KeyboardEvent) => {
    e.stopPropagation(); // evenimentele trec prin portaluri: Escape închide doar foaia de sus
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab' || !ref.current) return;
    const f = [...ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea')].filter((x) => !x.hasAttribute('disabled'));
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  // Trasă în jos de mâner peste 90 px, foaia se închide; altfel revine la loc.
  const from = useRef<number | null>(null);
  const move = (y: number, back = false) => { const s = ref.current?.style; if (s) { s.transition = back ? 'transform .25s var(--ease)' : 'none'; s.transform = y ? `translateY(${y}px)` : ''; } };
  const drag = {
    onPointerDown: (e: React.PointerEvent) => { if ((e.target as Element).closest('button') || noClose || matchMedia(DESK).matches) return; from.current = e.clientY; e.currentTarget.setPointerCapture?.(e.pointerId); },
    onPointerMove: (e: React.PointerEvent) => { if (from.current !== null) move(Math.max(0, e.clientY - from.current)); },
    onPointerUp: (e: React.PointerEvent) => { if (from.current === null) return; const far = e.clientY - from.current > 90; from.current = null; if (far && (!guard || guard())) finish(); else move(0, true); },
    onPointerCancel: () => { from.current = null; move(0, true); },
  };
  return createPortal(
    <div className={`overlay${closing ? ' closing' : ''}`} onKeyDown={trap}>
      <div aria-hidden="true" onClick={close} style={{ position: 'absolute', inset: 0 }} />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={labelId} className={`sheet sheet-in${wide ? ' wide' : ''}`}>
        <div className="grab" {...drag} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2 id={labelId} className="h2" style={{ minWidth: 0 }}>{title}</h2>
          {!noClose && <button type="button" data-close className="icon-btn press" aria-label="Închide" onClick={close} style={{ flex: 'none' }}><Icon d={I.x} /></button>}
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Confirmare în stilul aplicației, în locul ferestrei native confirm(). */
export function ConfirmSheet({ title, text, yes, onYes, onClose }: { title: string; text?: string; yes: string; onYes: () => void; onClose: () => void }) {
  return (
    <Sheet title={title} labelId="cf-t" onClose={onClose}>
      {text && <p className="sub" style={{ margin: 0, fontSize: 15 }}>{text}</p>}
      <button type="button" className="btn press" onClick={onClose}>Renunță</button>
      <button type="button" className="btn danger press" onClick={onYes}>{yes}</button>
    </Sheet>
  );
}

/** Legăturile legale, aceleași peste tot. Se deschid separat, ca să nu pierzi ce ai pe ecran. */
export function Legal() {
  return (
    <nav aria-label="Informații legale" className="legal sub">
      {[['termeni', 'Termeni'], ['confidentialitate', 'Confidențialitate'], ['cookies', 'Cookies']].map(([h, l]) => <a key={h} href={`/${h}.html`} target="_blank" rel="noopener">{l}</a>)}
    </nav>
  );
}

export function Checkbox({ value, onChange, children }: { value: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="press" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 15, cursor: 'pointer' }}>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
      <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 7, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all .2s', border: `2px solid ${value ? 'var(--kai)' : 'var(--mu)'}`, background: value ? 'var(--kai)' : 'transparent', color: '#1B1405' }}>
        {value && <Icon d={I.check} size={14} sw={3.4} />}
      </span>
      {children}
    </label>
  );
}

export const I = {
  x: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  play: 'M7 4.5v15l13-7.5z',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  ext: 'M7 17 17 7M9 7h8v8',
  sun: 'M12 7.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  home: 'M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19zM10 20.5v-5h4v5',
  cal: 'M7 5h10a3.5 3.5 0 0 1 3.5 3.5v8.5a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V8.5A3.5 3.5 0 0 1 7 5zM3.5 10h17M8 3v4M16 3v4',
  focus: 'M12 5a8 8 0 1 1 0 16a8 8 0 1 1 0-16zM12 9v4l2.5 2M9.5 2.5h5',
  learn: 'M4 19.5V6a2 2 0 0 1 2-2h12v14H6a2 2 0 0 0-2 2zM8 8h6M8 11.5h4',
  life: 'M12 20.5c-4.6-2.7-8-6.1-8-10.2A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 8 2.3c0 4.1-3.4 7.5-8 10.2zM12 8c0-2 1-3.5 3-4.5',
  back: 'M15 5l-7 7 7 7',
  user: 'M12 4a4 4 0 1 1 0 8 4 4 0 1 1 0-8zM4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 1 0 6 3 3 0 1 1 0-6z',
  eyeOff: 'M3 3l18 18M10.6 5.6c.5-.1.9-.1 1.4-.1 6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.9 3.7M6.6 6.6A17 17 0 0 0 2.5 12S6 18.5 12 18.5c1.8 0 3.3-.5 4.6-1.3M9.9 9.9a3 3 0 0 0 4.2 4.2',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  cam: 'M4 8h3l1.8-2.5h6.4L17 8h3v11H4zM12 10a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 1 1 0-6.8z',
  img: 'M4 5h16v14H4zM4 16l4.5-4.5 4 4 2.5-2.5 5 5M15.5 9h.01',
  send: 'M5 12h14M13 6l6 6-6 6',
  minus: 'M5 12h14',
  sound: 'M4 10v4h3.5L12 18V6L7.5 10zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  flame: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z',
};

export function Icon({ d, size = 20, fill = false, sw = 2.2 }: { d: string; size?: number; fill?: boolean; sw?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
