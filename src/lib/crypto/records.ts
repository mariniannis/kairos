// Criptarea înregistrărilor locale: AES-GCM-256, IV aleatoriu de 96 de biți, AAD canonic (id, kind, versiune),
// padding ISO 7816-4 pe găleți ca lungimea să nu trădeze conținutul. Vezi ARCHITECTURE.md §2 și §10.
const te = new TextEncoder();
const b64 = (u: Uint8Array) => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n));

// ---- Criptarea înregistrărilor: AES-GCM, IV aleatoriu de 96 de biți, AAD canonic (id, kind, version)

function lp(parts: (string | number)[]): Uint8Array<ArrayBuffer> {
  const chunks = parts.map((p) => te.encode(String(p)));
  const out = new Uint8Array(chunks.reduce((a, c) => a + 4 + c.length, 0));
  const dv = new DataView(out.buffer);
  let o = 0;
  for (const c of chunks) { dv.setUint32(o, c.length); o += 4; out.set(c, o); o += c.length; }
  return out;
}

// ISO/IEC 7816-4: 0x80 apoi zerouri, până la găleți de 256 B / 1 KiB / 4 KiB, apoi multipli de 4 KiB.
function pad(u: Uint8Array): Uint8Array<ArrayBuffer> {
  const need = u.length + 1;
  const size = need <= 256 ? 256 : need <= 1024 ? 1024 : Math.ceil(need / 4096) * 4096;
  const out = new Uint8Array(size);
  out.set(u); out[u.length] = 0x80;
  return out;
}
function unpad(u: Uint8Array): Uint8Array {
  let i = u.length - 1;
  while (i >= 0 && u[i] === 0) i--;
  if (i < 0 || u[i] !== 0x80) throw new Error('BAD_PADDING');
  return u.slice(0, i);
}

export interface SealedRecord { id: string; iv: string; ct: string; ver: number; at: number }

export async function seal(dek: CryptoKey, id: string, kind: string, ver: number, value: unknown): Promise<SealedRecord> {
  const iv = rnd(12);
  const body = pad(te.encode(JSON.stringify({ kind, value })));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: lp([id, kind, ver]) }, dek, body));
  const hour = 3600000;
  return { id, iv: b64(iv), ct: b64(ct), ver, at: Math.floor(Date.now() / hour) * hour };
}

export async function open<T>(dek: CryptoKey, r: SealedRecord, kind: string): Promise<T> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(r.iv), additionalData: lp([r.id, kind, r.ver]) }, dek, unb64(r.ct));
  const obj = JSON.parse(new TextDecoder().decode(unpad(new Uint8Array(pt))));
  if (obj.kind !== kind) throw new Error('KIND_MISMATCH');
  return obj.value as T;
}
