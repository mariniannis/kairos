export const MIN = 60000, HOUR = 3600000, DAY = 86400000;
export const MO = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
export const MS = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const WD = ['duminică', 'luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă'];

export const pad = (n: number) => String(n).padStart(2, '0');
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Un termen la 00:00 aparține, pentru oameni, zilei de dinainte („vineri, 24:00”). */
export const dayOf = (t: number) => { const d = new Date(t); return d.getHours() === 0 && d.getMinutes() === 0 ? new Date(t - MIN) : d; };
export const hm = (t: number) => { const d = new Date(t); return d.getHours() === 0 && d.getMinutes() === 0 ? '24:00' : `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/** Ora de început a unui eveniment: aici 00:00 chiar e 00:00. */
export const clock = (t: number) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const dueLabel = (t: number) => { const y = dayOf(t); return `${WD[y.getDay()]} ${y.getDate()} ${MS[y.getMonth()]}, ${hm(t)}`; };
export const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export function leftText(due: number, now: number): string {
  const ms = due - now;
  if (ms <= 0) return 'a expirat';
  const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / HOUR), m = Math.floor((ms % HOUR) / MIN);
  if (d >= 2) return `în ${d} zile`; // la distanță de zile, orele sunt doar zgomot
  if (d >= 1) return `în ${d} ${d === 1 ? 'zi' : 'zile'}${h ? ` ${h} h` : ''}`;
  if (h >= 1) return `în ${h} h ${m} min`;
  return `în ${m} min`;
}

export const nTeme = (n: number) => (n === 1 ? 'o temă' : `${n} teme`);
export const strip = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
