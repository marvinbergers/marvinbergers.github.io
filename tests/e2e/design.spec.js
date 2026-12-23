import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startServer, stopServer, openPage, BASE } from './server.js';

const HANDY = { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true };
const oben = (page, s) => page.locator(s).evaluate((e) => Math.round(e.getBoundingClientRect().top));

describe('Kopfzeile, Leiste und Pop-ups', () => {
  beforeAll(startServer);
  afterAll(stopServer);

  it('Kopfzeile wird beim Scrollen klein und bleibt bei offenem Pop-up stehen; danach gleiche Stelle', async () => {
    const { browser, page } = await openPage(HANDY);
    await page.goto(`${BASE}?demo#/kosten`);
    await page.locator('.k-gewerk').first().waitFor();
    await page.evaluate(() => window.scrollTo(0, 500));
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('gescrollt'))).toBe(true);
    expect(await oben(page, '.seitenkopf')).toBe(0);
    await page.locator('.neuer-beleg').click();
    await page.locator('.blatt').waitFor();
    expect(await oben(page, '.seitenkopf')).toBe(0);
    await page.locator('.blatt .schliessen').click();
    await expect.poll(() => page.locator('.blatt').count()).toBe(0); // auch die hinausgleitende Kopie ist weg
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(500);
    await browser.close();
  });

  it('Tablet: Leiste links, Inhalt daneben, Pop-up in der Mitte', async () => {
    const { browser, page } = await openPage({ viewport: { width: 820, height: 1180 } });
    await page.goto(`${BASE}?demo#/gewerke`);
    await page.locator('.gw-zeile').first().waitFor();
    const leiste = await page.locator('.tabs').boundingBox();
    expect([leiste.x, leiste.y, leiste.height]).toEqual([0, 0, 1180]);
    expect((await page.locator('.gewerke-seite').boundingBox()).x).toBeGreaterThan(leiste.width);
    await page.locator('.gw-zeile').first().click();
    await page.waitForTimeout(400);
    const b = await page.locator('.blatt').boundingBox();
    expect(Math.abs(b.x + b.width / 2 - 410)).toBeLessThan(2);
    expect(Math.abs(b.y + b.height / 2 - 590)).toBeLessThan(2);
    await browser.close();
  });

  it('kleines Handy (320 px): keine Seite läuft seitlich über', async () => {
    const { browser, page } = await openPage({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
    await page.goto(`${BASE}?demo`);
    for (const r of ['grundriss', 'tagebuch', 'eingang', 'gewerke', 'kosten', 'kosten?seite=belege', 'einrichtung', 'einrichtung?seite=firmen', 'hilfe']) {
      await page.evaluate((h) => { location.hash = `#/${h}`; }, r);
      await page.waitForTimeout(250);
      const [seite, kopf] = await page.evaluate(() => [document.documentElement.scrollWidth,
        Math.max(0, ...[...document.querySelectorAll('.seitenkopf > *, .grundriss-kopf > *')].map((e) => Math.round(e.getBoundingClientRect().right)))]);
      expect(seite, r).toBeLessThanOrEqual(320);
      expect(kopf, r).toBeLessThanOrEqual(306); // rechter Seitenrand bleibt frei
    }
    await browser.close();
  });

  it('Tastatur offen: Pop-up samt „Speichern“ und Feld liegen im sichtbaren Bereich', async () => {
    const { browser, page } = await openPage(HANDY);
    await page.addInitScript(() => { window.sichtHoehe = null; const o = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height'); Object.defineProperty(VisualViewport.prototype, 'height', { get() { return window.sichtHoehe ?? o.get.call(this); } }); });
    await page.goto(`${BASE}?demo#/kosten?seite=belege`);
    await page.locator('.k-eintrag').first().click();
    await page.locator('.blatt textarea').focus();
    await page.evaluate(() => { window.sichtHoehe = 420; visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(150);
    for (const s of ['.blatt', '.blatt-rechts button', '.blatt textarea']) {
      const b = await page.locator(s).boundingBox();
      expect(b.y, s).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height, s).toBeLessThanOrEqual(420);
    }
    await browser.close();
  });
});
