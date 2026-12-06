import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startServer, stopServer, openPage, planBereit, BASE } from './server.js';

describe('Grundriss im Browser (Vorschau-Modus)', () => {
  beforeAll(startServer);
  afterAll(stopServer);

  it('Raum antippen zoomt auf den Raum und zeigt die Wände; zurück zum Grundriss', async () => {
    const { browser, page } = await openPage({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
    const fehler = []; page.on('pageerror', (e) => fehler.push(e.message));
    await page.goto(BASE + '?demo');
    const flaeche = page.locator('.plan-inhalt'); await flaeche.waitFor(); await planBereit(page);
    const rahmen = await page.locator('.plan-rahmen').boundingBox();
    const b = await flaeche.boundingBox();
    await page.mouse.click(b.x + b.width * 0.2, b.y + b.height * 0.25); // Bad
    await page.locator('[data-wand="wand:a"]').waitFor();
    expect(await page.locator('[data-wand="wand:a"]').textContent()).toContain('Nordwand');
    // Der Zoom kommt einen Augenblick nach dem Tipp an: warten statt sofort messen.
    await expect.poll(async () => (await flaeche.boundingBox()).width).toBeGreaterThan(b.width * 1.8); // hineingezoomt
    await expect.poll(async () => { const f = await page.locator('.raum-umriss').boundingBox(); return Math.abs(f.x + f.width / 2 - (rahmen.x + rahmen.width / 2)); })
      .toBeLessThan(4); // Raum mittig
    await page.locator('button.zurueck').click();
    await expect.poll(async () => (await flaeche.boundingBox()).width).toBeCloseTo(b.width, 0);
    expect(fehler).toEqual([]);
    await browser.close();
  });

  it('Querformat: Plan füllt die Höhe, Leiste weg; auf anderen Seiten bleibt sie', async () => {
    const { browser, page } = await openPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await page.goto(BASE + '?demo');
    await page.locator('.plan-inhalt').waitFor(); await planBereit(page);
    expect(await page.locator('.tabs').isVisible()).toBe(false);
    expect(await page.locator('.raumknoepfe').isVisible()).toBe(false);
    const r = await page.locator('.plan-rahmen').boundingBox();
    const demo = (await page.locator('.demo').boundingBox())?.height ?? 0; // Vorschau-Hinweis gibt es nur im Demo-Modus
    expect(r.height).toBeGreaterThanOrEqual(390 - 80 - demo);
    expect(r.y + r.height).toBeLessThanOrEqual(390 + demo + 1);
    await page.goto(BASE + '?demo#/tagebuch');
    await page.locator('.tabs').waitFor();
    expect(await page.locator('.tabs').isVisible()).toBe(true);
    await browser.close();
  });

  it('Hochformat: Filter im Menü, Raumknopf öffnet Raum', async () => {
    const { browser, page } = await openPage({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
    await page.goto(BASE + '?demo');
    await page.locator('.plan-inhalt').waitFor(); await planBereit(page);
    expect(await page.locator('.menue').count()).toBe(0);
    await page.locator('.filter-knopf').click();
    await page.getByRole('menuitemradio', { name: 'Alle Gewerke' }).waitFor();
    await page.keyboard.press('Escape');
    await page.locator('[data-raumknopf]').first().click();
    await page.locator('[data-wand^="wand:"]').first().waitFor();
    await browser.close();
  });

  it('Raum im Vollbild: Leiste weg, ‹ EG zurück', async () => {
    const { browser, page } = await openPage({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
    await page.goto(BASE + '?demo');
    await page.locator('.plan-inhalt').waitFor(); await planBereit(page);
    const url = page.url();
    expect(await page.locator('.tabs').isVisible()).toBe(true);
    await page.locator('[data-raumknopf]').first().click();
    await page.locator('[data-wand^="wand:"]').first().waitFor();
    expect(await page.locator('.tabs').isVisible()).toBe(false);
    expect(await page.locator('button.raumkamera').isVisible()).toBe(true);
    await page.locator('button.zurueck').click();
    await page.locator('[data-raumknopf]').first().waitFor();
    expect(await page.locator('.tabs').isVisible()).toBe(true);
    expect(page.url()).toBe(url);
    await browser.close();
  });

  it('Tablet: Raumknöpfe ohne Scrollen sichtbar, Seite scrollbar', async () => {
    const { browser, page } = await openPage({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true });
    await page.goto(BASE + '?demo');
    await page.locator('.plan-inhalt').waitFor(); await planBereit(page);
    const knoepfe = await page.locator('.raumknoepfe').boundingBox();
    expect(knoepfe.y + knoepfe.height).toBeLessThanOrEqual(1180 - 90);
    const r = await page.locator('.plan-rahmen').boundingBox();
    expect(r.height).toBeLessThan(1180 - 330 + 5);
    expect(await page.locator('.plan-inhalt').evaluate((e) => getComputedStyle(e).touchAction)).toBe('pan-y');
    await browser.close();
  });

  it('Ein Finger verschiebt nach dem Zoomen', async () => {
    const { browser, page } = await openPage({ viewport: { width: 390, height: 800 } });
    await page.goto(BASE + '?demo');
    const flaeche = page.locator('.plan-inhalt'); await flaeche.waitFor(); await planBereit(page);
    await page.getByRole('button', { name: 'Vergrößern' }).click();
    await page.getByRole('button', { name: 'Vergrößern' }).click();
    const vor = await flaeche.boundingBox();
    const r = await page.locator('.plan-rahmen').boundingBox();
    const m = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    await page.mouse.move(m.x, m.y); await page.mouse.down();
    await page.mouse.move(m.x + 50, m.y + 20, { steps: 5 }); await page.mouse.move(m.x + 100, m.y + 40, { steps: 5 });
    await page.mouse.up();
    const nach = await flaeche.boundingBox();
    expect(Math.abs(nach.x - vor.x - 100)).toBeLessThan(3);
    expect(await page.locator('[data-wand^="wand:"]').count()).toBe(0);
    await browser.close();
  });
});

