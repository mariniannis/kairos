// Cheia de date a dispozitivului: AES-GCM-256 generată local, NON-EXTRACTABLE. IndexedDB păstrează
// obiectul CryptoKey, nu octeții prin API: niciun script nu poate exporta cheia brută. Limită asumată
// (vezi SETUP.md): cine are telefonul deblocat și acces la browser poate folosi cheia; parola contului
// protejează accesul la cont și la server, nu datele de pe un dispozitiv deja deblocat.
import { db } from '../db';

export async function deviceKey(userId: string): Promise<CryptoKey> {
  const k = `dek:${userId}`;
  const existing = await db.meta.get(k);
  if (existing?.value instanceof CryptoKey) return existing.value;
  const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  // Tranzacție: dacă două deschideri concurente generează chei, câștigă prima scrisă și o folosesc amândouă.
  return db.transaction('rw', db.meta, async () => {
    const row = await db.meta.get(k);
    if (row?.value instanceof CryptoKey) return row.value;
    await db.meta.put({ key: k, value: fresh });
    return fresh;
  });
}

/** Curăță urmele locale ale contului care nu țin de datele criptate (acelea le șterge Store.erase). */
export async function eraseLocalTraces(username: string): Promise<void> {
  await db.meta.delete(`user:${username}`).catch(() => {}); // hash-ul Argon2 din modul local
  for (const s of [localStorage, sessionStorage]) {
    for (const k of Object.keys(s)) if (k.startsWith('kairos.') || k.endsWith('-code-verifier') || k.startsWith('sb-')) s.removeItem(k);
  }
}
