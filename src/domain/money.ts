import { strip, DAY } from './time';

export interface Expense { id: string; at: number; amt: number; cat: string; note?: string }

/** „am plătit 40 lei pe cafea”, „25 bolt”, „1.250,50 lei chirie” → { amt, cat } */
export function parseExpense(text: string): { amt?: number; cat?: string; err?: string } {
  const txt = text.slice(0, 80);
  const NUM = /(^|[^\d.,])(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,6}(?:[.,]\d{1,2})?)(?!\d)/g;
  const all: RegExpExecArray[] = []; let m: RegExpExecArray | null;
  while ((m = NUM.exec(txt)) !== null) all.push(m);
  if (!all.length) return { err: txt.trim() ? 'Lipsește suma' : '' };
  const nearLei = all.filter((x) => /^\s*(lei|ron)/i.test(txt.slice(x.index + x[0].length)));
  const hit = nearLei.length === 1 ? nearLei[0] : all.length === 1 ? all[0] : null;
  if (!hit) return { err: 'Scrie „lei” lângă sumă' };
  const raw = hit[2];
  const amt = Math.round(parseFloat(/\.\d{3}/.test(raw) ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(',', '.')) * 100) / 100;
  if (!amt || amt <= 0 || amt > 100000) return { err: 'Sumă invalidă' };
  const rest = strip(txt.slice(0, hit.index + hit[1].length) + ' ' + txt.slice(hit.index + hit[0].length));
  const CATS: [string, RegExp][] = [
    ['Livrare', /\b(glovo|tazz|livrare|wolt|bolt food|comanda)\b/],
    ['Transport', /\b(transport|bolt|uber|metrou|stb|autobuz|taxi|benzina|tren|abonament stb)\b/],
    ['Cafea', /\b(cafea|cafele|coffee|starbucks|tucano)\b/],
    ['Mâncare', /\b(mancare|shaorma|pizza|burger|kfc|mcdonalds|cantina|pranz|cina|supermarket|lidl|kaufland|mega|profi|carrefour|food)\b/],
    ['Ieșit în oraș', /\b(club|bar|iesit|iesire|party|concert|bilet|film|cinema)\b/],
    ['Facultate', /\b(carte|xerox|print|copiat|taxa|manual|curs)\b/],
    ['Abonamente', /\b(netflix|spotify|youtube|icloud|abonament|hbo|disney)\b/],
    ['Chirie & utilități', /\b(chirie|curent|gaz|internet|intretinere|factura)\b/],
  ];
  const found = CATS.find((c) => c[1].test(rest));
  let cat = found ? found[0] : '';
  if (!cat) {
    const w = rest.replace(/\b(lei|ron|am|dat|platit|pe|pentru|la|de|si|cu)\b/g, ' ').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
    cat = w ? w.charAt(0).toUpperCase() + w.slice(1, 24) : 'Altele';
  }
  return { amt, cat };
}

/** Un număr scris românește: „1.500,50”, „70,5”, „0.5”. NaN dacă nu e număr. */
export function parseNum(s: string): number {
  const t = s.trim();
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  return /^\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN;
}

export interface MoneyStats { today: number; avg7: number; month: number; byCat: [string, number][]; days7: number[] }

export function moneyStats(xs: Expense[], now: number): MoneyStats {
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
  const start = d0.getTime();
  const m0 = new Date(d0.getFullYear(), d0.getMonth(), 1).getTime();
  const days7 = Array.from({ length: 7 }, (_, i) => {
    const s = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - (6 - i)).getTime();
    const e = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - (5 - i)).getTime();
    return xs.filter((x) => x.at >= s && x.at < e).reduce((a, x) => a + x.amt, 0);
  });
  const month = xs.filter((x) => x.at >= m0).reduce((a, x) => a + x.amt, 0);
  const cats = new Map<string, number>();
  xs.filter((x) => x.at >= new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - 29).getTime()).forEach((x) => cats.set(x.cat, (cats.get(x.cat) ?? 0) + x.amt));
  // Media zilnică: pe zilele de la prima cheltuială încoace (max 7), ca prima săptămână să nu fie diluată.
  const first = xs.reduce((a, x) => Math.min(a, x.at), now);
  const span = Math.min(7, Math.max(1, Math.round((start - new Date(first).setHours(0, 0, 0, 0)) / DAY) + 1));
  return { today: days7[6], avg7: days7.slice(7 - span).reduce((a, b) => a + b, 0) / span, month, byCat: [...cats.entries()].sort((a, b) => b[1] - a[1]), days7 };
}

/** Sfaturi concrete, calculate din datele tale (nu generice). */
export function moneyTips(xs: Expense[], now: number, budget: number): string[] {
  const last30 = xs.filter((x) => x.at > now - 30 * DAY);
  const sum = (c: string) => last30.filter((x) => x.cat === c).reduce((a, x) => a + x.amt, 0);
  const count = (c: string) => last30.filter((x) => x.cat === c).length;
  const tips: string[] = [];
  const del = sum('Livrare');
  if (count('Livrare') >= 3) tips.push(`Livrări: ${Math.round(del)} lei în 30 de zile. Gătind de jumătate din ori economisești ~${Math.round(del * 0.35)} lei.`);
  const caf = sum('Cafea');
  if (count('Cafea') >= 5) tips.push(`Cafea: ${Math.round(caf)} lei pe lună. Un termos de acasă de 3 ori pe săptămână înseamnă ~${Math.round(caf * 0.4)} lei.`);
  const tr = sum('Transport');
  if (count('Transport') >= 8 && tr > 80) tips.push(`Transport: ${Math.round(tr)} lei. Dacă mergi zilnic, vezi dacă abonamentul de student iese mai ieftin.`);
  const ab = sum('Abonamente');
  if (ab > 60) tips.push(`Abonamente: ${Math.round(ab)} lei. Verifică ce n-ai mai folosit luna asta.`);
  if (budget > 0) {
    const d = new Date(now), dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const spent = xs.filter((x) => x.at >= new Date(d.getFullYear(), d.getMonth(), 1).getTime()).reduce((a, x) => a + x.amt, 0);
    const left = budget - spent, daysLeft = dim - d.getDate() + 1;
    tips.unshift(left >= 0 ? `Îți rămân ${Math.round(left)} lei: cam ${Math.round(left / daysLeft)} lei pe zi până la final de lună.` : `Ai depășit bugetul cu ${Math.round(-left)} lei.`);
  }
  return tips.slice(0, 3);
}
