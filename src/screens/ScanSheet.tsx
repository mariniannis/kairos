import { useEffect, useRef, useState } from 'react';
import { Kai } from '../components/Kai';
import { Icon, I, Sheet } from '../components/ui';
import { auth, AuthError } from '../lib/auth';
import { shrinkPhoto } from '../lib/photo';
import { itemKcal, itemName, nut, parseFood, sanitizeScan, slotFor, SLOTS, type MealItem, type Slot } from '../domain/nutrition';

export function SlotPicker({ value, onChange }: { value: Slot; onChange: (s: Slot) => void }) {
  return (
    <div role="group" aria-label="Masa" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
      {SLOTS.map(([s, l]) => <button key={s} type="button" className="chip press" aria-pressed={value === s} style={{ padding: 0, justifyContent: 'center' }} onClick={() => onChange(s)}>{l}</button>)}
    </div>
  );
}

const step = (g: number) => (g < 30 ? 5 : g < 150 ? 10 : 25);

/** Alimentele unei mese, cu gramaj ajustabil. */
export function ItemsEditor({ items, onChange, hide }: { items: MealItem[]; onChange: (i: MealItem[]) => void; hide: boolean }) {
  const set = (k: number, g: number) => onChange(items.map((it, i) => (i === k ? { ...it, g: Math.max(5, Math.min(2000, g)) } : it)));
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
      {items.map((it, k) => {
        const n = itemName(it);
        return (
          <li key={k} style={{ display: 'flex', alignItems: 'center', gap: 4, minHeight: 56, borderTop: k ? '1px solid var(--line)' : 0 }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{n}</span>
              {!hide && <span className="mono sub">{Math.round(itemKcal(it))} kcal</span>}
            </span>
            {!it.d?.whole && <>
              <button type="button" className="icon-btn plain press" aria-label={`Mai puțin ${n}`} onClick={() => set(k, it.g - step(it.g - 1))}><Icon d={I.minus} size={18} /></button>
              <span className="mono" style={{ minWidth: 52, textAlign: 'center', fontWeight: 600 }}>{it.g} g</span>
              <button type="button" className="icon-btn plain press" aria-label={`Mai mult ${n}`} onClick={() => set(k, it.g + step(it.g))}><Icon d={I.plus} size={18} /></button>
            </>}
            <button type="button" className="icon-btn plain press" aria-label={`Scoate ${n}`} onClick={() => onChange(items.filter((_, i) => i !== k))}><Icon d={I.x} size={18} /></button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Scanarea farfuriei: camera telefonului → Kai recunoaște mâncarea (pe server) → corectezi gramajele → salvezi.
 * Fără server, poza rămâne pe ecran ca ajutor și scrii tu ce e în farfurie. Poza nu se salvează niciodată.
 */
export function ScanSheet({ hide, onClose, onSave }: { hide: boolean; onClose: () => void; onSave: (slot: Slot, name: string, items: MealItem[]) => void }) {
  const [photo, setPhoto] = useState('');
  const [phase, setPhase] = useState<'pick' | 'busy' | 'edit'>('pick');
  const [items, setItems] = useState<MealItem[]>([]);
  const [note, setNote] = useState('');
  const [text, setText] = useState('');
  const [slot, setSlot] = useState<Slot>(() => slotFor(new Date().getHours()));
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);

  async function take(f: File | undefined) {
    if (!f) return;
    setNote('');
    let shot: { data: string; url: string };
    try { shot = await shrinkPhoto(f); } catch { if (alive.current) setNote('Nu am putut citi poza. Mai încearcă una.'); return; }
    if (!alive.current) { URL.revokeObjectURL(shot.url); return; }
    setPhoto(shot.url);
    if (!auth.remote) { setPhase('edit'); setNote('Ce e în farfurie?'); return; }
    setPhase('busy');
    try {
      const found = sanitizeScan(await auth.invoke('kai', { mode: 'food', image: shot.data }));
      if (!alive.current) return;
      setItems(found);
      setNote(found.length ? 'Asta văd. Ajustează dacă nu e exact.' : 'Nu văd mâncare în poză. Scrie tu ce e.');
    } catch (e) {
      if (!alive.current) return;
      setNote(e instanceof AuthError && e.code === 'RATE' ? 'Am ajuns la limita de poze pe azi. Scrie tu ce e în farfurie.' : 'Nu am reușit să analizez poza. Scrie tu ce e în farfurie.');
    }
    setPhase('edit');
  }

  const typed = text.trim() ? parseFood(text) : null;
  // Ce ai scris fără să apeși + intră și el la salvare.
  const full = [...items, ...(typed?.items ?? [])];
  const pick = (r: React.RefObject<HTMLInputElement | null>) => { if (r.current) { r.current.value = ''; r.current.click(); } };
  return (
    <Sheet title="Scanează masa" labelId="sc-t" onClose={onClose}>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void take(e.target.files?.[0])} />
      <input ref={gal} type="file" accept="image/*" hidden onChange={(e) => void take(e.target.files?.[0])} />
      {phase === 'pick' && (
        <>
          <div className="say"><Kai hold="food" mood="happy" size={88} /><p className="bubble pop">{note || 'Arată-mi farfuria de sus, cu tot cu tacâmuri.'}</p></div>
          <button type="button" className="btn press" onClick={() => pick(cam)}><Icon d={I.cam} size={22} /> Fă o poză</button>
          <button type="button" className="btn secondary press" onClick={() => pick(gal)}><Icon d={I.img} size={18} /> Alege din galerie</button>
          <p className="sub" style={{ margin: 0 }}>{auth.remote ? 'Poza merge la serviciul AI (Anthropic) doar pentru analiză. Kairos nu o salvează. Caloriile sunt o estimare făcută de AI.' : 'Fă poza, apoi scrie ce e în farfurie. Eu calculez.'}</p>
        </>
      )}
      {photo && phase !== 'pick' && <div className={`scan${phase === 'busy' ? ' on' : ''}`}><img src={photo} alt="Masa ta" /></div>}
      {phase === 'busy' && <div className="say" role="status"><Kai mood="focus" size={64} /><p className="bubble">Mă uit la farfurie…</p></div>}
      {phase === 'edit' && (
        <>
          {(auth.remote || !items.length) && <p role="status" style={{ margin: 0, fontWeight: 600 }}>{note}</p>}
          {items.length > 0 && <ItemsEditor items={items} onChange={setItems} hide={hide} />}
          <form style={{ display: 'flex', gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (typed?.items.length) { setItems([...items, ...typed.items]); setText(''); } }}>
            <input className="field" aria-label="Adaugă un aliment" value={text} maxLength={160} onChange={(e) => setText(e.target.value)} placeholder={items.length ? 'mai e ceva?' : '150 g orez cu pui'} />
            <button type="submit" className="icon-btn press" style={{ width: 56, height: 56, flex: 'none' }} aria-label="Adaugă alimentul" disabled={!typed?.items.length}><Icon d={I.plus} sw={2.6} /></button>
          </form>
          {typed && typed.unknown.length > 0 && <p className="sub" style={{ margin: 0 }}>Nu cunosc „{typed.unknown.join(', ')}”.</p>}
          <SlotPicker value={slot} onChange={setSlot} />
          <button type="button" className="btn press" disabled={!full.length} onClick={() => onSave(slot, full.slice(0, 3).map(itemName).join(', ').slice(0, 60), full)}>
            {hide || !full.length ? 'Salvează' : `Salvează · ${Math.round(nut(full).k)} kcal`}
          </button>
          <button type="button" className="link-btn" style={{ alignSelf: 'center' }} onClick={() => { setItems([]); setPhoto(''); setNote(''); setPhase('pick'); }}>Altă poză</button>
        </>
      )}
    </Sheet>
  );
}
