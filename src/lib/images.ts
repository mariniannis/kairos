/** Poze explicative din Wikimedia Commons (gratuit, fără cheie, cu licență liberă). Se caută doar când apeși „Arată poze”. */
export interface Pic { src: string; page: string; title: string; license: string }
const THUMB = /^https:\/\/(upload|thumb)\.wikimedia\.org\//;

export async function findPics(query: string, signal?: AbortSignal): Promise<Pic[]> {
  const q = new URLSearchParams({
    action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: query.slice(0, 100), gsrnamespace: '6', gsrlimit: '12',
    prop: 'imageinfo', iiprop: 'url|mime|extmetadata', iiurlwidth: '500', iiextmetadatafilter: 'LicenseShortName',
  });
  // Commons răspunde des „prea ocupat”, uneori chiar cu cod 200: mai încercăm o dată, apoi spunem cinstit că n-a mers.
  for (let n = 0; ; n++) {
    const r = await fetch(`https://commons.wikimedia.org/w/api.php?${q}`, { signal });
    const j: unknown = r.ok ? await r.json() : null;
    if (j && !(j as { error?: unknown }).error) return parsePics(j);
    if (n) throw new Error('PICS_BUSY');
    await new Promise((ok) => setTimeout(ok, Math.min(8, Number(r.headers.get('retry-after')) || 3) * 1000));
    signal?.throwIfAborted();
  }
}

interface Raw { index?: number; title?: string; imageinfo?: { thumburl?: string; descriptionurl?: string; mime?: string; extmetadata?: { LicenseShortName?: { value?: string } } }[] }
export function parsePics(j: unknown): Pic[] {
  const pages = Object.values((j as { query?: { pages?: Record<string, Raw> } })?.query?.pages ?? {});
  return pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).flatMap((p) => {
    const i = p.imageinfo?.[0];
    if (!i?.thumburl || !THUMB.test(i.thumburl) || !/^image\/(jpeg|png|svg\+xml|webp)$/.test(i.mime ?? '') || !i.descriptionurl?.startsWith('https://commons.wikimedia.org/')) return [];
    return [{ src: i.thumburl, page: i.descriptionurl, title: (p.title ?? '').replace(/^File:|\.[a-z]+$/gi, '').replace(/_/g, ' ').slice(0, 80), license: String(i.extmetadata?.LicenseShortName?.value ?? '').slice(0, 30) }];
  }).slice(0, 6);
}

/** ID-ul unui videoclip YouTube dintr-un link direct (nu dintr-o căutare). */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url), h = u.hostname.replace(/^(www|m)\./, '');
    const id = h === 'youtu.be' ? u.pathname.slice(1) : h === 'youtube.com' ? (u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed)\/([^/]+)/)?.[1] ?? '') : '';
    return /^[\w-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}
