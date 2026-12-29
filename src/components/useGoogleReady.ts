import { useEffect, useState } from 'react';
import { auth } from '../lib/auth';

/** Butoanele Google apar doar dacă serverul are Google pornit; altfel ar duce într-o pagină de eroare. */
export function useGoogleReady() {
  const [on, setOn] = useState(() => localStorage.getItem('kairos.g') === '1'); // ultima stare știută: fără salt la încărcare
  useEffect(() => {
    let live = true;
    const check = () => { if (!document.hidden) void auth.googleReady().then((v) => { if (v === null) return; localStorage.setItem('kairos.g', v ? '1' : '0'); if (live) setOn(v); }); };
    check();
    window.addEventListener('online', check); document.addEventListener('visibilitychange', check); // prima pornire fără net
    return () => { live = false; window.removeEventListener('online', check); document.removeEventListener('visibilitychange', check); };
  }, []);
  return on;
}
