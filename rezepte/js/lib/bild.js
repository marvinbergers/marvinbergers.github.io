// Foto auf dem Gerät verkleinern: großes Bild und Kachel, beide als JPEG.
export async function verkleinere(datei) {
  let bmp;
  try { bmp = await createImageBitmap(datei, { imageOrientation: 'from-image' }); } catch { throw new Error('Dieses Foto lässt sich nicht lesen.'); }
  const mach = (max, q) => {
    const f = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * f); c.height = Math.round(bmp.height * f);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((ok, nein) => c.toBlob((b) => (b ? ok(b) : nein(new Error('Dieses Foto lässt sich nicht verkleinern.'))), 'image/jpeg', q));
  };
  try { return { gross: await mach(1600, 0.84), klein: await mach(640, 0.8) }; } finally { bmp.close(); }
}
/** Pfad der Kachel zum großen Bild. */
export const kachel = (pfad) => pfad.replace(/\.jpg$/, '-k.jpg');
