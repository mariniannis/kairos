import { clock } from './time';

export interface GEvent { id: string; title: string; start: number; end: number; allDay: boolean }

/** Evenimentele care ating ziua dată, inclusiv cele începute înainte sau care trec de miezul nopții. */
export function eventsOn(events: GEvent[], day: Date): GEvent[] {
  const a = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime(), b = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
  return events.filter((e) => e.start < b && Math.max(e.end, e.start + 1) > a);
}
/** Ce scrie sub eveniment în ziua dată. */
export function eventTime(e: GEvent, day: Date): string {
  const a = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime(), b = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
  if (e.allDay || (e.start <= a && e.end >= b)) return 'Toată ziua';
  if (e.start < a) return `până la ${clock(e.end)}`;
  return e.end > e.start ? `${clock(e.start)}–${clock(e.end)}` : clock(e.start);
}
