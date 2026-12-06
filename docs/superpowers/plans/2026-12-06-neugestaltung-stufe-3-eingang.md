# Neugestaltung Stufe 3: Eingang – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eingang mit großen Fotos (zwei pro Reihe), Tipp öffnet das Foto im Vollbild (wischen, einsortieren, löschen), „Auswählen“ für mehrere Fotos mit Haken, Einsortieren und Papierkorb.

**Architecture:** `Inbox.js` bekommt einen Auswahlmodus und eine Aktionsleiste; neue Komponente `EingangVollbild.js` zeigt ein Foto groß. Beide nutzen die Bausteine aus Stufe 1+2 (`Bestaetigung`, `useZurueck`, `Symbol`, `.pille`). Der bestehende Ablauf „Wand wählen → Gewerk/Phase“ (`WandWaehlen`, `CategoryPicker`, `assignFotos`) bleibt unverändert.

**Tech Stack:** Preact + htm (vendored), Vitest + jsdom (`npx.cmd vitest run`), Playwright (`$env:PW_CHANNEL='chrome'; npm.cmd run e2e`).

**Spec:** `docs/superpowers/specs/2026-12-05-app-neugestaltung-design.md` (Abschnitt 4 Eingang, Abschnitt 1 Grundgerüst)

## Global Constraints

- Farben nur über CSS-Variablen; Dunkelmodus lesbar. Vollbild-Hintergrund `#111` (fest, auch im hellen Modus).
- Knöpfe mindestens 40 px, Hauptaktionen 44–50 px; Schrift mindestens 12 px.
- Löschen = `api.softDelete('fotos', id)` nach `Bestaetigung`; Text „90 Tage wiederherstellbar.“.
- Keine Funktion darf verloren gehen: Fotos importieren, geteilte Fotos übernehmen (Android), Meldungen, Hinweis auf wartende Uploads, mehrere Fotos auf einmal einsortieren.
- Neue Module in die Vorab-Liste von `bautagebuch/sw.js`; nach jeder Änderung an App-Dateien `node tools/sw-version.mjs`.
- Texte deutsch; keine Familiennamen im Repository. Windows: `npx.cmd`/`npm.cmd`.

## Review Focus

1. Letztes Foto im Vollbild gelöscht → Vollbild schließt, Liste leer („Alles einsortiert.“), kein Fehler. → Test in Task 2.
2. Foto aus der Mitte gelöscht → Vollbild zeigt das nächste (bzw. vorherige, wenn es das letzte war), Zähler stimmt. → Test in Task 2.
3. Auswahlmodus beenden („Fertig“) leert die Auswahl; Tipp ohne Auswahlmodus öffnet das Vollbild statt zu markieren. → Test in Task 1.
4. Zurück-Taste im Vollbild schließt nur das Vollbild, nicht die Seite. → Test in Task 2.
5. Mehrere löschen fragt einmal mit Anzahl („3 Fotos in den Papierkorb?“) und löscht alle gewählten. → Test in Task 1.

---

### Task 1: Raster mit zwei Fotos pro Reihe, Auswahlmodus, mehrere löschen

**Files:**
- Modify: `bautagebuch/js/ui/Inbox.js` (Hauptansicht ab `return html\`<div>` bis Ende von `Inbox`), `bautagebuch/css/app.css`
- Test: `tests/ui/inbox.test.js`

**Interfaces:**
- Consumes: `Bestaetigung({ titel, text, ja, onJa, onAbbrechen })`, `Symbol({ name })`, Klasse `.pille`.
- Kopf: `<div class="eingang-kopf">` mit `<h2>Eingang${n ? ` · ${n}` : ''}</h2>`, `<span class="flex1">`, `<button class="pille importieren">Importieren</button>` (bisheriger „Fotos importieren“-Ablauf) und `<button class="pille auswaehlen" aria-pressed=${auswahl}>${auswahl ? 'Fertig' : 'Auswählen'}</button>` (nur wenn Fotos da sind).
- Raster: `<div class="eingang-raster">` (2 Spalten, `gap: 8px`, Kacheln quadratisch, `border-radius: 14px`); jede Kachel `<button class="kachel" data-foto=${id} aria-pressed=${markiert}>` mit `<img>` und Marken wie bisher. Ab 700 px Breite 3 Spalten.
- Zustand `auswahl: boolean`. Ohne Auswahlmodus: Tipp ruft `setOffen(id)` (Vollbild, Task 2; in Task 1 nur der Zustand). Im Auswahlmodus: Tipp schaltet den Haken; markierte Kachel zeigt oben rechts einen grünen Kreis mit ✓ (`.kachel[aria-pressed="true"]::after`). „Fertig“ beendet den Modus und leert `markiert`.
- Aktionsleiste (nur im Auswahlmodus mit ≥ 1 Markierung): `<div class="eingang-aktionen">` fest über der Leiste (`bottom: calc(58px + 22px + env(safe-area-inset-bottom))`) mit `<button class="primaer einsortieren">Einsortieren (N)</button>` (→ `setSchritt('stelle')` wie bisher) und `<button class="papierkorb" aria-label="In den Papierkorb">` (Symbol-frei: „🗑“) → `Bestaetigung` Titel `${N} ${N === 1 ? 'Foto' : 'Fotos'} in den Papierkorb?`, Text „90 Tage wiederherstellbar.“ → `softDelete` für alle, `markiert` leeren, `d.reload()`.

- [ ] **Step 1: Failing Tests** in `tests/ui/inbox.test.js`:
  - Bestehenden Test „zeigt nur nicht einsortierte Fotos und sortiert mehrere auf einmal ein“ anpassen: vor dem Markieren `await click(el.querySelector('button.auswaehlen'))`; Rest unverändert (`Einsortieren (2)`).
  - `'ohne Auswahlmodus markiert ein Tipp nicht'` – Klick auf `[data-foto="f1"]` → `aria-pressed` bleibt `false`, kein `.eingang-aktionen`.
  - `'Fertig beendet den Auswahlmodus und leert die Auswahl'` – Auswählen, f1 markieren, Klick `.auswaehlen` (Text „Fertig“) → Text wieder „Auswählen“, f1 `aria-pressed="false"`, kein `.eingang-aktionen`.
  - `'mehrere in den Papierkorb'` – drei Fotos, Auswählen, f1+f2 markieren, Klick `.eingang-aktionen .papierkorb` → `[role="alertdialog"]` Titel „2 Fotos in den Papierkorb?“; Klick `.bestaetigung button.gefahr` → `api.list('fotos')` enthält nur f3, `api.listDeleted('fotos')` 2 Einträge, nur noch 1 `[data-foto]`.
  - `'Kopf zeigt die Zahl'` – zwei Fotos im Eingang → `h2` Text „Eingang · 2“.
- [ ] **Step 2:** `npx.cmd vitest run tests/ui/inbox.test.js` → neue Tests FAIL.
- [ ] **Step 3: Implementieren** wie unter Interfaces; alte `.thumbs.auswahl`-Darstellung und der schwebende „Einsortieren“-Knopf im Eingang entfallen (Klassen in anderen Dateien, z. B. `Share.js`, bleiben unangetastet).
- [ ] **Step 4:** `npx.cmd vitest run` → PASS; `$env:PW_CHANNEL='chrome'; npm.cmd run e2e` → PASS (smoke zählt `[data-foto]`).
- [ ] **Step 5:** `node tools/sw-version.mjs`; Commit `feat(eingang): große Fotos, Auswahlmodus, mehrere löschen`.

### Task 2: Foto im Vollbild – wischen, einsortieren, löschen

**Files:**
- Create: `bautagebuch/js/ui/EingangVollbild.js`
- Modify: `bautagebuch/js/ui/Inbox.js`, `bautagebuch/css/app.css`, `bautagebuch/sw.js` (Vorab-Liste)
- Test: `tests/ui/eingang-vollbild.test.js` (neu), `tests/ui/inbox.test.js`

**Interfaces:**
- Consumes: `useZurueck(aktiv, schliessen)`, `useUrls(api, keys)`, `Bestaetigung`.
- Produces: `export function EingangVollbild({ fotos, startId, onClose, onEinsortieren, onLoeschen })`
  - `fotos`: Liste wie im Eingang (sortiert); `startId`: Foto, das zuerst gezeigt wird.
  - Zeigt `<div class="vollbild" role="dialog" aria-label="Foto">`: oben `button.schliessen` „✕“ (`aria-label="Schließen"`, ruft `zu()` aus `useZurueck(true, onClose)`), Mitte Zähler `.zaehler` „i / n“, rechts Aufnahmezeit `.zeit` (`aufgenommen_am` als „TT.MM. HH:MM“, Europe/Berlin; fehlt sie: `tag` als „TT.MM.“); Bild `img.vollbild-bild` aus `key_bild` (solange nicht geladen: `key_vorschau`), `object-fit: contain`.
  - Wischen: `pointerdown`/`pointerup` auf dem Bild, waagerechter Weg > 50 px → nächstes (nach links gewischt) bzw. vorheriges Foto; Tasten `ArrowRight`/`ArrowLeft` ebenso; an den Enden bleibt es stehen. Hinweis `.wischhinweis` „‹ wischen für das nächste Foto ›“ nur bei mehr als einem Foto.
  - Unten `button.primaer` „Einsortieren …“ → `onEinsortieren(foto)`; `button` „In den Papierkorb“ → `Bestaetigung` („Foto in den Papierkorb?“, „90 Tage wiederherstellbar.“) → `await onLoeschen(foto)`; danach das nächste Foto (bzw. das vorherige, wenn es das letzte war); war es das einzige → `onClose()`.
- In `Inbox`: Zustand `offen` (Foto-ID oder `null`); Kachel-Tipp ohne Auswahlmodus setzt ihn. `onEinsortieren(foto)` → `setOffen(null); setMarkiert(new Set([foto.id])); setSchritt('stelle')`. `onLoeschen(foto)` → `api.softDelete('fotos', foto.id)` und `d.reload()`.
- CSS: `.vollbild { position: fixed; inset: 0; z-index: 36; background: #111; color: #fff; display: flex; flex-direction: column }`, Kopfzeile mit `padding-top: max(12px, env(safe-area-inset-top))`, Bild `flex: 1; min-height: 0; width: 100%; object-fit: contain`, unten Knöpfe untereinander (volle Breite, rund), „In den Papierkorb“ hell (`#2a2a2a`, weiße Schrift). Bestätigung (z 40) liegt darüber.

- [ ] **Step 1: Failing Tests** `tests/ui/eingang-vollbild.test.js` (drei Fotos a, b, c; `mount` ohne API-Provider genügt nicht – mit `ApiContext.Provider` und `createMemoryApi`):
  - `'zeigt Zähler und Zeit, wischen blättert'` – `startId='b'` → `.zaehler` „2 / 3“; Wischen nach links (pointerdown x=300, pointerup x=200 auf `img.vollbild-bild`) → „3 / 3“; erneut nach links → bleibt „3 / 3“; `ArrowLeft` → „2 / 3“.
  - `'Löschen aus der Mitte zeigt das nächste Foto'` – `startId='b'`, Klick „In den Papierkorb“, Klick `.bestaetigung button.gefahr` → `onLoeschen` mit Foto b; danach Zähler „2 / 2“ und es wird Foto c gezeigt (Prop `fotos` vom Test nach dem Löschen ohne b neu gerendert, wie es `Inbox` nach `reload` tut).
  - `'Löschen des einzigen Fotos schließt'` – ein Foto, löschen → `onClose` aufgerufen (`vi.waitFor`).
  - `'Einsortieren gibt das gezeigte Foto weiter'` – `startId='a'`, Klick „Einsortieren …“ → `onEinsortieren` mit Foto a.
  - `'Zurück-Taste schließt nur das Vollbild'` – `history.back()` → `onClose` (per `vi.waitFor`), `location.hash` unverändert.
  - In `inbox.test.js` `'Tipp öffnet das Foto groß, Einsortieren startet die Wandwahl'` – Klick auf `[data-foto="f1"]` → `.vollbild` da; Klick „Einsortieren …“ → `.vollbild` weg, `.plan-inhalt` (Wandwahl) da.
- [ ] **Step 2:** `npx.cmd vitest run tests/ui/eingang-vollbild.test.js tests/ui/inbox.test.js` → FAIL.
- [ ] **Step 3: Implementieren** wie unter Interfaces; `'js/ui/EingangVollbild.js'` in `sw.js` eintragen.
- [ ] **Step 4:** `npx.cmd vitest run` und `$env:PW_CHANNEL='chrome'; npm.cmd run e2e` → PASS.
- [ ] **Step 5:** `node tools/sw-version.mjs`; Commit `feat(eingang): Foto im Vollbild mit Wischen, Einsortieren und Löschen`. Danach Bildschirmfotos (Handy 390×844, hell und dunkel) aus der Vorschau für Marvin; Push erst nach seiner Freigabe.
