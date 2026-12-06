# Neugestaltung Stufe 5 – Kosten Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kosten im neuen Stil und mit einem Kostenträger: große Zahl „Ausgegeben“, Finanzierung mit möglichem Zuschuss, Gewerke mit Ampel-Balken und Nachtrag-Trennung, Auswertungen und Verwaltung als Listenzeilen mit Unterseiten, Gewerk-Pop-up, „＋ Beleg“ mit Kamera zuerst.

**Architecture:** Rechnung bleibt rein in `js/lib/kosten.js`, wird aber auf ein Budget je Gewerk (`budget`) ohne Parteien umgestellt; neu `finanzierung`, `nachtraege`, Ausbauverpflichtung über `zur_verpflichtung`. Die Oberfläche wird geteilt: `Kosten.js` (Übersicht + Router für Unterseiten `#/kosten?seite=…`), `KostenSeiten.js` (Belege, Angebote, Einstellungen, Auswertungen, Hinweise), `KostenGewerk.js` (Pop-up). Formulare (`KostenFormulare.js`) bleiben, verlieren Partei-Felder. Migration `0011` legt Spalten und Tabelle an. PC-Werkzeuge (`tools/kosten`) schreiben/lesen `budget` statt der alten Spalten.

**Tech Stack:** Preact + htm (vendored), Vitest + jsdom, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-app-neugestaltung-design.md` (Abschnitte 5 und 5a)

## Global Constraints
- Alte Spalten (`budget_wir`, `budget_eltern`, `budget_gemeinsam`, `partei`, `bezahlt_von`) bleiben in der Datenbank, werden nicht mehr gelesen oder geschrieben (Ausnahme: Migration und die einmalige Prüfliste).
- Ampel und Sortierung wie heute: `ampel(prognose, budget, e)` mit `ampel_gelb`/`ampel_rot`, Sortierung nach `prognose − budget` absteigend.
- Nachtrag-Trennung: `ü = max(0, prognose − budget)`, `davonNachtrag = min(ü, Σ Angebote mit Status „Nachtrag offen“ oder „Nachtrag beauftragt“)`, `echt = ü − davonNachtrag`.
- Löschen nur über `Bestaetigung`. Schreiben nur, wer `kosten = 'bearbeiten'` hat (FAB und Bearbeiten-Knöpfe sonst unsichtbar).
- Neue Module in `sw.js`; nach App-Änderungen `node tools/sw-version.mjs`.
- Migration 0011 nur als Datei; eingespielt wird erst nach Marvins Freigabe.
- Keine Familiennamen im Repository; Anzeigename der Verpflichtung weiter aus `name_eltern`.

## Review Focus
1. Gewerk ohne Budget mit Prognose → Ampel rot, Balken voll rot, Text „ohne Budget“ statt Prozent. → Test Task 1/3.
2. Nachtrag größer als Überschreitung → `davonNachtrag` = Überschreitung, `echt` = 0, nie negativ. → Test Task 1.
3. Beleg mit `zur_verpflichtung = false` in einem Gewerk mit Haken → zählt nicht; `null` → wie Gewerk. → Test Task 1.
4. Leser ohne Bearbeiten-Recht → kein „＋ Beleg“, keine Bearbeiten-Knöpfe, Unterseiten nur lesend. → Test Task 2/4.
5. Zurück-Taste auf einer Unterseite (`#/kosten?seite=belege`) → zurück zur Übersicht; im Gewerk-Pop-up schließt sie nur das Pop-up. → Test Task 3/4.

---

### Task 1: Rechnung, Migration, Werkzeuge, Demo-Daten

**Files:**
- Modify: `bautagebuch/js/lib/kosten.js`, `tools/kosten/import-excel.mjs`, `tools/kosten/xlsx.mjs`, `tools/kosten/eintrag.mjs` (nur falls Budgets), `bautagebuch/js/data/demo.js`
- Create: `supabase/migrations/0011_kosten_ein_traeger.sql`
- Test: `tests/lib/kosten.test.js` (umschreiben), `tests/kosten/werkzeuge.test.js` (anpassen)

**Interfaces (Produces):**
- `einstellungen(rows)` Standardwerte: `budget_gesamt 0, ampel_gelb 1, ampel_rot 1.1, verpflichtung_eltern 0, name_eltern 'Eltern', zuschuss_moeglich 0, verpflichtung_pruefen []` (Array bleibt Array).
- `gewerkZahlen(gewerke, angebote, belege, e, abzuege)` → je Gewerk `{ id, name, bereich, eigenleistung, gewerk, budget, prognose, ist, bezahlt, vergeben, angebote, nachtrag (Σ Nachtrag offen + beauftragt), anzahlAngebote, stufen, abweichung, quote, ampel, ueber: { gesamt, davonNachtrag, echt } }`. Prognose-Regel unverändert (Auftrag + offener Nachtrag − Abzug, sonst Angebot + Nachtrag − Abzug, sonst Budget; mindestens Ist). `abzuege[gid] = [{ betrag }]`.
- `rechne({ gewerke, angebote, belege, einstellungen, abzuege, zuschuesse = [] })` → `{ e, gewerke, bereiche, gesamt, finanzierung, verpflichtung, steuer }`; `gesamt = { budget: e.budget_gesamt, gewerkeBudget, prognose, ist, bezahlt, offen: budget − prognose, reserve: budget − gewerkeBudget, quote, ampel, ungeprueft }`; `finanzierung = { eigen: e.budget_gesamt, moeglich: e.zuschuss_moeglich, erhalten: Σ zuschuesse.betrag, deckt: offen < 0 ? min(−offen, moeglich − erhalten) : 0 }`. Keine `toepfe` mehr.
- `verpflichtung(gz, belege, e)` → `{ ziel, erfuellt (Betrag), anteil, pruefen: Beleg[] }`: zählt bezahlte Belege, deren `zur_verpflichtung ?? gewerk.zur_verpflichtung` true ist; `pruefen` = Belege mit id in `e.verpflichtung_pruefen` und `zur_verpflichtung == null`.
- `hinweise(r, { angebote, belege }, heute)`: „topf“-Hinweis entfällt; neu Art `verpflichtung` („N Belege prüfen: zählen sie zur Ausbauverpflichtung?“, prio 3) wenn `pruefen.length`; „gesamt“ ergänzt „– Zuschuss könnte bis X decken“ wenn `finanzierung.deckt > 0`.
- `simuliere(gewerke, { verschiebungen: [{ von, nach, betrag }], tipps: [{ gewerk_id, betrag, titel }] })` auf Feld `budget`; `budgetAenderungen` liefert `{ id, patch: { budget } }`.
- `spartippsAnfrage(r)` ohne `toepfe`, `anteil_wir`, Partei-Budgets; je Gewerk `budget`.
- Entfernt: `SEITEN`, `anteilWir`, `umlage`.
- SQL 0011: `kosten_gewerke.budget numeric not null default 0` (Update = Summe der drei Spalten), `kosten_gewerke.zur_verpflichtung boolean not null default false`, `kosten_belege.zur_verpflichtung boolean` (Update: `partei='eltern'` → true, `partei='wir'` → false, `gemeinsam` bleibt null), Einstellung `verpflichtung_pruefen` = JSON-Array der IDs der aktiven `gemeinsam`-Belege, Einstellung `zuschuss_moeglich` 0 (on conflict do nothing), Tabelle `kosten_zuschuesse (id, datum date, betrag numeric not null default 0, notiz text, Standardfelder)` mit denselben Triggern, RLS-Regeln, Rechten und `_aktiv`-Sicht wie die anderen Kosten-Tabellen; Views `kosten_gewerke_aktiv`, `kosten_belege_aktiv` neu anlegen.
- Werkzeuge: `import-excel.mjs` setzt zusätzlich `budget` = Summe; `xlsx.mjs` zeigt eine Spalte „Budget“ statt drei, Belege/Angebote ohne Partei/bezahlt-von.
- Demo: Gewerke mit `budget` (Summe der bisherigen Werte), einige mit `zur_verpflichtung`, `zuschuss_moeglich` 30000, ein Zuschuss-Eintrag, ein Angebot „Nachtrag beauftragt“.

- [ ] Steps: Tests umschreiben (Prognose-Regel, Ampel ohne Budget, Nachtrag-Trennung inkl. Nachtrag > Überschreitung, Finanzierung/deckt, Verpflichtung mit null/false/true und Prüfliste, Hinweise, Simulation auf `budget`, Werkzeuge) → RED → umsetzen → GREEN + Suite (UI-Kosten-Tests dürfen bis Task 2 rot sein → Ruling: Task 1 und 2 werden zusammen committet, wenn nötig) → Commit `feat(kosten): ein Kostenträger, Finanzierung, Nachträge getrennt (Rechnung, Migration, Werkzeuge)`.

### Task 2: Übersicht neu

**Files:** Modify `bautagebuch/js/ui/Kosten.js`, `bautagebuch/js/ui/KostenCharts.js`, `bautagebuch/css/app.css`; Test `tests/ui/kosten.test.js`.

**Interfaces:**
- `Seitenkopf titel="Kosten"` (+ Chip „nur lesen“ für Leser).
- Karte `.k-gross`: Label „Ausgegeben“, `b.k-zahl` = `formatEuro(gesamt.bezahlt)`, Balken `.k-fortschritt2` (bezahlt voll, Prognose schraffiert, Skala = max(Budget, Prognose)), darunter drei Werte `[data-wert=budget|prognose|offen]`, „Offen“ mit Klasse `negativ` (rot) wenn < 0.
- Karte `.k-finanzierung`: Eigenes Budget · Möglicher Zuschuss · Erhalten; wenn `deckt > 0` Zeile „Zuschuss könnte bis X decken“.
- Hinweise: eine Warnkarte `a.k-warnung[href="#/kosten?seite=hinweise"]` mit dem wichtigsten Hinweis und „›“ (nur wenn es Hinweise gibt).
- Gewerke: `GewerkeListe` neu: je Gewerk `button.k-gewerk[data-gewerk]` mit Name, Ampel-Balken (Prognose/Budget, Farbe Ampel, Überschreitung rot über 100 %), rechts Prozent bzw. „+X €“, darunter „Prognose von Budget“ bzw. „ohne Budget“; wenn `ueber.davonNachtrag > 0`: „davon Nachtrag X“. Liste vollständig (keine Begrenzung).
- Verwaltung: `a.listenzeile` „Alle Belege ›“ (Unterzeile „N ungeprüft“ rot wenn > 0), „Alle Angebote ›“, „Kosten-Einstellungen ›“ → `#/kosten?seite=belege|angebote|einstellungen`.
- Auswertungen: `a.listenzeile` „Diagramm nach Gewerk“, „Steuer & Förderung“, „Ausbauverpflichtung“, „Was wäre, wenn …“, „Spartipps“ → `seite=diagramm|steuer|verpflichtung|simulation|spartipps`.
- Zuletzt: die fünf neuesten Belege (`datum` absteigend) mit Mini-Vorschau (Bild über `api.url(dokument_key)` wenn Name auf jpg/jpeg/png/webp/heic endet, sonst Symbol 📄 bzw. 🧾 ohne Dokument), Firma, Betrag, ungeprüfte mit `.k-chip.warn`.
- FAB `button.fab.breit.primaer.neuer-beleg` „＋ Beleg“ nur mit Recht (Ablauf Task 4).
- Reiterleiste `k-reiter` und `localStorage`-Reiter entfallen.

- [ ] Steps: Tests (große Zahl/Offen negativ rot, Finanzierung mit deckt, Gewerkliste sortiert und Nachtrag-Zeile, Leser ohne FAB, Verwaltungszeilen-Links) → RED → umsetzen → GREEN → Commit `feat(kosten): Übersicht mit großer Zahl, Finanzierung, Ampel-Gewerken und Listenzeilen`.

### Task 3: Gewerk-Pop-up

**Files:** Create `bautagebuch/js/ui/KostenGewerk.js`; Modify `Kosten.js`, `sw.js`, CSS; Test `tests/ui/kosten.test.js`.

**Interfaces:** `GewerkBlatt({ g, ctx, onClose })` im `Blatt` (Titel Name, Untertitel Bereich · DIN 276 · Eigenleistung): Mehrbetrag (`+X €` bzw. „X € frei“), Ampel-Balken, Zahlen `[data-zahl=angebot|bezahlt|nachtrag]` = (vergeben > 0 ? vergeben : angebote) · bezahlt · nachtrag. Reiter `role=tab` Belege · Angebote · Aufteilung (Aufteilung = Stufen bezahlt / beauftragt / geplant / frei als Tabelle + `StufenBalken`). Beleg-Zeilen mit Abzeichen „Nachtrag“, wenn `angebot_id` auf ein Nachtrag-Angebot zeigt; Tipp auf Zeile → Formular im Blatt (Task 4). Unten (mit Recht) „＋ Angebot“ und „📷 Beleg“ (vorbelegtes `gewerk_id`), „Gewerk bearbeiten“.
- [ ] Steps: Tests (Pop-up zeigt Zahlen, Nachtrag-Abzeichen, Reiter wechseln, Zurück-Taste schließt nur das Pop-up) → RED → umsetzen → GREEN → Commit `feat(kosten): Gewerk-Pop-up mit Zahlen, Reitern und Nachtrag-Abzeichen`.

### Task 4: Unterseiten, Formulare ohne Partei, „＋ Beleg“

**Files:** Create `bautagebuch/js/ui/KostenSeiten.js`; Modify `Kosten.js`, `KostenFormulare.js`, `sw.js`, CSS; Test `tests/ui/kosten.test.js`.

**Interfaces:**
- Route `#/kosten?seite=X` → Unterseite mit `a.pille.zurueck[href="#/kosten"]` „‹ Kosten“ und Titel. Seiten: `belege`, `angebote` (Filter `button[data-filter=alle|ungeprueft|offen]`, Liste `EintragZeile`, Tipp → Formular im `Blatt`, „Als geprüft markieren“), `einstellungen` (Formular Budget gesamt, Ampel gelb/rot, Ausbauverpflichtung (€) + Bezeichnung, Möglicher Zuschuss (€); Liste „Zuschüsse erhalten“ mit „＋ Zuschuss“ (Datum, Betrag, Notiz) und Löschen; „＋ Gewerk“), `hinweise` (alle), `diagramm` (`BereicheDiagramm` + Gewerkliste + `AbflussDiagramm`), `steuer`, `verpflichtung` (Fortschritt, Ziel, erfüllt, Liste `pruefen` mit Ja/Nein-Knöpfen → `update('kosten_belege', id, { zur_verpflichtung })`), `simulation` (Verschieben ohne Partei, Übernehmen mit `Bestaetigung`), `spartipps`.
- Formulare: `angebotFelder(gewerke)` und `belegFelder(gewerke, angebote)` ohne `partei`/`bezahlt_von`; Beleg zusätzlich `zur_verpflichtung` als Auswahl (`''` wie Gewerk / `true` ja / `false` nein → `null|true|false`); `gewerkFelder()` mit `budget` und Haken `zur_verpflichtung`; `EINSTELLUNG_FELDER` ohne Töpfe/Flächen/Namen Partei 1.
- „＋ Beleg“: öffnet `pickFile({ kamera: true })`; mit Datei → `Blatt` „Neuer Beleg“ mit Formular und angehängter Datei; ohne Datei (Abbruch) → `Blatt` mit Formular und Knopf „Ohne Foto“-Hinweis; Spec: „ohne Foto geht es über ‚Ohne Foto‘ im selben Pop-up“ → das Blatt öffnet zuerst mit zwei Knöpfen „📷 Foto aufnehmen“ und „Ohne Foto“.
- [ ] Steps: Tests (Unterseite Belege mit Filter und Zurück-Link, Beleg anlegen über FAB → Ohne Foto → Formular → gespeichert ohne `partei`, Zuschuss anlegen, Verpflichtung-Prüfliste Ja setzt Haken, Simulation übernehmen mit Bestätigung, Leser sieht nur lesend) → RED → umsetzen → GREEN + e2e → `node tools/sw-version.mjs` → Commit `feat(kosten): Unterseiten, Formulare ohne Partei, Beleg mit Kamera zuerst`.
