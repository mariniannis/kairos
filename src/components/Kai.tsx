import { useEffect, useRef, useState } from 'react';
// Kai: cronometrul-mascotă. Stările schimbă sprâncenele, ochii, gura, mâinile și acele de pe cadran.
export type KaiMood = 'calm' | 'happy' | 'worried' | 'focus' | 'sleepy';

const M: Record<KaiMood, { cls: string; open: boolean; px: [number, number]; py: number; mouth: string; fill: boolean; bl: string; br: string; al: string; ar: string; hr: number; mn: number }> = {
  calm: { cls: '', open: true, px: [45, 77], py: 49, mouth: 'M55 63 Q60 67.5 65 63', fill: false, bl: 'M37 33 Q44 30 51 32', br: 'M69 32 Q76 30 83 33', al: 'M19 70 Q9 78 13 90', ar: 'M101 70 Q111 78 107 90', hr: 300, mn: 60 },
  happy: { cls: '', open: true, px: [44, 76], py: 46, mouth: 'M53 61 Q60 71 67 61 Z', fill: true, bl: 'M37 29 Q44 25 51 28', br: 'M69 28 Q76 25 83 29', al: 'M19 64 Q7 56 11 42', ar: 'M101 64 Q113 56 109 42', hr: 300, mn: 60 },
  worried: { cls: '', open: true, px: [44, 76], py: 51, mouth: 'M55 66 Q60 62 65 66', fill: false, bl: 'M37 33 L51 29', br: 'M69 29 L83 33', al: 'M19 68 Q8 66 14 56', ar: 'M101 68 Q112 66 106 56', hr: 240, mn: 120 },
  focus: { cls: '', open: true, px: [45, 77], py: 50, mouth: 'M56 64 L64 64', fill: false, bl: 'M37 30 L51 33', br: 'M69 33 L83 30', al: 'M19 70 Q9 78 13 90', ar: 'M101 70 Q111 78 107 90', hr: 0, mn: 90 },
  sleepy: { cls: 'kai-sleep', open: false, px: [44, 76], py: 49, mouth: 'M57 64 Q60 66.5 63 64', fill: false, bl: 'M38 37 L50 37', br: 'M70 37 L82 37', al: 'M19 72 Q10 82 15 92', ar: 'M101 72 Q110 82 105 92', hr: 180, mn: 180 },
};

const ink = '#1B1405';
const hand = (deg: number): React.CSSProperties => ({ transformOrigin: '60px 85px', transition: 'transform .9s cubic-bezier(.3,1.4,.5,1)', transform: `rotate(${deg}deg)` });

// Ce ține Kai în mâini: furculiță și burger la Mâncare, monedă și bancnote la Bani.
const Fork = () => (
  <g style={{ fill: 'none', stroke: 'var(--mu)', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' }}>
    <path d="M11 50V28M4.5 11v9q0 8 6.5 8t6.5-8v-9M11 11v12" />
  </g>
);
const Burger = () => (
  <g>
    <path d="M93 25q0-14 16-14t16 14z" style={{ fill: '#E9A04B' }} />
    <path d="M102 17h.01M109 14.500h.01M115 18h.01" style={{ stroke: '#FFF3D6', strokeWidth: 2.4, strokeLinecap: 'round' }} />
    <path d="M91.5 27q4.4 5 8.7 0t8.8 0 8.7 0 8.8 0" style={{ fill: 'none', stroke: '#5DBB46', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' }} />
    <rect x="93" y="30" width="32" height="6" rx="3" style={{ fill: '#7A4324' }} />
    <path d="M93 37h32v2q0 5-5 5H98q-5 0-5-5z" style={{ fill: '#E9A04B' }} />
  </g>
);
const Coin = () => (
  <g>
    <circle cx="10" cy="29" r="12" style={{ fill: '#E8ECF2', stroke: '#8D97A8', strokeWidth: 2.5 }} />
    <circle cx="10" cy="29" r="7.5" style={{ fill: 'none', stroke: '#B4BCC9', strokeWidth: 1.5 }} />
  </g>
);
const Notes = () => (
  <g>
    {[-26, 0, 26].map((a, i) => (
      <g key={a} transform={`rotate(${a} 109 46)`}>
        <rect x="101" y="8" width="16" height="32" rx="2.5" style={{ fill: ['#3FA66B', '#56C184', '#3FA66B'][i], stroke: '#1F6B41', strokeWidth: 1.6 }} />
        <circle cx="109" cy="22" r="4.5" style={{ fill: '#D9F5E4' }} />
      </g>
    ))}
  </g>
);

/**
 * Kai e mereu viu, dar discret: respiră și clipește neregulat; la apariție se uită în jur și face cu mâna,
 * apoi doar rar. Ticăie doar în Focus. Sare când îl atingi. Se oprește la „reduce motion” și în fundal.
 */
export function Kai({ mood = 'calm', size = 56, eventKey, interactive = false, wave = false, hold }: { hold?: 'food' | 'money'; mood?: KaiMood; size?: number; eventKey?: number | string; interactive?: boolean; wave?: boolean }) {
  const k = hold ? { ...M[mood], al: M.happy.al, ar: M.happy.ar } : M[mood]; // cu ceva în mână, brațele stau ridicate
  const [taps, setTaps] = useState(0);
  const shot = useRef<SVGGElement>(null);
  // Reacțiile (săritură, tremurat) rulează prin Web Animations pe un grup separat: buclele de
  // respirație și clipit nu se resetează când se schimbă starea.
  useEffect(() => {
    const el = shot.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const o: KeyframeAnimationOptions = { duration: 700, easing: 'cubic-bezier(.3,1.6,.5,1)' };
    if (taps || mood === 'happy') el.animate([{ transform: 'translateY(0) scale(1.08,.92)' }, { transform: 'translateY(-16px) scale(.95,1.06)' }, { transform: 'translateY(0) scale(1.05,.95)' }, { transform: 'none' }], o);
    else if (mood === 'worried') el.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-6deg)' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(0)' }], { duration: 500 });
  }, [mood, eventKey, taps]);
  const stroke = { fill: 'none', stroke: 'var(--kaiEdge)', strokeWidth: 7, strokeLinecap: 'round' as const };
  const line = { fill: 'none', stroke: ink, strokeWidth: 3.5, strokeLinecap: 'round' as const };
  return (
    <span className="kai" aria-hidden="true" onPointerDown={interactive ? () => setTaps((n) => n + 1) : undefined}
      style={{ display: 'inline-flex', flex: 'none', cursor: interactive ? 'pointer' : undefined, touchAction: 'manipulation' }}>
    <span className={`${k.cls} ${wave ? 'kai-wave-hello' : ''}`} style={{ display: 'inline-flex' }}>
      <svg width={size} height={size} viewBox="0 0 120 120" overflow="visible">
        <ellipse cx="60" cy="114" rx="26" ry="4" style={{ fill: 'var(--tx)', opacity: 0.12 }} />
        <g ref={shot} style={{ transformOrigin: '60px 108px', transformBox: 'view-box' }}>
        <g className="kai-body">
          <g className={hold ? 'kai-hold-l' : 'kai-arm-l'}>{hold === 'food' && <Fork />}{hold === 'money' && <Coin />}<path d={k.al} style={stroke} /></g>
          <g className={hold ? 'kai-hold-r' : 'kai-arm-r'}>{hold === 'food' && <Burger />}{hold === 'money' && <Notes />}<path d={k.ar} style={stroke} /></g>
          <rect x="53" y="9" width="14" height="12" rx="3" style={{ fill: 'var(--kaiEdge)' }} />
          <rect x="83" y="15" width="10" height="7" rx="2" transform="rotate(35 88 18)" style={{ fill: 'var(--kaiEdge)' }} />
          <rect x="18" y="20" width="84" height="88" rx="38" style={{ fill: 'var(--kaiBody)' }} />
          <ellipse cx="40" cy="33" rx="11" ry="5" transform="rotate(-25 40 33)" style={{ fill: '#fff', opacity: 0.4 }} />
          <ellipse cx="60" cy="102" rx="22" ry="4" style={{ fill: 'var(--kaiEdge)', opacity: 0.35 }} />
          <ellipse cx="30" cy="60" rx="6" ry="4" style={{ fill: '#FF8FA3', opacity: 0.7 }} />
          <ellipse cx="90" cy="60" rx="6" ry="4" style={{ fill: '#FF8FA3', opacity: 0.7 }} />
          <path d={k.bl} style={line} /><path d={k.br} style={line} />
          {k.open ? (
            <g className="kai-eyes">
              <ellipse cx="44" cy="48" rx="9" ry="11" style={{ fill: '#fff' }} />
              <ellipse cx="76" cy="48" rx="9" ry="11" style={{ fill: '#fff' }} />
              <g className={mood === 'focus' ? '' : 'kai-look'}>
                <circle cx={k.px[0]} cy={k.py} r="5" style={{ fill: ink }} />
                <circle cx={k.px[1]} cy={k.py} r="5" style={{ fill: ink }} />
                <circle cx={k.px[0] + 1.8} cy={k.py - 2} r="1.5" style={{ fill: '#fff' }} />
                <circle cx={k.px[1] + 1.8} cy={k.py - 2} r="1.5" style={{ fill: '#fff' }} />
              </g>
            </g>
          ) : (
            <path d="M36 49q8 6 16 0M68 49q8 6 16 0" style={line} />
          )}
          <path d={k.mouth} style={k.fill ? { fill: ink, stroke: ink, strokeWidth: 2, strokeLinejoin: 'round' } : line} />
          <circle cx="60" cy="85" r="15" style={{ fill: '#FFF6DC', stroke: 'var(--kaiEdge)', strokeWidth: 2.5 }} />
          <path d="M60 72v3M60 95v3M47 85h3M70 85h3" style={{ stroke: 'var(--kaiEdge)', strokeWidth: 2, strokeLinecap: 'round' }} />
          <g style={hand(k.hr)}><path d="M60 85V78" style={{ stroke: ink, strokeWidth: 3, strokeLinecap: 'round' }} /></g>
          <g style={hand(k.mn)}><g className={mood === 'focus' ? 'kai-tick' : ''}><path d="M60 85V73" style={{ stroke: ink, strokeWidth: 2.2, strokeLinecap: 'round' }} /></g></g>
          <circle cx="60" cy="85" r="2" style={{ fill: ink }} />
          {mood === 'sleepy' && <text className="kai-z" x="98" y="24" style={{ fontFamily: 'var(--f-ui)', fontSize: 20, fontWeight: 800, fill: 'var(--mu)' }}>z</text>}
        </g>
        </g>
      </svg>
    </span>
    </span>
  );
}
