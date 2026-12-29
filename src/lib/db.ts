// IndexedDB (Dexie). Pe disc stau doar cheia non-extractable a dispozitivului și înregistrări criptate.
// Tipul înregistrării (kind) nu apare în clar: id-ul e aleator, iar kind-ul e în AAD și în conținutul criptat.
import Dexie, { type Table } from 'dexie';
import type { SealedRecord } from './crypto/records';

export interface MetaRow { key: string; value: unknown }

class KairosDB extends Dexie {
  meta!: Table<MetaRow, string>;
  records!: Table<SealedRecord, string>;
  constructor() {
    super('kairos');
    this.version(1).stores({ meta: 'key', records: 'id' });
  }
}

export const db = new KairosDB();

export async function requestPersistence(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
