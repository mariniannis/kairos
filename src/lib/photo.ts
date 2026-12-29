/**
 * Pregătește poza pentru analiză: o micșorează la max 1024 px și o recodează JPEG.
 * Recodarea elimină și metadatele (locația GPS, modelul telefonului) înainte să plece de pe telefon.
 */
export async function shrinkPhoto(file: Blob, max = 1024): Promise<{ data: string; url: string }> {
  if (!file.type.startsWith('image/') || file.size > 30e6) throw new Error('PHOTO');
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d');
    if (!g) throw new Error('PHOTO');
    g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('PHOTO'))), 'image/jpeg', 0.82));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { data: btoa(bin), url: URL.createObjectURL(blob) };
  } finally { URL.revokeObjectURL(src); }
}
