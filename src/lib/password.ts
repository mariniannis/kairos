// Politica de parole, după NIST SP 800-63B: lungime minimă 12, fără reguli artificiale de compoziție,
// refuzăm parolele ghicibile (zxcvbn, scor ≥ 3) și pe cele apărute în breșe (Have I Been Pwned, k-anonimitate:
// trimitem doar primele 5 caractere din SHA-1, niciodată parola).
export const PW_MIN = 12;
export const PW_MAX = 64; // GoTrue folosește bcrypt, care ignoră tot ce trece de 72 de octeți
const byteLen = (s: string) => new TextEncoder().encode(s).length;
// Domenii și terminații de email comune: nu le considerăm „informații personale” (altfel „welcome” ar pica pentru .com).
const STOP = new Set(['gmail', 'yahoo', 'outlook', 'hotmail', 'icloud', 'proton', 'protonmail', 'live', 'mail', 'com', 'net', 'org', 'test', 'example']);

export interface PwCheck { length: boolean; strong: boolean; score: 0 | 1 | 2 | 3 | 4; personal: boolean }

let zx: ((pw: string, inputs: string[]) => { score: 0 | 1 | 2 | 3 | 4 }) | null = null;
let zxFailed = false;
/** Dicționarele zxcvbn sunt mari: le încărcăm doar pe ecranele unde se alege o parolă. */
export async function loadStrength(): Promise<void> {
  if (zx || zxFailed) return;
  try {
  const [{ ZxcvbnFactory }, common, en] = await Promise.all([import('@zxcvbn-ts/core'), import('@zxcvbn-ts/language-common'), import('@zxcvbn-ts/language-en')]);
  const f = new ZxcvbnFactory({ graphs: common.adjacencyGraphs, dictionary: { ...common.dictionary, ...en.dictionary } });
  zx = (pw, inputs) => f.check(pw, inputs) as { score: 0 | 1 | 2 | 3 | 4 };
  } catch { zxFailed = true; } // offline la prima deschidere: rămân lungimea + verificarea de breșe
}
export const strengthReady = () => !!zx || zxFailed;

export function checkPassword(pw: string, personal: string[] = []): PwCheck {
  const n = pw.normalize('NFKC');
  const inputs = personal.flatMap((p) => p.toLowerCase().split(/[@.\s_-]+/)).filter((p) => p.length >= 4 && !STOP.has(p));
  const low = n.toLowerCase();
  const containsPersonal = inputs.some((p) => low.includes(p));
  const score = zx ? zx(n, inputs).score : zxFailed && n.length >= 16 ? 3 : 0;
  return { length: n.length >= PW_MIN && n.length <= PW_MAX && byteLen(n) <= 72, strong: score >= 3 && !containsPersonal, score, personal: containsPersonal };
}

async function sha1Hex(s: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)));
  return Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** true = apare în breșe; null = nu am putut verifica (offline). */
export async function isBreached(pw: string, fetcher: typeof fetch = fetch): Promise<boolean | null> {
  try {
    const h = await sha1Hex(pw.normalize('NFKC'));
    const r = await fetcher(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' }, referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const suffix = h.slice(5);
    return (await r.text()).split('\n').some((l) => { const [s, n] = l.trim().split(':'); return s === suffix && Number(n) > 0; });
  } catch { return null; }
}
