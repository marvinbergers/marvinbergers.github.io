# Neugestaltung Stufe 6 – Einstellungen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Die Einrichtung wird zur Seite „Einstellungen“: gruppierte Liste mit Symbol, Titel, grauer Unterzeile und „›“; jede Zeile führt auf eine Unterseite mit den heutigen Formularen; Löschen fragt immer mit Bestätigung in der Mitte.

**Architecture:** `#/einrichtung` zeigt die Liste, `#/einrichtung?seite=<k>` eine Unterseite (gleiches Muster wie `#/kosten?seite=`; die Shell baut die Seite bei jedem Hash-Wechsel neu auf). `Setup.js` behält Laden und die bestehenden Formular-Bausteine; die Übersichtsliste und der Unterseitenkopf kommen in `Setup.js` selbst (Datei bleibt unter ~300 Zeilen). Papierkorb bleibt eigene Route `#/papierkorb`, bekommt den gleichen Kopf „‹ Einstellungen“.

**Tech Stack:** Preact + htm ohne Build, Vitest + jsdom, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-app-neugestaltung-design.md` §6

## Global Constraints
- Gruppen und Reihenfolge wörtlich aus der Spec: **Haus:** Etagen & Grundrisse, Standort (für das Wetter) · **Bauprojekt:** Gewerke, Phasen, Firmen & Personen · **Fotos & Ablage:** Foto-Checklisten, Dokumente, Archiv, Papierkorb.
- Jede Zeile: Symbol, Titel, graue Unterzeile, „›“.
- Löschen auf Unterseiten mit `Bestaetigung` (Mitte), Text „In den Papierkorb?“ / „90 Tage wiederherstellbar.“ wo es in den Papierkorb geht; Checklisten (kein Papierkorb) „Checkliste „X“ löschen?“.
- Neue Module in `sw.js` vorladen; danach `node tools/sw-version.mjs`.
- Keine Datenänderung, keine Migration.

## Review Focus
1. Alte Links `#/einrichtung` (Grundriss „Zur Einrichtung“, Zahnrad) landen auf der Liste, nicht auf einer leeren Seite.
2. Unbekanntes `?seite=` zeigt die Liste statt leer.
3. Abbrechen in der Lösch-Rückfrage löscht nichts.
4. Unterzeilen stimmen mit den Daten (Anzahl Etagen/Räume, Koordinaten gesetzt oder nicht).
5. Zurück vom Papierkorb führt auf die Einstellungen.

---

### Task 1: Liste, Unterseiten, Lösch-Rückfragen

**Files:**
- Modify: `bautagebuch/js/ui/Setup.js`, `bautagebuch/js/ui/Trash.js`, `bautagebuch/js/ui/Seitenkopf.js`, `bautagebuch/js/ui/symbole.js`, `bautagebuch/css/app.css`
- Test: `tests/ui/setup.test.js`, `tests/ui/trash.test.js`

**Interfaces:**
- Produces: `EINSTELLUNG_SEITEN` (Array `{ gruppe, zeilen: [{ seite, titel, symbol, unter(daten) }] }`) in `Setup.js`; Unterseiten-Schlüssel `etagen, standort, gewerke, phasen, firmen, checklisten, dokumente, archiv` (Papierkorb = Link `#/papierkorb`).
- `Seitenkopf({ titel, zahnrad = true, children })` – auf der Einstellungsliste ohne Zahnrad.
- Kopf der Unterseiten: `a.pille.zurueck[href="#/einrichtung"]` „‹ Einstellungen“ + `h1.e-seitentitel`.

- [ ] **Step 1: Tests schreiben** – `setup.test.js`: Helfer `setup(seed, seite)` setzt `location.hash` vor dem Mounten. Neue Tests:
  - „Liste zeigt drei Gruppen in Spec-Reihenfolge“: `.e-gruppe h2` = `['Haus','Bauprojekt','Fotos & Ablage']`; Zeilentitel in Reihenfolge wie Global Constraints; jede `a.listenzeile` hat `›`.
  - „Unterzeile Etagen“: Seed 2 Etagen, 3 Räume → Zeile Etagen enthält „2 Etagen · 3 Räume“; Standort ohne Koordinaten „noch nicht gesetzt“, mit → „gesetzt“.
  - „Zeile führt auf Unterseite“: `href` = `#/einrichtung?seite=etagen`; Papierkorb `#/papierkorb`.
  - „unbekannte Seite zeigt Liste“: `?seite=quatsch` → `.e-gruppe` vorhanden.
  - „Unterseite hat Kopf ‹ Einstellungen“.
  - „Phase löschen fragt erst; Abbrechen lässt sie stehen; Ja → Papierkorb“ (analog Person, Firma, Gewerk, Dokument).
  - „Checkliste löschen fragt erst“.
  - Bestehende Tests laufen auf der passenden Unterseite (`etagen`, `gewerke`, `standort`, `checklisten`, `archiv`).
  - `trash.test.js`: Zurück-Link `a.pille.zurueck` mit `href="#/einrichtung"` und Text „‹ Einstellungen“.
- [ ] **Step 2: RED** – `npx.cmd vitest run tests/ui/setup.test.js tests/ui/trash.test.js` → neue Tests rot.
- [ ] **Step 3: Umsetzen** – Liste (`.e-gruppe` je Gruppe: `h2` + `.karte.k-zeilen` mit `a.listenzeile`: `Symbol`, Titel `b`, `small.hinweis`, `›`); Unterseiten rendern die bestehenden Bausteine; `Liste`, `Dokumente`, `Checklisten` bekommen `Bestaetigung`. Symbole: `etagen` (grundriss), `standort` (Pin), `gewerke` (Werkzeug), `phasen` (Liste), `firmen` (Personen), `checklisten` (Haken), `dokumente` (Blatt), `archiv` (Kiste), `papierkorb` (Eimer) – neue Pfade in `symbole.js`.
- [ ] **Step 4: GREEN** – gleiche Tests grün, dann ganze Suite `npx.cmd vitest run`.
- [ ] **Step 5:** `sw.js`-Liste prüfen (keine neue Datei → nichts), `node tools/sw-version.mjs`, e2e `PW_CHANNEL=chrome npm.cmd run e2e`, Commit `feat(einstellungen): gruppierte Liste mit Unterseiten und Lösch-Rückfragen`.
