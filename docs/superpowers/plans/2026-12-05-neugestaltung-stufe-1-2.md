# Neugestaltung Stufe 1+2: Grundgerüst und Grundriss – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Schwebende Leiste mit Symbolen, einheitliche Pop-ups (Blatt von unten, Bestätigung in der Mitte, Zurück-Taste schließt), neue Grundriss-Kopfzeile, Raum im Vollbild und der Tablet-Scroll-Fix.

**Architecture:** Neue kleine Bausteine `symbole.js`, `Bestaetigung.js`, `Blatt.js` und der Hook `useZurueck` in `hooks.js`; `main.js` rendert die neue Leiste, `GrundrissView.js` die neue Kopfzeile, `FloorPlan.js` bekommt den Bestand-Zustand von außen und schaltet `touch-action` je nach Zoom. Alles ohne Build, Preact + htm.

**Tech Stack:** Preact + htm (vendored), Vitest + jsdom (`npx.cmd vitest run`), Playwright (`$env:PW_CHANNEL='chrome'; npm.cmd run e2e`).

**Spec:** `docs/superpowers/specs/2026-12-05-app-neugestaltung-design.md` (Abschnitte 1 und 2; Stufen 3–7 bekommen eigene Pläne)

**Nicht in diesem Plan:** der „?“-Knopf (Hilfe) kommt mit Stufe 7; bis dahin enthält die rechte Pille nur das Zahnrad.

## Global Constraints

- Farben nur über die vorhandenen CSS-Variablen (`--accent`, `--bg`, `--card`, `--line`, `--muted`, `--warn`, `--fg`); Dunkelmodus muss lesbar bleiben.
- Knöpfe mindestens 40 px hoch, Hauptaktionen 44–50 px; Schrift mindestens 12 px, Leistenbeschriftung 11,5–12 px.
- Symbole: Strich-Symbole, `stroke-width` 2, 20–22 px, `fill="none"`, `stroke="currentColor"`.
- Löschen landet immer im Papierkorb (`api.softDelete`), Bestätigungstext „90 Tage wiederherstellbar.“.
- Keine Funktion darf verloren gehen: Etagenwahl, Filter Gewerk/Phase, Bestandsplan, Zoom am PC, Schnellfoto, Raum, Wand, Boden/Decke, Teilen, Checkliste, Foto-Ansicht.
- Nach jeder Änderung an App-Dateien `node tools/sw-version.mjs` (sonst schlägt `tests/pwa/version.test.js` fehl).
- Texte deutsch; keine Familiennamen im Repository.
- Unter Windows `npx.cmd`/`npm.cmd` statt `npx`/`npm` (Ausführungsrichtlinie).

## Review Focus

1. Zurück-Taste bei verschachtelten Ebenen (Raum offen, darin Wand-Blatt offen): erst Blatt zu, dann Raum zu, dann normale Navigation – kein Sprung auf eine andere Seite. → Test in Task 3 und e2e in Task 6.
2. Schließen per Knopf (✕, „‹ EG“) darf keinen zusätzlichen Verlaufseintrag hinterlassen (sonst braucht die Zurück-Taste danach zwei Drücke). → Test in Task 3.
3. Tablet: ungezoomter Plan lässt senkrechtes Wischen die Seite scrollen; gezoomt verschiebt ein Finger den Plan. → Test in Task 6.
4. Bestätigung „Abbrechen“ löscht nichts; Tipp auf den abgedunkelten Hintergrund wirkt wie Abbrechen. → Test in Task 2.
5. Raumansicht blendet die Leiste aus, auf anderen Seiten und in der Übersicht ist sie sichtbar. → e2e in Task 5.

---

### Task 1: Symbole, schwebende Leiste, Grundbausteine im CSS

**Files:**
- Create: `bautagebuch/js/ui/symbole.js`
- Modify: `bautagebuch/js/main.js` (TABS, `<nav class="tabs">`), `bautagebuch/css/app.css` (`.tabs`, neue `.pille`, `.karte`-Radius, Knopfgrößen)
- Test: `tests/ui/shell.test.js`

**Interfaces:**
- Produces: `export function Symbol({ name, size = 22 })` → `<svg class="symbol" aria-hidden="true">`; Namen: `grundriss`, `tagebuch`, `eingang`, `kosten`, `kamera`, `filter`, `bestand`, `hilfe`, `zahnrad`, `zurueck`. Pfade wie in den Entwürfen (`richtung-3.html`): z. B. `kamera` = `M4 8h3l2-3h6l2 3h3v11H4z` + Kreis r 4 bei (12,13); `zahnrad` = Zahnrad-Umriss + Kreis r 3; `hilfe` = Kreis r 9 + Fragezeichen.
- Produces: CSS-Klasse `.pille` (weiß/`--card`, `border-radius: 999px`, Höhe 40 px, Schatten `0 1px 4px #0001`, `gap: 12px`), `.pille.an` (Hintergrund `color-mix(in srgb, var(--accent) 15%, var(--card))`, Farbe `--accent`).
- Leiste: `nav.tabs` bleibt, jedes `a[data-route]` enthält `<${Symbol} name=${route} size=${21} />` und danach den Text; Badge bleibt `<span class="badge">`.

- [ ] **Step 1: Failing Test** in `tests/ui/shell.test.js`: `'Leiste: jeder Eintrag hat Symbol und Beschriftung'` – Shell rendern, `nav.tabs a` → 4 Stück, jedes enthält `svg.symbol`, `textContent.trim()` beginnt mit `Grundriss`/`Tagebuch`/`Eingang`/`Kosten`.
- [ ] **Step 2:** `npx.cmd vitest run tests/ui/shell.test.js` → FAIL (kein `svg.symbol`).
- [ ] **Step 3: Implementieren.** `symbole.js` anlegen; TABS-Markup anpassen. CSS: `.tabs` schwebt (`left:10px; right:10px; bottom: calc(10px + env(safe-area-inset-bottom)); border-radius:999px; height:58px; background: color-mix(in srgb, var(--card) 92%, transparent); backdrop-filter: blur(10px); box-shadow: 0 4px 20px #0002; border:0; align-items:center; justify-content:space-around`), `.tabs a` als Spalte (Symbol über Text, `font-size: 12px; line-height: 1.2; padding: 5px 10px; border-radius: 999px`), `.tabs a.aktiv` mit `.pille.an`-Hintergrund. `.view` unten Abstand `calc(58px + 30px + env(safe-area-inset-bottom))`. `button, .btn { min-height: 40px }` (statt bisher größer, falls größer gesetzt), `.karte { border-radius: 20px }`.
- [ ] **Step 4:** `npx.cmd vitest run` → PASS (auch `tests/e2e/shell.spec.js` erwartet weiter die Texte `['Grundriss','Tagebuch','Eingang','Kosten']` – Symbol hat keinen Text).
- [ ] **Step 5:** `node tools/sw-version.mjs`; Commit `feat(ui): schwebende Leiste mit Symbolen`.

### Task 2: Bestätigung in der Mitte

**Files:**
- Create: `bautagebuch/js/ui/Bestaetigung.js`
- Modify: `bautagebuch/js/ui/FotoAnsicht.js` (Zeilen 34–38), `bautagebuch/js/ui/KostenFormulare.js:64`, `bautagebuch/js/ui/Setup.js:117`, `bautagebuch/css/app.css`
- Test: `tests/ui/bestaetigung.test.js` (neu), `tests/ui/trash.test.js:22`, ggf. `tests/ui/kosten.test.js`, `tests/ui/setup.test.js` (wo `confirm` gestubbt wird)

**Interfaces:**
- Produces: `export function Bestaetigung({ titel, text = '', ja = 'Löschen', gefahr = true, onJa, onAbbrechen })` → `<div class="bestaetigung-hintergrund" onClick=onAbbrechen><div class="bestaetigung karte" role="alertdialog" aria-label=${titel}>` mit `<b>` Titel, `<p>` Text, Knöpfe „Abbrechen“ und `ja` (Klasse `gefahr` → Hintergrund `--warn`, weiße Schrift). Klick im Kasten bubbelt nicht zum Hintergrund. Escape = `onAbbrechen`.
- Texte: Foto → Titel „Foto in den Papierkorb?“, Text „90 Tage wiederherstellbar.“; Kosten-Formular → „In den Papierkorb?“, gleicher Text; Raum löschen → Titel „Raum „Name“ löschen?“, Text „Seine Fotos kommen in den Eingang.“.

- [ ] **Step 1: Failing Tests** `tests/ui/bestaetigung.test.js`:
  - `'Löschen ruft onJa'` – Klick auf Knopf „Löschen“ → `onJa` 1×, `onAbbrechen` 0×.
  - `'Abbrechen und Tipp auf den Hintergrund rufen nur onAbbrechen'` – Klick „Abbrechen“ → `onAbbrechen` 1×; Klick auf `.bestaetigung-hintergrund` → 2×; Klick auf `.bestaetigung` selbst → bleibt 2×; `onJa` nie.
  - `'Escape bricht ab'`.
  - In `trash.test.js` den Ablauf auf `click(byText(el, 'button', 'Löschen'))` (Knopf in der Foto-Ansicht) und danach `click(el.querySelector('.bestaetigung button.gefahr'))` umstellen; Erwartung (Foto im Papierkorb) bleibt.
- [ ] **Step 2:** `npx.cmd vitest run tests/ui/bestaetigung.test.js tests/ui/trash.test.js` → FAIL.
- [ ] **Step 3: Implementieren.** Komponente; die drei Stellen auf Zustand `frage` + `<${Bestaetigung}>` umstellen (kein `window.confirm` mehr für Löschen; `confirm` für „Budgets ändern?“ in `Kosten.js:144` bleibt bis Stufe 5). CSS: Hintergrund `position:fixed; inset:0; background:#0007; z-index:40; display:grid; place-items:center; padding:18px`; Kasten `max-width:360px; width:100%; text-align:center; border-radius:22px`; Knöpfe nebeneinander, gleich breit.
- [ ] **Step 4:** `npx.cmd vitest run` → PASS (Tests, die bisher `confirm` stubbten, auf Klick im Pop-up umstellen).
- [ ] **Step 5:** `node tools/sw-version.mjs`; Commit `feat(ui): Löschen fragt per Pop-up in der Mitte`.

### Task 3: Zurück-Taste schließt Ebenen (`useZurueck`) und Blatt von unten

**Files:**
- Modify: `bautagebuch/js/ui/hooks.js`
- Create: `bautagebuch/js/ui/Blatt.js`
- Modify: `bautagebuch/css/app.css`
- Test: `tests/ui/hooks.test.js`, `tests/ui/blatt.test.js` (neu)

**Interfaces:**
- Produces: `export function useZurueck(aktiv: boolean, schliessen: () => void): () => void` – Wird `aktiv` true: `history.pushState({ ebene: id }, '')` (id eindeutig je Hook-Instanz). `popstate` mit `history.state?.ebene !== id` (eigene Ebene wurde verlassen) → `schliessen()`. Rückgabe `zu()`: zum Schließen per Knopf; ist `history.state?.ebene === id`, ruft sie `history.back()` (die eigene Ebene wird abgebaut, `schliessen` kommt dann über `popstate`), sonst direkt `schliessen()`. Der Hash (Router) bleibt unberührt.
- Produces: `export function Blatt({ titel, untertitel = '', onClose, children })` – `<div class="blatt-hintergrund">` + `<section class="blatt" role="dialog" aria-label=${titel}>` mit `.griff`, Kopf (`<b>` Titel, `.untertitel`, ✕ `aria-label="Schließen"`), Inhalt. Schließt über `useZurueck(true, onClose)`: ✕, Tipp auf Hintergrund, Escape und Ziehen am Griff um > 80 px nach unten rufen `zu()`.

- [ ] **Step 1: Failing Tests:**
  - `hooks.test.js` `'useZurueck: Zurück-Taste schließt die Ebene'` – Testkomponente mit `aktiv=true` mounten → `history.length` +1; `history.back()`; `await vi.waitFor(() => expect(schliessen).toHaveBeenCalledTimes(1))`.
  - `'useZurueck: verschachtelt schließt erst die innere Ebene'` – zwei Instanzen (außen, innen) aktiv; `history.back()` → nur `innen` geschlossen; erneut `history.back()` → `aussen` geschlossen.
  - `'useZurueck: Schließen per Knopf hinterlässt keinen Verlaufseintrag'` – `history.length` vor dem Öffnen merken = L; öffnen; `zu()` → `schliessen` 1×, `history.state?.ebene` undefined.
  - `blatt.test.js` `'Blatt: ✕ und Hintergrund schließen, Inhalt nicht'` – Klick ✕ → `onClose` (nach `waitFor`), Klick auf `.blatt` → kein weiterer Aufruf.
- [ ] **Step 2:** `npx.cmd vitest run tests/ui/hooks.test.js tests/ui/blatt.test.js` → FAIL.
- [ ] **Step 3: Implementieren.** CSS: `.blatt-hintergrund { position:fixed; inset:0; background:#0006; z-index:30 }`, `.blatt { position:fixed; left:0; right:0; bottom:0; max-height:85dvh; overflow:auto; background:var(--card); border-radius:26px 26px 0 0; padding:10px 16px calc(18px + env(safe-area-inset-bottom)); z-index:31 }`, `.griff { width:40px; height:5px; border-radius:3px; background:var(--line); margin:0 auto 10px }`; ab 700 px Breite `.blatt { left:50%; width:560px; transform:translateX(-50%) }`.
- [ ] **Step 4:** `npx.cmd vitest run` → PASS.
- [ ] **Step 5:** `node tools/sw-version.mjs`; Commit `feat(ui): Blatt von unten, Zurück-Taste schließt Ebenen`.

### Task 4: Grundriss-Kopfzeile, schwebende Kamera, Zoom-Knöpfe nur am PC

**Files:**
- Modify: `bautagebuch/js/ui/GrundrissView.js` (Kopf, Filter), `bautagebuch/js/ui/FloorPlan.js` (Bestand von außen, Kopf-Markup Zeilen 137–144), `bautagebuch/css/app.css`
- Test: `tests/ui/grundriss.test.js` (neu, Aufbau wie `tests/ui/offline.test.js`/`capture.test.js` mit `createMemoryApi`), `tests/ui/floorplan.test.js` (Test „Bestandsplan-Schalter …“ wandert in `grundriss.test.js`), `tests/e2e/floorplan.spec.js` (Filter-Schritte)

**Interfaces:**
- Consumes: `Symbol` (Task 1), `.pille` (Task 1).
- Produces: `FloorPlan` bekommt Prop `bestand = false` (statt eigenem Zustand) und rendert keinen `.bestand-schalter` mehr.
- Kopf in `GrundrissView` (Übersicht): `<select class="pille etage" aria-label="Etage">` · `<div class="pille werkzeuge">` mit `<button class="filter-knopf" aria-label="Filter" aria-expanded aria-pressed=${gefiltert}>` (Symbol `filter`) und – nur bei `etage.bestand_key` – `<button class="bestand-schalter" aria-label="Bestandsplan" aria-pressed=${bestand}>` (Symbol `bestand`) · `<span class="flex1">` · `<a class="pille einstellungen" href="#/einrichtung" aria-label="Einstellungen">` (Symbol `zahnrad`). Gedrückte Knöpfe (`aria-pressed="true"`) hellgrün hinterlegt.
- Filter-Menü: `<div class="menue" role="menu">` direkt unter der Pille (absolut positioniert), Überschriften „Gewerk“, „Phase“, je eine Liste von `<button role="menuitemradio" aria-checked>` mit „Alle Gewerke“/„Alle Phasen“ zuerst und ✓ beim gewählten Eintrag. Tipp außerhalb oder Escape schließt. Die bisherigen `select[aria-label="Filter Gewerk|Phase"]` und `.filter-schalter` entfallen.
- Schnellfoto: `button.schnellfoto.fab` mit `aria-label="Schnellfoto"` (Symbol `kamera`, 58 px rund, `position:fixed; right:16px; bottom: calc(58px + 24px + env(safe-area-inset-bottom))`), nur in der Übersicht (nicht in der Raumansicht, die hat ab Task 5 ihre eigene Kamera).
- Zoom: `.zoom`-Knöpfe bleiben im DOM, CSS `@media (pointer: coarse) { .grundriss .zoom { display:none } }`.

- [ ] **Step 1: Failing Tests** in `grundriss.test.js` (Demo-Daten mit einer Etage, zwei Gewerken, Bestandsplan):
  - `'Kopf: Etage, Filter, Bestand, Einstellungen'` – vorhanden: `select.etage`, `button.filter-knopf`, `button.bestand-schalter`, `a.einstellungen[href="#/einrichtung"]`.
  - `'Bestandsplan-Schalter nur mit Bestandsplan'` – Etage ohne `bestand_key` → kein `.bestand-schalter`; Klick (mit Bestandsplan) → `aria-pressed="true"` und `img.plan-bestand` vorhanden.
  - `'Filter-Menü: Gewerk wählen dimmt Räume, Knopf zeigt aktiv'` – Klick `.filter-knopf` → `.menue` sichtbar; Klick auf Gewerk „Elektro“ → `.filter-knopf[aria-pressed="true"]`, Raumknöpfe ohne Elektro-Fotos haben `gedimmt`; Klick „Alle Gewerke“ → `aria-pressed="false"`.
  - `'Filter-Menü schließt mit Escape'`.
  - `floorplan.test.js`: alten Bestand-Test löschen; `'Bestand kommt von außen'` – `bestand=${true}` mit `bestandUrl` → `img.plan-bestand` da.
- [ ] **Step 2:** `npx.cmd vitest run tests/ui/grundriss.test.js tests/ui/floorplan.test.js` → FAIL.
- [ ] **Step 3: Implementieren** wie unter Interfaces. `FloorPlan` rendert `kopf` weiter oben; Zoom-Knöpfe und Schnellfoto bleiben in `FloorPlan` (Schnellfoto bekommt Klasse `fab`, nur `!aktiverRaum`).
- [ ] **Step 4:** `npx.cmd vitest run` → PASS; e2e `floorplan.spec.js` „Hochformat: Filter …“ auf Menü umstellen (Klick `.filter-knopf`, dann `role=menuitemradio` „Alle Gewerke“ sichtbar), dann `$env:PW_CHANNEL='chrome'; npm.cmd run e2e` → PASS.
- [ ] **Step 5:** `node tools/sw-version.mjs`; Commit `feat(grundriss): Kopfzeile mit Filter-Menü, schwebende Kamera`.

### Task 5: Raum im Vollbild, Wand-Fotos im Blatt

**Files:**
- Modify: `bautagebuch/js/ui/GrundrissView.js` (Raumwahl, `WandMitFotos`), `bautagebuch/js/ui/FloorPlan.js` (Kopf in Raumansicht), `bautagebuch/js/ui/StellePanel.js`, `bautagebuch/css/app.css`
- Test: `tests/ui/grundriss.test.js`, `tests/ui/floorplan.test.js:86-90`, `tests/e2e/floorplan.spec.js`

**Interfaces:**
- Consumes: `useZurueck` (Task 3), `Blatt` (Task 3), `Symbol` (Task 1).
- Raumansicht-Kopf in `FloorPlan`: `<button class="pille zurueck">‹ ${etage.name}</button>` · `<b class="pille raumname flex1">` · `<button class="raumkamera" aria-label="Foto im Raum">` (Symbol `kamera`, grün `--accent`, 44 px rund) → ruft `onQuickPhoto` (wie heute der Schnellfoto-Knopf in der Raumansicht).
- In `GrundrissView`: `const zuRaum = useZurueck(!!raum, () => { setRaum(null); setWand(null); })`; „‹ EG“ ruft `zuRaum()`; `FloorPlan.onRoom(null)` ebenso.
- Leiste aus: CSS `.view[data-route="grundriss"]:has(.plan-rahmen.raumansicht) ~ .tabs { display:none }`.
- `StellePanel` wird im `Blatt` gezeigt: `WandMitFotos` rendert `<${Blatt} titel=${titel} untertitel=${'N Fotos'} onClose=${onClose}>` mit dem bisherigen Inhalt ohne eigenen Kopf (`StellePanel` bekommt Prop `ohneKopf`); Knopf „📷 Foto aufnehmen“ (`button.primaer`, volle Breite), darunter Teilen/Checkliste wie bisher.

- [ ] **Step 1: Failing Tests:**
  - `floorplan.test.js` „Raumansicht: … führt zurück“: Text des Knopfs ist jetzt `‹ ${etage.name}`; Klick → `onRoom(null)`.
  - `floorplan.test.js` `'Raumansicht: eigene Kamera, kein schwebender Knopf'` – `aktiverRaum=${bad}` → `button.raumkamera` vorhanden und ruft `onQuickPhoto`; kein `button.fab`.
  - `grundriss.test.js` `'Zurück-Taste schließt erst die Wand, dann den Raum'` – Raumknopf klicken, Wand klicken → `.blatt` da; `history.back()` → `.blatt` weg, Raumansicht noch da; `history.back()` → Raumknöpfe wieder da.
  - e2e `floorplan.spec.js` `'Raum im Vollbild: Leiste weg, ‹ EG zurück'` – 390×800 `?demo`, ersten `[data-raumknopf]` klicken → `.tabs` nicht sichtbar; Klick `.zurueck` → `.tabs` sichtbar, `page.url()` unverändert gegenüber vorher.
- [ ] **Step 2:** `npx.cmd vitest run tests/ui/floorplan.test.js tests/ui/grundriss.test.js` → FAIL.
- [ ] **Step 3: Implementieren** wie unter Interfaces.
- [ ] **Step 4:** `npx.cmd vitest run` und `$env:PW_CHANNEL='chrome'; npm.cmd run e2e` → PASS.
- [ ] **Step 5:** `node tools/sw-version.mjs`; Commit `feat(grundriss): Raum im Vollbild, Wandfotos als Blatt`.

### Task 6: Tablet – Plan begrenzt, Seite scrollbar

**Files:**
- Modify: `bautagebuch/js/ui/FloorPlan.js` (Stil von `.plan-rahmen`/`.plan-inhalt`), `bautagebuch/css/app.css` (Zeilen 45–46)
- Test: `tests/ui/floorplan.test.js`, `tests/e2e/floorplan.spec.js`

**Interfaces:**
- `touch-action` wird inline gesetzt: `.plan-rahmen` und `.plan-inhalt` bekommen `touch-action: ${ansicht.s > 1 ? 'none' : 'pan-y'}` (CSS-Regel `touch-action:none` an beiden Klassen entfernen). Zwei-Finger-Zoom und Ein-Finger-Verschieben im gezoomten Plan bleiben wie heute.
- Höhe im Hochformat (alle Breiten, Übersicht und Raumansicht): `.plan-rahmen { width: min(100%, calc((100dvh - 330px - env(safe-area-inset-bottom)) * var(--seiten, 1.4))); margin: 0 auto }` mit Untergrenze `min-width: min(100%, 280px)`; die Querformat-Regel (`max-height: 500px`) bleibt und gewinnt.

- [ ] **Step 1: Failing Tests:**
  - `floorplan.test.js` `'ungezoomt darf die Seite scrollen, gezoomt nicht'` – `.plan-inhalt` `style.touchAction` = `pan-y`; nach zweimal „Vergrößern“ = `none`.
  - e2e `'Tablet: Raumknöpfe ohne Scrollen sichtbar, Seite scrollbar'` – Viewport 820×1180, `?demo`: `.raumknoepfe` Bounding-Box-Unterkante ≤ 1180 − 90 (über der Leiste); `.plan-rahmen` Höhe < 1180 − 330 + 5; `getComputedStyle(.plan-inhalt).touchAction` = `pan-y`.
- [ ] **Step 2:** `npx.cmd vitest run tests/ui/floorplan.test.js` → FAIL.
- [ ] **Step 3: Implementieren.**
- [ ] **Step 4:** `npx.cmd vitest run` und `$env:PW_CHANNEL='chrome'; npm.cmd run e2e` → alles PASS.
- [ ] **Step 5:** `node tools/sw-version.mjs`; Commit `fix(grundriss): Tablet – Plan begrenzt, Seite scrollbar`. Danach Bildschirmfotos (Handy 390×844, Tablet 820×1180, Dunkelmodus) aus der Vorschau für Marvin; Push erst nach seiner Freigabe (Push = Veröffentlichung).
