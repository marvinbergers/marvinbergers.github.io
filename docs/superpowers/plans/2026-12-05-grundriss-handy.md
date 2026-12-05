# Grundriss auf dem Handy – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Räume auf dem Handy mit einem Tipp sicher erreichen: Ein-Finger-Verschieben im gezoomten Plan, Raumknöpfe unter dem Plan (Hochformat), bildschirmfüllender Plan im Querformat.

**Architecture:** Alles in der bestehenden Preact/htm-App ohne Build. `FloorPlan.js` bekommt Ein-Finger-Verschieben und die Raumknopf-Zeile; `GrundrissView.js` klappt die Filter ein; `main.js` markiert die aktive Seite, damit CSS im Querformat die Leiste nur auf dem Grundriss ausblendet.

**Tech Stack:** Preact + htm (vendored), Vitest + jsdom (UI-Tests), Playwright über `npm run e2e`.

**Spec:** `docs/superpowers/specs/2026-12-05-grundriss-handy-design.md`

## Global Constraints

- Tipp/Verschieben-Schwelle: **8 px** Bewegung; darunter ist es ein Tipp.
- Ein Finger verschiebt nur bei Maßstab **> 1**; ungezoomt verschiebt er nichts.
- Raumknöpfe: alphabetisch (`localeCompare` mit `'de'`), Text „Name“ bzw. „Name Zahl“ (Zahl aus `raumZahlen`, nur wenn > 0); nur Räume mit `ecken.length >= 3`; ausgeblendet in der Raumansicht.
- Querformat = `@media (orientation: landscape) and (max-height: 500px)`; gilt nur für die Seite `grundriss`.
- Raum-Editor und Passpunkte (Einrichtung) bleiben unverändert.
- Nach jeder Änderung an App-Dateien `node tools/sw-version.mjs` (sonst schlägt `tests/pwa/version.test.js` fehl).
- Texte deutsch; keine Familiennamen im Repository.

## Review Focus

1. Verschieben, das über einem Raum endet, darf den Raum **nicht** öffnen (Browser schickt nach `pointerup` ein `click`). → Test in Task 1.
2. Zwei Finger nacheinander aufsetzen, während einer schon verschiebt: Zoom muss übernehmen, kein Sprung. → Test in Task 1.
3. Verschieben über den Planrand hinaus: Plan darf nicht ganz aus dem Rahmen verschwinden (begrenzen auf `x ∈ [w − w·s, 0]`, `y ∈ [h − h·s, 0]`). → Test in Task 1.
4. Gefilterter Plan: Raumknöpfe ohne passende Fotos gedimmt wie die Punkte. → Test in Task 2.
5. Querformat auf anderen Seiten (Tagebuch, Kosten): Leiste muss sichtbar bleiben. → e2e in Task 3.

---

### Task 1: Ein Finger verschiebt den gezoomten Plan

**Files:**
- Modify: `bautagebuch/js/ui/FloorPlan.js` (Funktionen `down`, `move`, `up`, `tipp`)
- Test: `tests/ui/floorplan.test.js`

**Interfaces:**
- Produces: unverändertes `FloorPlan`-API; intern ein Ref `zug = { id, start:{x,y}, ansicht, bewegt:boolean }`.

- [ ] **Step 1: Failing Tests** in `describe('FloorPlan mit Räumen')` (Hilfsfunktion `zeiger(flaeche, typ, x, y, id=1)` analog zum bestehenden Test „kein Ziehen mehr“; Zoom vorher über zweimal Klick auf `button[aria-label=Vergrößern]`, Rahmen-Maße per `clientWidth/clientHeight = 1000` stubben):
  - `'gezoomt: ein Finger verschiebt den Plan'` – down (500,500), move (400,450), up → `style.transform` von `.plan-inhalt` enthält `translate(` mit x um −100 und y um −50 gegenüber vorher.
  - `'Verschieben, das über einem Raum endet, öffnet ihn nicht'` – gezoomt, down/move 50 px/up, danach `click` am Endpunkt über Bad → `cb.onRoom` nicht aufgerufen.
  - `'Bewegung unter 8 px bleibt ein Tipp'` – gezoomt, down/move 5 px/up, `click` über Bad → `onRoom` aufgerufen.
  - `'ungezoomt verschiebt ein Finger nichts'` – down/move 200 px/up → `transform` unverändert `translate(0px, 0px) scale(1)`.
  - `'Verschieben bleibt im Rahmen'` – gezoomt (s = 1.96), move um +5000 px → x = 0, y = 0; move um −5000 → x = 1000 − 1000·1.96.
  - `'zweiter Finger während des Verschiebens übernimmt den Zoom'` – Finger 1 down/move, Finger 2 down, beide move auseinander → Maßstab steigt, `onRoom` nie aufgerufen.
- [ ] **Step 2:** `npx vitest run tests/ui/floorplan.test.js` → die neuen Tests FAIL.
- [ ] **Step 3: Implementieren.** `down`: bei genau einem Zeiger `zug` setzen; bei zwei Zeigern `zug = null`, Pinch wie bisher. `move`: ohne Pinch und mit `zug` → Abstand ≥ 8 px setzt `bewegt = true` und `gezoomt.current = true` (bestehende Klick-Sperre); nur wenn `ansicht.s > 1` `setAnsicht` mit `begrenze({s, x, y})` – neue reine Funktion `begrenze(ansicht, w, h)` in derselben Datei, auch für Pinch und `zoom()` verwenden. `up`: `zug = null`. `setPointerCapture` auf `down` (try/catch, jsdom kennt es nicht).
- [ ] **Step 4:** `npx vitest run tests/ui/floorplan.test.js` → PASS.
- [ ] **Step 5: Commit** `feat(grundriss): ein Finger verschiebt den gezoomten Plan`

### Task 2: Raumknöpfe unter dem Plan, Filter eingeklappt

**Files:**
- Modify: `bautagebuch/js/ui/FloorPlan.js` (Rückgabe-Markup), `bautagebuch/js/ui/GrundrissView.js` (Filter, Hinweis), `bautagebuch/css/app.css`
- Test: `tests/ui/floorplan.test.js`

**Interfaces:**
- Consumes: bestehende Props `raeume`, `raumZahlen`, `gedimmt`, `aktiverRaum`, `onRoom`.
- Produces: `<div class="raumknoepfe">` mit `<button data-raumknopf=${id}>`, gedimmt per Klasse `gedimmt`. In `GrundrissView`: `<button class="filter-schalter" aria-expanded>Filter</button>`, Selects nur bei offenem Zustand.

- [ ] **Step 1: Failing Tests**:
  - `'Raumknöpfe alphabetisch mit Fotozahl'` – Setup (Bad 3 Fotos, Küche 0) → Texte der `[data-raumknopf]` = `['Bad 3', 'Küche']`.
  - `'Raumknopf öffnet den Raum'` – Klick auf Küche-Knopf → `onRoom(kueche)`.
  - `'Raumknöpfe fehlen in der Raumansicht und für Räume ohne Fläche'` – `aktiverRaum=${bad}` → keine `.raumknoepfe`; Raum ohne `ecken` → kein Knopf.
  - `'gefiltert: Raumknopf ohne passende Fotos gedimmt'` – `gedimmt=${new Set(['ku'])}` → Küche-Knopf hat Klasse `gedimmt`.
  - Das Einklappen der Filter prüft der e2e-Test in Task 3 („Hochformat: Filter eingeklappt …“).
- [ ] **Step 2:** Tests laufen → FAIL.
- [ ] **Step 3: Implementieren.** Zeile nach `.plan-rahmen` rendern, wenn `!aktiverRaum`. Hinweis „Raum antippen, dann die Wand.“ entfernen. In `GrundrissView` Zustand `filterOffen` (Start `false`; aktiver Filter bleibt beim Zuklappen wirksam, Schalter zeigt dann „Filter ●“). CSS: `.raumknoepfe { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px }`, Knöpfe mindestens 44 px hoch, `.gedimmt { opacity:.4 }`.
- [ ] **Step 4:** `npx vitest run` → PASS (inkl. bestehender Test „Übersicht: je Raum nur ein schlichter Punkt“ – Raumknöpfe liegen außerhalb `.plan-inhalt`, ggf. Selektor des Tests darauf eingrenzen).
- [ ] **Step 5: Commit** `feat(grundriss): Raumknöpfe unter dem Plan, Filter eingeklappt`

### Task 3: Querformat – Plan füllt den Bildschirm

**Files:**
- Modify: `bautagebuch/js/main.js` (`<main class="view" data-route=${name}>`), `bautagebuch/css/app.css`, `bautagebuch/sw.js` (per Werkzeug)
- Test: `tests/e2e/floorplan.spec.js`, `tests/ui/shell.test.js`

**Interfaces:**
- Produces: Attribut `data-route` auf `main.view`; CSS-Regeln unter `@media (orientation: landscape) and (max-height: 500px)`:
  `.view[data-route="grundriss"] ~ .tabs { display:none }`, `.view[data-route="grundriss"] { padding-bottom: env(safe-area-inset-bottom) }`, `.view[data-route="grundriss"] .raumknoepfe { display:none }`, `.view[data-route="grundriss"] .plan-rahmen` Höhe `calc(100dvh − Kopfzeile)` mit Plan darin zentriert eingepasst (Breite aus Seitenverhältnis, `max-width:100%`).

- [ ] **Step 1: Failing Tests:**
  - `shell.test.js`: `'main trägt die aktive Seite'` → `main.view` hat `data-route="grundriss"`.
  - e2e `'Querformat: Plan füllt die Höhe, Leiste weg; auf anderen Seiten bleibt sie'` – Viewport 844×390, `?demo`: `.tabs` nicht sichtbar, `.plan-rahmen` Höhe ≥ 390 − 80; dann `#/tagebuch` → `.tabs` sichtbar.
  - e2e `'Hochformat: Filter eingeklappt, Raumknopf öffnet Raum'` – 390×800: Gewerk-Select nicht sichtbar, Klick auf „Filter“ zeigt ihn; Klick auf ersten `[data-raumknopf]` → Wandknöpfe erscheinen.
  - e2e `'Ein Finger verschiebt nach dem Zoomen'` – zweimal „Vergrößern“, `page.mouse` down/move 100 px/up → Bounding-Box von `.plan-inhalt` um ~100 px verschoben, keine Raumansicht geöffnet.
- [ ] **Step 2:** `npx vitest run tests/ui/shell.test.js` und `npm run e2e` → neue Tests FAIL.
- [ ] **Step 3: Implementieren** wie unter Interfaces.
- [ ] **Step 4:** `node tools/sw-version.mjs`, dann `npx vitest run` und `npm run e2e` → alles PASS.
- [ ] **Step 5: Commit** `feat(grundriss): Querformat füllt den Bildschirm` – danach Marvin fragen, ob gepusht werden soll (Push = Veröffentlichung auf GitHub Pages).
