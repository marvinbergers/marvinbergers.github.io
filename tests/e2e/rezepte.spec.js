import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startServer, stopServer, openPage } from './server.js';

const APP = 'http://127.0.0.1:8099/rezepte/';
const HANDY = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const BILDER = process.env.BILDER; // Ordner für Bildschirmfotos zum Ansehen
const foto = async (page, name) => { if (BILDER) { await page.waitForTimeout(250); await page.screenshot({ path: `${BILDER}/${name}.png` }); } };

async function demo(opts = HANDY) {
  const x = await openPage(opts);
  x.fehler = [];
  x.page.setDefaultTimeout(6000);
  x.page.on('pageerror', (e) => x.fehler.push(e.message));
  await x.page.goto(`${APP}?demo`);
  await x.page.locator('.kacheln li').first().waitFor();
  return x;
}

describe('Rezepte', () => {
  beforeAll(startServer);
  afterAll(stopServer);

  it('suchen, öffnen, Portionen, bewerten, notieren', async () => {
    const { browser, page, fehler } = await demo();
    await foto(page, 'liste');
    await page.getByPlaceholder('Gericht oder Zutat').fill('salbei');
    expect(await page.locator('.kacheln li').count()).toBe(1);
    await page.getByText('Gnocchi mit Salbeibutter').click();
    await page.getByText('500 g').waitFor();
    await foto(page, 'rezept');
    await page.getByLabel('Mehr Portionen').click();
    await page.getByText('750 g').waitFor();
    await page.getByLabel('4 Sterne', { exact: true }).click();
    expect(await page.getByLabel('4 Sterne', { exact: true }).getAttribute('aria-pressed')).toBe('true');
    await page.getByLabel('Neue Notiz').fill('Mehr Rucola');
    await page.getByText('Notieren').click();
    await page.getByText('Mehr Rucola').waitFor();
    await foto(page, 'rezept-unten');
    await page.getByLabel('Zurück', { exact: true }).click();
    expect(await page.getByPlaceholder('Gericht oder Zutat').inputValue()).toBe('salbei');
    expect(fehler).toEqual([]);
    await browser.close();
  });

  it('anlegen mit Foto, Entwurf überlebt, bearbeiten, löschen, zurückholen', async () => {
    const { browser, page, fehler } = await demo();
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await foto(page, 'neu');
    await page.getByText('Selbst eintragen').click();
    await page.getByText('Speichern').click();
    await page.getByText('braucht einen Namen').waitFor();
    await page.getByLabel('Name').fill('Tomatensalat');
    await page.getByLabel('Zutaten').fill('500 g Tomaten\n1 rote Zwiebel');
    await page.reload();
    await page.getByText('Dein angefangener Text ist wieder da').waitFor();
    expect(await page.getByLabel('Name').inputValue()).toBe('Tomatensalat');
    await page.getByLabel('Zubereitung').fill('1. Schneiden\n2. Mischen');
    const jpg = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 600; const g = c.getContext('2d');
      g.fillStyle = '#e8ded0'; g.fillRect(0, 0, 900, 600); g.fillStyle = '#fff'; g.beginPath(); g.arc(450, 300, 260, 0, 7); g.fill();
      for (let i = 0; i < 40; i++) { g.fillStyle = ['#c9302c', '#e0523a', '#4b8b3b'][i % 3]; g.beginPath(); g.arc(450 + Math.cos(i * 2.4) * i * 4.6, 300 + Math.sin(i * 2.4) * i * 4.6, 34, 0, 7); g.fill(); }
      return c.toDataURL('image/jpeg').split(',')[1]; });
    await page.locator('input[type=file]').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg, 'base64') });
    await page.locator('.foto-wahl img').waitFor();
    await foto(page, 'formular');
    await page.getByText('Speichern').click();
    await page.locator('.foto.gross img').waitFor();
    expect(await page.locator('.schritte li').allTextContents()).toEqual(['Schneiden', 'Mischen']);
    await foto(page, 'rezept-foto');
    await page.getByLabel('Bearbeiten').click();
    await page.getByLabel('Name').fill('Sommersalat');
    await page.getByText('Speichern').click();
    await page.getByRole('heading', { name: 'Sommersalat' }).waitFor();
    await page.getByLabel('Zurück', { exact: true }).click();
    await page.locator('.kacheln img').waitFor();
    await foto(page, 'liste-foto');
    await page.getByText('Sommersalat').click();
    await page.getByLabel('Bearbeiten').click();
    await page.getByText('Rezept löschen').click();
    await page.getByText('Rückgängig').click();
    await page.getByText('Sommersalat').waitFor();
    await page.getByText('Mehr', { exact: true }).click();
    await foto(page, 'mehr');
    expect(fehler).toEqual([]);
    await browser.close();
  });

  it('Karten einlesen, prüfen, in die Sammlung übernehmen', async () => {
    const { browser, page, fehler } = await demo();
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.getByText('HelloFresh-Karten einlesen').click();
    const jpg = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d'); g.fillStyle = '#7a9'; g.fillRect(0, 0, 1200, 900); return c.toDataURL('image/jpeg').split(',')[1]; });
    const datei = (name, extra = '') => ({ name, mimeType: 'image/jpeg', buffer: Buffer.concat([Buffer.from(jpg, 'base64'), Buffer.from(extra)]) });
    await page.locator('input[type=file]').setInputFiles([datei('Kürbispasta-2.jpeg', 'b'), datei('Kürbispasta-1.jpeg', 'a'), datei('IMG_1.jpeg', 'cc')]);
    await page.getByText('wartet, nur ein Foto').waitFor();
    await foto(page, 'karten-gewaehlt');
    await page.getByLabel('Karte ohne Namen entfernen').click();
    await page.getByText('1 Karte lesen').click();
    await page.getByText('1 Karte prüfen').click();
    await page.getByText('1 Stelle ansehen').waitFor();
    await foto(page, 'pruefen-liste');
    await page.getByText('Kürbispasta mit Haselnüssen').click();
    await page.getByRole('heading', { name: 'Karte prüfen' }).waitFor();
    await page.locator('.karte-bild img').waitFor();
    expect(await page.getByLabel('Zutaten').inputValue()).toContain('270 | 400 | 500 g Penne');
    await foto(page, 'pruefen');
    await page.getByLabel('Rückseite vergrößern').click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await foto(page, 'pruefen-nah');
    await page.getByText('Passt so').click();
    await page.locator('.kacheln').getByText('Kürbispasta mit Haselnüssen').click();
    await page.getByText('Mit 200 ml Wasser').waitFor();
    await page.getByLabel('Mehr Portionen').click();
    await page.getByText('Mit 300 ml Wasser').waitFor();
    await page.getByText('Originalkarte ansehen').click();
    await page.locator('.karte-bild img').waitFor();
    expect(fehler).toEqual([]);
    await browser.close();
  });

  it('Einkaufen: Rezepte wählen, zusammenzählen, abwählen', async () => {
    const { browser, page, fehler } = await demo();
    await page.getByRole('button', { name: 'Einkaufen' }).click();
    for (const n of ['Linsensuppe mit Zitrone', 'Kartoffelpuffer mit Apfelmus']) await page.getByRole('checkbox', { name: n }).click();
    await foto(page, 'einkauf-wahl');
    await page.getByRole('link', { name: '2 Rezepte einkaufen' }).click();
    await page.getByLabel('2 Zwiebel').waitFor();
    expect(await page.getByLabel('2 EL Olivenöl').isChecked()).toBe(false);
    await page.getByLabel('Mehr Portionen').first().click();
    await page.getByText('300 g rote Linsen').click();
    await page.getByText('Bring geht in der Vorschau nicht').waitFor();
    await foto(page, 'einkauf');
    await page.goto(page.url().replace(/#.*/, '#/rezept/demo-3'));
    await page.getByLabel('Mehr Portionen').click();
    await page.getByRole('link', { name: 'In Bring' }).click();
    await page.getByText('750 g Gnocchi').waitFor();
    expect(fehler).toEqual([]);
    await browser.close();
  });

  it('Woche: einplanen, Portionen, einkaufen', async () => {
    const { browser, page, fehler } = await demo();
    await page.getByText('Ofenlachs auf Fenchel').click();
    await page.getByText('In den Wochenplan').click();
    await page.getByRole('button', { name: /^Heute/ }).click();
    await page.getByText('Eingeplant: Heute').waitFor();
    await page.getByLabel('Zurück', { exact: true }).click();
    await page.getByRole('link', { name: 'Woche', exact: true }).click();
    const heute = page.locator('.tag.heute');
    expect(await heute.locator('.gericht-name').allTextContents()).toEqual(['Linsensuppe mit Zitrone', 'Ofenlachs auf Fenchel']);
    await heute.getByLabel('Mehr Portionen').last().click();
    await heute.getByLabel(/^Gericht für Heute/).click();
    await page.getByPlaceholder('Gericht oder Zutat').fill('lachs');
    await foto(page, 'aussuchen');
    await page.getByRole('button', { name: /Ofenlachs/ }).click();
    await page.getByRole('heading', { name: 'Diese Woche' }).waitFor();
    expect(await heute.locator('.gericht-name').count()).toBe(3);
    await foto(page, 'woche');
    await page.getByLabel('Linsensuppe mit Zitrone entfernen').click();
    await page.getByText('Linsensuppe mit Zitrone entfernt').waitFor();
    expect(await heute.locator('.gericht-name').count()).toBe(2);
    await page.getByRole('link', { name: /einkaufen$/ }).click();
    await page.getByText('5 Lachsfilets').waitFor();
    await page.getByLabel('Mehr Portionen').first().click();
    await page.getByText('6 Lachsfilets').waitFor();
    await page.getByLabel('Zurück', { exact: true }).click();
    await page.getByLabel('Woche danach').click();
    await page.getByRole('heading', { name: 'Nächste Woche' }).waitFor();
    expect(fehler).toEqual([]);
    await browser.close();
  });

  it('Kochen: Schritte, Zutaten, Timer', async () => {
    const { browser, page, fehler } = await demo();
    await page.clock.install();
    await page.getByText('Hähnchencurry mit Kokosmilch').click();
    await page.getByLabel('Mehr Portionen').click();
    await page.getByRole('link', { name: 'Kochen' }).click();
    await page.getByText('Schritt 1 von 3, 3 Portionen').waitFor();
    expect(await page.evaluate(() => [...document.querySelectorAll('html, html *')].every((e) => getComputedStyle(e).touchAction === 'manipulation'))).toBe(true);
    await page.getByRole('button', { name: /Timer stellen|Andere Zeit/ }).click();
    for (const [knopf, zeit] of [['Mehr', '10'], ['Mehr', '15'], ['Weniger', '10'], ['Weniger', '5'], ['Weniger', '4']]) {
      await page.getByLabel(`${knopf} Minuten`).click();
      await page.locator('.eigener-timer b', { hasText: new RegExp(`^${zeit}$`) }).waitFor();
    }
    await foto(page, 'timer-stellen');
    await page.getByText('Starten', { exact: true }).click();
    await page.getByText('4:00').waitFor();
    await page.getByLabel(/^Timer .* beenden$/).click();
    await page.getByText('Weiter').click();
    await page.getByText('Weiter').click();
    await page.getByText('Schritt 3 von 3').waitFor();
    expect(await page.locator('.zutaten li').allInnerTexts()).toEqual(['1½ Dosen\nKokosmilch', '1½\nLimette']);
    await page.getByLabel('Timer 8 Min. starten').click();
    await page.getByText('8:00').waitFor();
    await foto(page, 'kochen');
    await page.reload();
    await page.getByText('Schritt 3 von 3').waitFor();
    await page.getByText('Fertig gekocht').click();
    await page.getByText('225 g').first().waitFor();
    await foto(page, 'timer-oben');
    await page.clock.fastForward('08:05');
    await page.getByText('Fertig!').waitFor();
    await page.getByLabel(/^Timer .* beenden$/).click();
    expect(await page.locator('.timer').count()).toBe(0);
    expect(fehler).toEqual([]);
    await browser.close();
  });

  it('Rezept per Link: Fehler, holen, prüfen, übernehmen', async () => {
    const { browser, page, fehler } = await demo();
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.getByText('Von einer Webseite holen').click();
    await page.getByLabel('Adresse der Seite').fill('https://gesperrt.example.org/x');
    await page.getByText('Rezept holen').click();
    await page.getByText('Die Seite lässt sich nicht abrufen').waitFor();
    await foto(page, 'link');
    await page.getByLabel('Adresse der Seite').fill('Schau mal: https://www.example.org/risotto?x=1');
    await page.getByText('Rezept holen').click();
    await page.getByRole('heading', { name: 'Rezept prüfen' }).waitFor();
    expect(await page.getByLabel('Link zum Original').inputValue()).toBe('https://www.example.org/risotto?x=1');
    await foto(page, 'link-pruefen');
    await page.getByText('Passt so').click();
    await page.locator('.kacheln').getByText('Zitronenrisotto').waitFor();
    await page.evaluate(() => { location.hash = '#/link'; });
    await page.getByLabel('Adresse der Seite').fill('example.org/risotto/');
    await page.getByText('habt ihr schon von dieser Seite').waitFor();
    expect(fehler).toEqual([]);
    await browser.close();
  });

  it('wie eine App: Zurück, Titel im Kopf, Fenster, Wischen', async () => {
    const { browser, page, fehler } = await demo();
    const wo = () => page.evaluate(() => location.hash);
    // Zurück führt dorthin, wo man herkam, und hinterlässt keinen neuen Eintrag.
    await page.getByRole('link', { name: 'Woche', exact: true }).click();
    await page.locator('.gericht-name').first().click();
    await page.locator('.rezept').waitFor();
    await page.getByLabel('Mehr Portionen').click();
    const rezept = await wo();
    await page.getByRole('link', { name: 'Kochen' }).click();
    await page.getByText(/^Schritt 1 von/).waitFor();
    await page.getByText('Weiter').click();
    await page.getByLabel('Kochmodus beenden').click();
    await page.locator('.rezept').waitFor();
    expect(await wo()).toBe(rezept);
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.locator('.kopf.zu').waitFor();
    await foto(page, 'gerollt');
    await page.getByLabel('Zurück', { exact: true }).click();
    await page.locator('.woche').waitFor();
    expect(await wo()).toBe('#/woche');
    // Fenster: X, daneben tippen
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.getByLabel('Schließen').click();
    await page.locator('.fenster').waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.waitForTimeout(500);
    await page.mouse.click(200, 60);
    await page.locator('.fenster').waitFor({ state: 'detached' });
    // Wischen im Kochmodus; vom Rand aus nicht
    await page.evaluate(() => { location.hash = '#/kochen/demo-4:2/1'; });
    await page.getByText('Schritt 1 von 3').waitFor();
    const wische = (von, bis) => page.evaluate(([a, b]) => { const el = document.querySelector('.kochen'); const t = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(a)], changedTouches: [t(a)], bubbles: true })); el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(b)], bubbles: true })); }, [von, bis]);
    await wische(300, 100); await page.getByText('Schritt 2 von 3').waitFor();
    await wische(100, 300); await page.getByText('Schritt 1 von 3').waitFor();
    await wische(300, 100); await page.getByText('Schritt 2 von 3').waitFor();
    await wische(10, 250); await page.waitForTimeout(150);
    expect(await page.getByText('Schritt 2 von 3').count()).toBe(1);
    expect(fehler).toEqual([]);
    await browser.close();
  });

  it('320 px: nichts läuft über; Tablet und dunkel', async () => {
    const { browser, page } = await demo({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
    for (const h of ['/', '/rezept/demo-4', '/rezept/demo-4/bearbeiten', '/neu', '/link', '/karten', '/pruefen', '/einkauf/demo-1:2,demo-5:4', '/woche', '/woche/2026-12-31', '/kochen/demo-4:2/3', '/mehr']) {
      await page.evaluate((x) => { location.hash = `#${x}`; }, h);
      await page.waitForTimeout(150);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), h).toBeLessThanOrEqual(320);
      await foto(page, `schmal${h.replace(/[^a-z0-9]+/g, '-')}`);
    }
    await browser.close();
    const t = await demo({ viewport: { width: 1024, height: 768 }, colorScheme: 'dark' });
    await foto(t.page, 'tablet-liste');
    const n = await demo({ ...HANDY, colorScheme: 'dark' });
    await foto(n.page, 'nacht-liste');
    await n.page.getByText('Hähnchencurry').first().click();
    await n.page.getByText('In den Wochenplan').click();
    await n.page.waitForTimeout(300);
    await foto(n.page, 'nacht-tag');
    await n.browser.close();
    await t.page.getByText('Hähnchencurry').click();
    await t.page.getByText('Currypaste').first().waitFor();
    await foto(t.page, 'tablet-rezept');
    await t.browser.close();
  });

  it('ohne Anmeldung: nur der Login; Hülle startet offline', async () => {
    const { browser, ctx, page } = await openPage(HANDY);
    await page.goto(APP);
    await page.getByText('Code anfordern').waitFor();
    await foto(page, 'login');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await ctx.setOffline(true);
    await page.reload();
    await page.getByText('Code anfordern').waitFor();
    await browser.close();
  });
});
