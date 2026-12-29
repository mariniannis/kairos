import type { AppData } from './store';

/** Ce ai introdus în aplicație, într-un fișier care poate fi citit și de alte programe (GDPR art. 15 și 20). Întoarce false dacă nu a mers. */
export async function exportData(account: { username?: string; email?: string }, data: AppData): Promise<boolean> {
  // Linkul ASE conține o cheie: cine primește fișierul nu trebuie să-ți poată citi calendarul.
  const safe = { ...data, moodle: { ...data.moodle, url: data.moodle.url.replace(/(authtoken=)[^&]*/i, '$1ascuns') } };
  const text = JSON.stringify({ aplicatie: 'Kairos', exportat: new Date().toISOString(), cont: account, date: safe }, null, 2);
  const file = new File([text], `kairos-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
  // Pe iPhone, o aplicație de pe ecranul principal nu descarcă fișiere: le dă mai departe prin „Partajează”.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { return (e as Error).name === 'AbortError'; } // ai închis tu fereastra
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
