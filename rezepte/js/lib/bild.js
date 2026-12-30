// Foto auf dem Gerät verkleinern: großes Bild und Kachel, beide als JPEG.
async function lade(datei) {
  try { return await createImageBitmap(datei, { imageOrientation: 'from-image' }); } catch { throw new Error('Dieses Foto lässt sich nicht lesen.'); }
}
/** Ausschnitt [x1, y1, x2, y2] der Quelle auf höchstens max Kantenlänge (und höchstens flaeche Pixel) bringen. */
function zeichne(quelle, max, ausschnitt = [0, 0, quelle.width, quelle.height], flaeche = Infinity) {
  const [x, y, x2, y2] = ausschnitt; const b = x2 - x; const h = y2 - y;
  const f = Math.min(1, max / Math.max(b, h), Math.sqrt(flaeche / (b * h)));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b * f)); c.height = Math.max(1, Math.round(h * f));
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(quelle, x, y, b, h, 0, 0, c.width, c.height);
  return c;
}
const jpeg = (c, q) => new Promise((ok, nein) => c.toBlob((b) => (b ? ok(b) : nein(new Error('Dieses Foto lässt sich nicht verkleinern.'))), 'image/jpeg', q));

export async function verkleinere(datei, ausschnitt) {
  const bmp = await lade(datei);
  try { return { gross: await jpeg(zeichne(bmp, 1600, ausschnitt), 0.84), klein: await jpeg(zeichne(bmp, 640, ausschnitt), 0.8) }; } finally { bmp.close(); }
}

/** Kartenfoto so groß, wie die Erkennung es ohne eigenes Verkleinern verarbeitet; ihre Pixelangaben passen dann direkt. */
export async function karte(datei) {
  const bmp = await lade(datei);
  try { return await jpeg(zeichne(bmp, 2100, undefined, 3_500_000), 0.86); } finally { bmp.close(); }
}

/** Kleine Pixelfassung für den Bildvergleich: { b, h, rgba }. */
export async function pixel(datei, breite, hoehe, ausschnitt) {
  const bmp = await lade(datei);
  try {
    // In zwei Stufen, damit beim starken Verkleinern keine Bildpunkte übersprungen werden.
    const mitte = zeichne(bmp, breite * 4, ausschnitt);
    const c = document.createElement('canvas'); c.width = breite; c.height = hoehe;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(mitte, 0, 0, breite, hoehe);
    return { b: breite, h: hoehe, rgba: g.getImageData(0, 0, breite, hoehe).data };
  } finally { bmp.close(); }
}

export async function base64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export const ausBase64 = (daten, typ) => new Blob([Uint8Array.from(atob(daten), (z) => z.charCodeAt(0))], { type: typ });
/** Pfad der Kachel zum großen Bild. */
export const kachel = (pfad) => pfad.replace(/\.jpg$/, '-k.jpg');
