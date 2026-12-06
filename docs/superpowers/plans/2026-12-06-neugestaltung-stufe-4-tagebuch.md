# Neugestaltung Stufe 4 – Tagebuch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tagebuch im neuen Stil: Übersicht mit Wochenleiste und Tageskarten, Pop-up „Neuer Eintrag“ mit Art und Gewerk, Tagesseite mit farbigen Einträgen, Anwesenheitskarte und „⋯“-Menü, Stunden-Auswertung als Unterseite.

**Architecture:** Reine Rechenfunktionen (Tageskarten, Woche, Monatsgruppen) in `js/lib/tagebuch.js`; UI in `Diary.js` (Übersicht + Stunden-Unterseite), `DayEntry.js` (Tag), neu `EintragBlatt.js` (Pop-up neu/bearbeiten, Anwesenheit) und `Seitenkopf.js` (Titel links, Zahnrad rechts – für alle Seiten außer Grundriss). Datenmodell: neue optionale Spalte `tag_abschnitte.gewerk_id` (Migration 0010).

**Tech Stack:** Preact + htm (vendored, kein Build), Vitest + jsdom, Playwright (e2e).

**Spec:** `docs/superpowers/specs/2026-12-05-app-neugestaltung-design.md` (Abschnitt 1 und 3)

## Global Constraints
- Keine neue Technik; Farben bleiben (`--accent`, `--bg`, `--warn`), Dunkelmodus muss lesbar sein.
- Knöpfe ≥ 40 px hoch, Hauptaktionen 44–50 px, Schrift ≥ 12 px.
- Keine heutige Funktion geht verloren (Anwesenheit mit Stunden/Gewerk, Wetter ändern, Einträge ergänzen/bearbeiten/löschen, Verlauf, Fotos nach Stelle, Teilen, Foto groß).
- Löschen immer über `Bestaetigung` (Papierkorb, 90 Tage).
- `gewerk_id` nur mitsenden, wenn gesetzt (alte Warteschlangen-Einträge und Server ohne Migration bleiben gültig).
- Neue Module in `bautagebuch/sw.js` eintragen; nach App-Änderungen `node tools/sw-version.mjs`.
- Migration 0010 wird nur als Datei angelegt, nicht eingespielt (Freigabe durch Marvin am Ende).

## Review Focus
1. Tag ohne Einträge, nur mit Fotos → Karte erscheint (Fotos, kein Text), Tagesseite zeigt „Noch nichts eingetragen“. → Test Task 2.
2. Anwesenheit für dieselbe Person zweimal eintragen → bestehende Zeile wird geändert, keine zweite. → Test Task 3.
3. Eintrag ohne Gewerk → Überschrift nur „Arbeiten“, kein „· undefined“. → Test Task 4.
4. Wochenleiste über Monats-/Jahresgrenze (Woche 28.12.–03.01.) → sieben richtige Tage, Mo zuerst. → Test Task 1.
5. Zurück-Taste im Eintrag-Pop-up schließt nur das Pop-up, die Tagesseite bleibt. → Test Task 3.

---

### Task 1: Rechenfunktionen und Migration

**Files:**
- Create: `bautagebuch/js/lib/tagebuch.js`, `supabase/migrations/0010_abschnitt_gewerk.sql`
- Test: `tests/lib/tagebuch.test.js`

**Interfaces:**
- Produces:
  - `ARTEN = [['arbeiten','Arbeiten'],['lieferungen','Lieferung'],['probleme','Problem / Absprache']]`
  - `wocheVon(datum: 'YYYY-MM-DD') → string[7]` (Mo–So der Woche, die `datum` enthält)
  - `verschiebeWoche(montag, n) → montag ± n*7 Tage`
  - `tagesKarten({ tage, abschnitte, anwesenheit, fotos, gewerke }) → Karte[]`, neueste zuerst; `Karte = { datum, tag, texte: string[] (alle Abschnitt-Texte, Reihenfolge arbeiten→lieferungen→probleme), fotos: Foto[], leute: number (Zeilen Anwesenheit), stunden: number (Summe, null zählt 0), gewerke: string[] (Namen aus Abschnitten und Anwesenheit, eindeutig), problem: boolean (es gibt typ 'probleme') }`. Tage nur, wenn Abschnitt, Anwesenheit oder Foto vorhanden.
  - `nachMonat(karten) → [{ monat: 'YYYY-MM', titel: 'Dezember 2026', karten }]`
- SQL: `alter table tag_abschnitte add column gewerk_id uuid references gewerke(id);` dann View `tag_abschnitte_aktiv` neu wie in 0005.

- [ ] Step 1: Tests `wocheVon('2026-12-31')` → `['2026-12-28', …, '2027-01-03']`; `wocheVon('2026-12-28')[0] === '2026-12-28'`; `verschiebeWoche('2026-12-28', 1) === '2027-01-04'`; `tagesKarten` mit Tag nur mit Foto, Tag mit Problem + Anwesenheit (2 Leute, 8 + null h → stunden 8), Gewerk-Namen eindeutig; `nachMonat` Titel „Dezember 2026“.
- [ ] Step 2: RED. Step 3: implementieren (Datum per `Date.UTC`, keine Zeitzonenfehler). Step 4: GREEN + Suite. Step 5: Commit `feat(tagebuch): Rechenfunktionen und Migration für Gewerk je Eintrag`.

### Task 2: Seitenkopf, Übersicht mit Wochenleiste und Tageskarten, Stunden-Unterseite

**Files:**
- Create: `bautagebuch/js/ui/Seitenkopf.js`
- Modify: `bautagebuch/js/ui/Diary.js`, `bautagebuch/css/app.css`, `bautagebuch/sw.js`
- Test: `tests/ui/diary.test.js`

**Interfaces:**
- `Seitenkopf({ titel, children })` → `<div class="seitenkopf"><h1>titel</h1>{children}<span class="flex1"/><a class="pille einstellungen" href="#/einrichtung" aria-label="Einstellungen">Zahnrad</a></div>`.
- Übersicht: `Seitenkopf titel="Tagebuch"` mit `select.pille.monat` (Monate mit Karten + aktueller; Wahl springt Woche auf den ersten Tag dieses Monats und scrollt zur Gruppe `[data-monat]`). `.wochenleiste` mit 7 `button.wochentag[data-datum]` (Kürzel Mo–So + Tageszahl; `.heute`; `.hat` mit Punkt), Tipp öffnet `#/tagebuch?datum=…`; waagerechtes Wischen > 50 px wechselt Woche, dazu `button[aria-label="Vorige Woche"]` / `"Nächste Woche"`. Danach Gruppen `h3` Monatstitel und je Karte `a.karte.tag-karte[data-tag]`: links Tageszahl groß + Wochentag, rechts Wetter, zwei Textzeilen (`.vorschau-text`, CSS-Zeilenbegrenzung 2), bis drei Foto-Vorschauen + `.mehr` „+N“, Abzeichen `.abz` „👷 N · X h“ (Stunden nur wenn > 0), Gewerk-Namen, `.abz.problem` „Problem“.
- `button.fab.primaer.neuer-eintrag` „＋ Eintrag“ öffnet `EintragBlatt` (Task 3) für heute.
- Am Ende `a.listenzeile[href="#/tagebuch?stunden"]` „Stunden (Eigenleistung) ›“ mit Unterzeile `hoursLabel`, nur wenn erfasste Tage > 0. Route `#/tagebuch?stunden` → `StundenSeite`: „‹ Tagebuch“, drei Karten Person / Monat / Gewerk (Tabellen wie heute).
- Leer: „Noch keine Einträge.“

- [ ] Step 1: Tests in `diary.test.js`: bestehender Listentest bleibt (nutzt `[data-tag]`); neu „Wochenleiste zeigt Punkt an Tagen mit Eintrag“, „Karte zeigt Leute, Stunden, Gewerk und Problem“, „Stunden-Zeile führt zur Unterseite“ (TagebuchView mit `location.hash='#/tagebuch?stunden'` zeigt „Nach Person“), „Wischen wechselt die Woche“.
- [ ] Step 2–5: RED, implementieren, GREEN + e2e, Commit `feat(tagebuch): Übersicht mit Wochenleiste, Tageskarten und Stunden-Unterseite`.

### Task 3: Pop-up „Neuer Eintrag“ / Bearbeiten / Anwesenheit

**Files:**
- Create: `bautagebuch/js/ui/EintragBlatt.js`
- Modify: `bautagebuch/css/app.css`, `bautagebuch/sw.js`
- Test: `tests/ui/eintrag-blatt.test.js`

**Interfaces:**
- `EintragBlatt({ datum, eintrag = null, anwesend = null, art = null, onClose, onGespeichert })` im `Blatt`. Lädt selbst `gewerke`, `personen`, `firmen`, `anwesenheit` des Tages.
  - Ohne `eintrag`/`anwesend`: vier Kacheln `button.kachel-art[data-art]` arbeiten / lieferungen / probleme / anwesenheit (`aria-pressed`). Vorgabe `art ?? 'arbeiten'`.
  - Art Text: `select[name=gewerk]` „Gewerk (optional)“, `textarea[name=text]` mit Platzhalter „Was wurde gemacht? Tipp: Mikrofon der Tastatur zum Diktieren“, Kamera-Knopf `button.kamera[aria-label="Foto aufnehmen"]` (ruft `pickFile({kamera:true})` → `importFiles(api,[file])`, Hinweis „Foto liegt im Eingang“), `button.primaer` „Speichern“ (deaktiviert ohne Text). Speichern: `ensureTag`, `insert('tag_abschnitte', { tag_id, typ, text, ...(gewerk_id && { gewerk_id }) })` bzw. bei `eintrag` `update(…, { text, typ, gewerk_id: gewerk_id || null })` – beim Bearbeiten nur, wenn `gewerk_id` geändert wurde, wird das Feld mitgeschickt.
  - Bearbeiten zusätzlich: `details` „Verlauf“ (`History`), `button.gefahr` „Löschen“ → `Bestaetigung` „Eintrag löschen?“ → `softDelete`.
  - Art Anwesenheit: `select[name=wer]` mit Optionen `person:<id>` / `firma:<id>`, Stunden-Auswahl wie `Attendance` (2/4/ganzer Tag/andere), Gewerk. Speichern: vorhandene Zeile (gleiche Person/Firma, dieser Tag) → `update`, sonst `insert`. Mit `anwesend` vorbelegt, dazu „Entfernen“ (Bestätigung „Anwesenheit entfernen?“).
  - Nach Speichern/Löschen: `onGespeichert()` und schließen.

- [ ] Step 1: Tests: „speichert Arbeiten mit Gewerk“, „ohne Gewerk wird kein gewerk_id geschickt“, „Anwesenheit zweimal → eine Zeile, Stunden geändert“, „Bearbeiten ändert Text, Löschen fragt erst“, „Zurück-Taste schließt nur das Pop-up“.
- [ ] Step 2–5: RED, implementieren, GREEN, Commit `feat(tagebuch): Pop-up für neue Einträge, Bearbeiten und Anwesenheit`.

### Task 4: Tagesseite neu

**Files:**
- Modify: `bautagebuch/js/ui/DayEntry.js`, `bautagebuch/js/ui/Diary.js` (Route), `bautagebuch/css/app.css`
- Test: `tests/ui/diary.test.js`, `tests/e2e/smoke.spec.js` falls Selektoren betroffen

**Interfaces:**
- Kopf `.seitenkopf.tag-kopf`: `a.pille.zurueck` „‹ Tagebuch“, Abstand, `button.pille` „Teilen“ (nur mit Fotos; öffnet `ShareDialog`), `button.pille.mehr[aria-label="Mehr"]` „⋯“ → `.menue`: „Text kopieren“ (`navigator.clipboard.writeText`, Text: Datum, Wetter, je Eintrag „Art · Gewerk: Text“, Anwesende), „Tag löschen“ → Bestätigung „Alle Einträge dieses Tages löschen?“ (soft delete aller Abschnitte und Anwesenheit; Fotos bleiben).
- `h1` Wochentag + Datum lang (z. B. „Donnerstag, 17. März 2027“), Wetter-Zeile mit `.hinweis` „automatisch“ bzw. „geändert“ und `button.link` „ändern“ (bestehende Logik).
- Einträge: `button.eintrag-zeile[data-typ]` mit `.eintrag-art` „Arbeiten · Elektro“, Text, Verfasser; Rand links: arbeiten grün (`--accent`), lieferungen neutral (`--line`), probleme rot (`--warn`). Tipp → `EintragBlatt` mit `eintrag`. Keine Einträge: „Noch nichts eingetragen.“
- Fotos: je Stelle `h4` + `.thumbs`-Reihe (waagerecht scrollbar); Tipp → `FotoAnsicht`.
- Karte „Anwesend“: Zeilen `button.anwesend-zeile` „Name · 8 h · Gewerk“, Summe „Summe 12 h“; Tipp → `EintragBlatt` mit `anwesend`. Leer: „Niemand eingetragen.“
- `button.fab.primaer.neuer-eintrag` „＋ Eintrag“ → `EintragBlatt` für diesen Tag.
- `Attendance.js` und die alten Abschnitt-Textfelder entfallen (Attendance-Datei löschen, aus `sw.js` entfernen, falls dort).

- [ ] Step 1: bestehende DayEntry-Tests auf den neuen Ablauf umstellen (Eintrag über Pop-up, Anwesenheit über Pop-up, Wetter ändern über „ändern“), neu: „Eintrag zeigt Art und Gewerk, ohne Gewerk nur die Art“, „Tag löschen fragt erst und löscht Einträge und Anwesenheit“, „Text kopieren“.
- [ ] Step 2–5: RED, implementieren, GREEN + e2e, `node tools/sw-version.mjs`, Commit `feat(tagebuch): Tagesseite mit Einträgen nach Art, Anwesenheitskarte und Menü`.
