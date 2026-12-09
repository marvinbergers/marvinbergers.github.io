# Gewerke-Übersicht Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Neuer Reiter „Gewerke“ mit Balkenplan, Fristen, automatischem Stand und Eigenleistungs-Rechnung; eine einzige Gewerke-Liste (`kosten_gewerke`) für die ganze App.

**Architecture:** Migration 0013 erweitert `kosten_gewerke`/`personen`, legt `kosten_fristen` an und führt die alte Tabelle `gewerke` in `kosten_gewerke` über (mit Umschreib-Trigger für alte IDs). Reine Rechenfunktionen in `lib/zeitplan.js`; Ansicht `ui/Gewerke.js` (Übersicht) und `ui/GewerkPlan.js` (Blatt). Alle bisherigen Nutzer von `gewerke` lesen `kosten_gewerke` über `auswahlGewerke`.

**Tech Stack:** Preact + htm ohne Build, Supabase (Postgres, RLS), Vitest + PGlite + jsdom, Playwright-E2E.

**Spec:** `docs/superpowers/specs/2026-12-09-gewerke-uebersicht-design.md`

## Global Constraints

- Keine Familiennamen im öffentlichen Repo (Demo-Daten nur „Person A/B“, „… Beispiel“-Firmen); `package-lock.json` und `supabase/.temp/` nie committen.
- Schreiben in `kosten_gewerke`, `kosten_fristen` nur mit `darf_kosten_bearbeiten()`; lesen `ist_familie()`.
- Schrift nirgends unter 11 px; Farben über `--accent`, `--warn`, `--muted`, `--line`, `--card`; Dunkelmodus und `prefers-reduced-motion` beachten.
- Nach jeder App-Datei-Änderung `node tools/sw-version.mjs`; neue Module in `bautagebuch/sw.js` eintragen (ein Test prüft beides).
- Auswahllisten: nur Bereiche `Rohbau`, `Ausbau`, `Technik`, `Ausstattung` (inkl. Status `optional`/`enthalten`); bereits zugeordnete Werte bleiben anzeigbar.
- Stand-Texte exakt: `fertig`, `läuft`, `beauftragt`, `Eigenleistung`, `Angebote da`, `offen`.
- Migration einspielen, Vorbelegung ausführen und Push nur nach ausdrücklicher Freigabe (Task 8).
- Tests: `npx.cmd vitest run`; E2E: `PW_CHANNEL=chrome npm.cmd run e2e`.

## Review Focus

1. Gewerk ohne Start, aber mit Fristen → erscheint unter „Noch nicht geplant“, seine Fristen trotzdem in „Nächste Fristen“ (Task 5).
2. Eigenleistung mit Aufwand, aber Summe Wochenstunden 0 → kein Absturz/keine Endlosschleife, Balken ohne Ende, Hinweis „keine Wochenstunden eingetragen“ (Task 2).
3. Überfällige offene Frist (Datum < heute) → steht ganz oben in Warnfarbe, Kopf „N Fristen überfällig“ (Task 2/5).
4. Foto aus alter App-Version mit alter `gewerke`-ID nach Migration → wird umgeschrieben statt abgelehnt (Task 1).
5. Nutzer ohne Kosten-Rechte → sieht Übersicht und Blatt, aber keine Bearbeiten-/Abhaken-Knöpfe; Datenbank lehnt Schreiben ab (Task 1/6).

---

### Task 1: Migration 0013 – Zeitplan-Spalten, Fristen, Zusammenführung

**Files:**
- Create: `supabase/migrations/0013_gewerke_zeitplan.sql`
- Test: `tests/db/gewerke-zeitplan.test.js`

**Interfaces:**
- Produces: Spalten `kosten_gewerke.start date`, `.ende date`, `.fertig_am date`, `.aufwand_stunden numeric` (check `>= 0`), check `ende is null or start is null or ende >= start`; `personen.stunden_pro_woche numeric not null default 0` (check `0..168`); Tabelle `kosten_fristen(id, gewerk_id not null → kosten_gewerke, datum date not null, text text not null, erledigt_am date, Standardspalten)` mit Triggern `setze_standardfelder`/`protokolliere`, RLS wie 0008 (Schleife), Sicht `kosten_fristen_aktiv`; Sichten `kosten_gewerke_aktiv` und `personen_aktiv` neu angelegt; `gewerke.kosten_gewerk_id uuid`; FKs von `fotos`, `tag_abschnitte`, `anwesenheit`, `firmen` (`gewerk_id`) zeigen auf `kosten_gewerke`; Funktion `gewerk_id_umschreiben()` + `before insert or update of gewerk_id`-Trigger auf diesen vier Tabellen. Grants für `service_role` wie 0012.

- [ ] **Step 1: Failing tests** (Muster wie `tests/db/kosten-ein-traeger.test.js`, `freshDb({ bis: M })` dann `migration(db, M)`):
  - `ordnet altes Gewerk per Name zu und schreibt Fotos um`: alte `gewerke`-Zeile „elektro“ (klein) + `kosten_gewerke` „Elektro“; Foto mit alter ID → nach Migration `fotos.gewerk_id` = Kosten-ID, `gewerke.kosten_gewerk_id` = Kosten-ID, kein zweites „Elektro“.
  - `legt fehlendes Gewerk mit alter UUID an`: alte „Gerüstbau“ (Bereich „Sonstiges“, eigenleistung true) ohne Gegenstück → `kosten_gewerke` hat Zeile mit **derselben id**, `bereich = 'Ausbau'`, `eigenleistung = true`; gelöschte alte Gewerke werden mit `geloescht_am` übernommen.
  - `Trigger schreibt alte ID beim Einfügen um`: nach Migration `insert into fotos(... gewerk_id = <alte Elektro-ID>)` gelingt, gespeichert ist die Kosten-ID; dasselbe für `tag_abschnitte`.
  - `Fristen: Familie liest, nur Kosten-Bearbeiter schreibt`: mit `als(db, LESER, …)` insert in `kosten_fristen` wirft; mit Bearbeiter (erlaubte_nutzer kosten='bearbeiten') gelingt; `FREMD` sieht 0 Zeilen.
  - `prüft ende >= start`: update mit `start '2027-05-01', ende '2027-04-01'` wirft.
- [ ] **Step 2:** `npx.cmd vitest run tests/db/gewerke-zeitplan.test.js` → FAIL (Datei fehlt).
- [ ] **Step 3: Migration schreiben.** Reihenfolge: Spalten → `kosten_fristen` → Zuordnung (`update gewerke set kosten_gewerk_id = k.id from kosten_gewerke k where lower(k.name)=lower(gewerke.name)`; Rest `insert into kosten_gewerke(id, bereich, name, din276, eigenleistung, sortierung, geloescht_am) select id, case when bereich in (…6 erlaubte…) then bereich else 'Ausbau' end, …` und `kosten_gewerk_id = id`) → `update fotos/tag_abschnitte/anwesenheit/firmen set gewerk_id = g.kosten_gewerk_id from gewerke g where g.id = gewerk_id` → FKs droppen (`… drop constraint <tabelle>_gewerk_id_fkey`) und neu auf `kosten_gewerke(id)` → Umschreib-Funktion (`select kosten_gewerk_id into … from gewerke where id = new.gewerk_id`; wenn gefunden, `new.gewerk_id := …`; `security definer`) und Trigger → Sichten neu.
- [ ] **Step 4:** Test → PASS; `npx.cmd vitest run tests/db` → alles grün.
- [ ] **Step 5:** Commit `feat(db): Zeitplan-Spalten, Fristen und eine Gewerke-Liste (0013)`.

### Task 2: Rechenfunktionen `lib/zeitplan.js`

**Files:**
- Create: `bautagebuch/js/lib/zeitplan.js`
- Test: `tests/lib/zeitplan.test.js`

**Interfaces:**
- Produces (alle Datumswerte ISO `YYYY-MM-DD`):
  - `AUSWAHL_BEREICHE = ['Rohbau','Ausbau','Technik','Ausstattung']`
  - `auswahlGewerke(gewerke: Row[], behalten: string[] = []): Row[]` – Filter Bereich ∈ AUSWAHL_BEREICHE oder id ∈ behalten; sortiert nach Bereichsreihenfolge, dann `sortierung`, dann Name.
  - `standVon(g: Row, angebote: Row[], heute: string, ende?: string|null): 'fertig'|'läuft'|'beauftragt'|'Eigenleistung'|'Angebote da'|'offen'` – Regeln 1–6 der Spec; `ende` ist das wirksame Ende (errechnet oder gesetzt).
  - `eigenleistungEnden(gewerke: Row[], personen: Row[]): Map<id, { ende: string|null, errechnet: boolean, fehlen: number }>` – nur Eigenleistungs-Gewerke mit `start` und `aufwand_stunden > 0`.
  - `wirksamesEnde(g: Row, el: Map): string|null` – `g.ende ?? el.get(g.id)?.ende ?? null`.
  - `achse(spannen: {start, ende}[], heute: string): { von: string, monate: { key: 'YYYY-MM', label: string, jahr: number }[], tage: number }` – vom Monat min(heute, frühester Start) bis Monat des spätesten Endes, mindestens 6 Monate; `label` deutsche Kurzform (`Jan`…`Dez`).
  - `lage(von: string, bis: string, a): { links: number, breite: number }` in Prozent (0–100, beschnitten).
  - `fristenSortiert(fristen: Row[], heute: string): { offen: Row[], ueberfaellig: number }` – offen = ohne `erledigt_am`, überfällige zuerst, dann nach Datum.
  - `tageBis(datum: string, heute: string): number`.

- [ ] **Step 1: Failing tests** (Werte exakt):
  - `auswahlGewerke` blendet „Notar und Grundbuch“ (Erwerb) aus, behält es mit `behalten=[id]`; „Fassade“ (Rohbau, enthalten) bleibt.
  - `standVon`: `fertig_am` gesetzt → `fertig`; heute `2027-06-10`, start `2027-06-01`, ende `2027-07-31` → `läuft`; Angebot `Nachtrag beauftragt` → `beauftragt`; Eigenleistung ohne Angebot → `Eigenleistung`; Angebote nur `abgelehnt` → `offen`; ein `Angebot` → `Angebote da`.
  - `eigenleistungEnden`: 2 Personen à 15 h, ein Gewerk 120 h ab `2027-03-01` → `{ ende: '2027-03-28', errechnet: true, fehlen: 0 }`; zwei Gewerke à 60 h ab `2027-03-01` → beide `2027-03-28`; Gewerk 120 h, start `2027-03-01`, **gesetztes** ende `2027-03-14` → `{ ende: '2027-03-14', errechnet: false, fehlen: 60 }`; Wochenstunden 0 → `{ ende: null, errechnet: true, fehlen: 120 }` (endet sofort, keine Schleife).
  - `achse([{start:'2027-03-01', ende:'2027-07-31'}], '2026-12-09').monate.map(m=>m.label)` = `['Dez','Jan','Feb','Mär','Apr','Mai','Jun','Jul']`.
  - `lage('2027-03-01','2027-03-31', achse(...))` liegt innerhalb [0,100] und `breite > 0`.
  - `fristenSortiert`: Frist `2026-12-01` (überfällig) steht vor `2026-12-15`; erledigte fehlen; `ueberfaellig = 1`.
- [ ] **Step 2:** `npx.cmd vitest run tests/lib/zeitplan.test.js` → FAIL.
- [ ] **Step 3: Implementieren.** Eigenleistung als Tagessimulation ab frühestem Start: Tageskapazität = Summe `stunden_pro_woche` / 7; aktiv sind errechnete Gewerke mit `start <= Tag` und Restaufwand > 0 sowie gesetzte Gewerke innerhalb `[start, ende]` mit Rest > 0; Kapazität gleichmäßig auf aktive verteilt; errechnetes Gewerk endet am Tag, an dem Rest ≤ 1e-9; gesetztes meldet nach seinem Ende `fehlen = round(Rest)`. Abbruch, wenn keine Kapazität (sofort) oder nach 3 Jahren; offene errechnete bekommen `ende: null`. Datumsrechnung in UTC.
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5:** Commit `feat: Rechenfunktionen für Zeitplan, Stand und Eigenleistung`.

### Task 3: Daten – Demo, Papierkorb, Archiv, PC-Export

**Files:**
- Modify: `bautagebuch/js/data/demo.js` (alte `gewerke` entfernen; Tagebuch/Anwesenheit/Firmen/Fotos zeigen auf `k…`-IDs: Elektro `k9`, Heizung/Sanitär neu `k14` Technik EL, Trockenbau `k5`, Bodenplatte neu `k15` Rohbau, Maler `k6`, Fliesen neu `k16` Ausbau; Zeiträume, `aufwand_stunden` für EL, `personen[].stunden_pro_woche = 15`; `kosten_fristen` mit 4 Beispielen, davon 1 erledigt, 1 überfällig – Daten relativ zu heute über `plusTage`)
- Modify: `bautagebuch/js/ui/Trash.js` (Eintrag `['kosten_fristen', 'Frist', (r) => r.text]`; `gewerke` entfernen)
- Modify: `bautagebuch/js/data/archiv.js`, `tools/export/export.mjs` (`gewerke` → `kosten_gewerke` für Foto-Dateinamen; `kosten_fristen` in `KOSTEN` und vorn in `LOESCHFOLGE`)
- Test: `tests/export/export.test.js`, `tests/ui/trash.test.js`

- [ ] **Step 1:** Tests anpassen/ergänzen: Export benennt Foto mit Gewerknamen aus `kosten_gewerke`; Papierkorb zeigt gelöschte Frist mit Text. Dazu ein Test `demoSeed hat keine Tabelle gewerke und jede gewerk_id existiert in kosten_gewerke`.
- [ ] **Step 2:** Tests → FAIL. **Step 3:** umsetzen. **Step 4:** `npx.cmd vitest run` → grün (übrige Fehler aus Task 4 dürfen hier nur in Tagebuch-/Foto-UI-Tests auftreten; dann Task 4 direkt anschließen).
- [ ] **Step 5:** Commit `feat: Demo, Papierkorb und Export auf eine Gewerke-Liste`.

### Task 4: Tagebuch, Fotos, Grundriss, Eingang, Einrichtung auf `kosten_gewerke`

**Files:**
- Modify: `bautagebuch/js/ui/DayEntry.js`, `Diary.js`, `EintragBlatt.js`, `GrundrissView.js`, `Inbox.js`, `FotoAnsicht.js` (über Aufrufer), `Setup.js`
- Test: `tests/ui/diary.test.js`, `eintrag-blatt.test.js`, `grundriss.test.js`, `inbox.test.js`, `capture.test.js`, `setup.test.js`, `tests/lib/hours.test.js`

**Interfaces:**
- Consumes: `auswahlGewerke` (Task 2).
- Jede Stelle lädt `quelle.list('kosten_gewerke')`; für Namen-Anzeige (`gName`, `summarizeHours`) die **ungefilterte** Liste, für Auswahl `auswahlGewerke(liste, [aktuelleGewerkId])`.
- Einrichtung: Kachel „Gewerke“ führt per `navigate('gewerke')` zum neuen Reiter; die alte Gewerke-Unterseite entfällt.

- [ ] **Step 1:** Tests umstellen (Seeds `kosten_gewerke` statt `gewerke`) und ergänzen: `Foto-Auswahl zeigt kein Erwerb-Gewerk`; `Eintrag mit Nebenkosten-Gewerk zeigt dessen Namen weiter an`; `Einrichtung: Gewerke-Kachel öffnet #/gewerke`.
- [ ] **Step 2:** FAIL. **Step 3:** umsetzen. **Step 4:** `npx.cmd vitest run` → grün.
- [ ] **Step 5:** Commit `feat: Tagebuch und Fotos wählen aus der Kosten-Gewerke-Liste`.

### Task 5: Reiter „Gewerke“ – Übersicht

**Files:**
- Create: `bautagebuch/js/ui/Gewerke.js`
- Modify: `bautagebuch/js/main.js` (ROUTES + TABS: `{ route: 'gewerke', label: 'Gewerke' }` zwischen Eingang und Kosten), `ui/views.js`, `ui/symbole.js` (Symbol `gewerke`: Balkenplan, 3 versetzte Balken), `css/app.css`, `sw.js`
- Test: `tests/ui/gewerke.test.js`, `tests/ui/shell.test.js`

**Interfaces:**
- Consumes: Task 2 (`eigenleistungEnden`, `wirksamesEnde`, `standVon`, `achse`, `lage`, `fristenSortiert`, `tageBis`).
- Produces: `export function GewerkeView({ heute = heuteIso() })`; lädt `kosten_gewerke`, `kosten_fristen`, `kosten_angebote`, `personen`, `erlaubte_nutzer`; öffnet `GewerkPlanBlatt` (Task 6) per State `gewaehlt`.

- [ ] **Step 1: Failing tests** (Memory-API, `heute='2026-12-09'`):
  - Kopf zeigt `nächste Frist in 6 Tagen` bei Frist `2026-12-15`; bei überfälliger Frist `1 Frist überfällig`.
  - Zeitplan: eine `.gw-zeile` je Gewerk mit Zeitraum (inkl. errechnetem EL-Ende), sortiert nach Start; Monatsköpfe beginnen mit `Dez`; `.gw-heute` vorhanden; Raute `.gw-raute` je offener Frist, erledigte mit Klasse `erledigt`.
  - Balkenklassen: `eigen`, `enthalten`, `optional`, `fertig` an den passenden Gewerken.
  - „Nächste Fristen“ listet höchstens 3, überfällige zuerst mit Klasse `bald`; Text `Holzbau: beauftragen` und `in 6 Tagen`.
  - „Noch nicht geplant (N)“ aufklappbar, enthält Gewerk ohne Start (auch wenn es Fristen hat).
  - Tipp auf Zeile öffnet Blatt mit Gewerknamen als Titel.
  - Shell: Leiste hat 5 Reiter, `#/gewerke` aktiviert „Gewerke“.
- [ ] **Step 2:** FAIL. **Step 3:** umsetzen nach Mockup A (Spec-Skizze): Namenspalte 78 px links fest; bei > 8 Monaten Spur in waagerecht scrollbarem Bereich mit 44 px je Monat, Namen `position: sticky`. Legende unter dem Plan. Kopf über `Seitenkopf` mit `bereich="gewerke"`. `node tools/sw-version.mjs`, `js/ui/Gewerke.js` und `js/lib/zeitplan.js` in `sw.js`.
- [ ] **Step 4:** `npx.cmd vitest run` → grün.
- [ ] **Step 5:** Commit `feat: Reiter Gewerke mit Balkenplan und nächsten Fristen`.

### Task 6: Gewerk-Blatt und Wochenstunden

**Files:**
- Create: `bautagebuch/js/ui/GewerkPlan.js`
- Modify: `bautagebuch/js/ui/Gewerke.js`, `bautagebuch/js/ui/Kosten.js` (Parameter `?gewerk=<id>` öffnet `GewerkBlatt` beim Laden), `css/app.css`, `sw.js`
- Test: `tests/ui/gewerke.test.js`, `tests/ui/kosten.test.js`

**Interfaces:**
- Produces: `export function GewerkPlanBlatt({ g, ctx, onClose })` mit `ctx = { api, heute, darf, angebote, fristen, el, neu }`; `export function Wochenstunden({ personen, darf, api, neu })`.

- [ ] **Step 1: Failing tests:**
  - Blatt zeigt Stand-Pille (`beauftragt` …), Firma aus beauftragtem Angebot, Untertitel mit Bereich/„optional“/„enthalten in …“.
  - Zeitraum: Standard `input[type=month]`; Monat `2027-03` speichert `start: '2027-03-01'`, Ende-Monat `2027-04` speichert `ende: '2027-04-30'`; Schalter „genaues Datum“ wechselt auf `type=date`.
  - Eigenleistung: Feld „Aufwand (Stunden)“; ohne gesetztes Ende Text `Ende errechnet: 28.03.2027`; mit gesetztem zu frühen Ende `fehlen ca. 60 Stunden`; Knopf „Ende wieder errechnen“ setzt `ende: null`.
  - Fristen: hinzufügen (Datum + Text) → insert `kosten_fristen`; Haken → `erledigt_am = heute`; erneuter Haken → `null`; löschen → `softDelete`.
  - „Als fertig markieren“ → `fertig_am = heute`; „fertig aufheben“ → `null`.
  - „Kosten ansehen“ setzt `location.hash = '#/kosten?gewerk=<id>'`; KostenView öffnet daraufhin das Gewerk-Blatt.
  - `darf=false`: keine Eingabefelder, keine Knöpfe.
  - Wochenstunden: Zeile je Person mit Zahl; Ändern auf `20` → `update('personen', id, { stunden_pro_woche: 20 })`; Summe „35 h/Woche“ wird angezeigt.
- [ ] **Step 2:** FAIL. **Step 3:** umsetzen; Wochenstunden als Karte „Eigenleistung: Wer arbeitet wie viel?“ unter „Nächste Fristen“. `node tools/sw-version.mjs`, `js/ui/GewerkPlan.js` in `sw.js`.
- [ ] **Step 4:** `npx.cmd vitest run` → grün.
- [ ] **Step 5:** Commit `feat: Gewerk-Blatt mit Zeitraum, Fristen, fertig und Wochenstunden`.

### Task 7: Hilfe, E2E, Sichtprüfung

**Files:**
- Modify: `bautagebuch/js/lib/hilfe.js` (Bereich `{ key: 'gewerke', titel: 'Gewerke' }` nach Eingang; Einträge „Gewerke-Übersicht lesen“, „Fristen eintragen und abhaken“, „Stand eines Gewerks“, „Eigenleistung: Dauer aus Stunden“), `tests/lib/hilfe.test.js`, `tests/e2e/smoke.spec.js` (Reiter Gewerke öffnet im Demo-Modus, Plan sichtbar)
- [ ] **Step 1:** Tests ergänzen → FAIL. **Step 2:** umsetzen, `node tools/sw-version.mjs`. **Step 3:** `npx.cmd vitest run` und `PW_CHANNEL=chrome npm.cmd run e2e` → grün.
- [ ] **Step 4:** Playwright-Screenshots `?demo` (iPhone 390×844, hell und dunkel) von Übersicht und Blatt; prüfen: nichts abgeschnitten, Schrift ≥ 11 px, Balken und Rauten lesbar.
- [ ] **Step 5:** Commit `feat: Hilfe und Test für die Gewerke-Übersicht`.

### Task 8: Ausrollen (nur mit Freigabe)

- [ ] **Step 1:** Vorbelegungs-SQL `.superpowers/vorbelegung/gewerke-plan.sql` (gitignored) aus der Schätzungstabelle der Spec: `update kosten_gewerke set start/ende/aufwand_stunden … where name = …`, `insert into kosten_fristen … select id … where name = …`, `update personen set stunden_pro_woche = 15 where name in (…)` – Eigenleistungs-Gewerke ohne `ende`.
- [ ] **Step 2:** Nutzer fragen: Migration 0013 einspielen, Vorbelegung ausführen, pushen? Erst nach „ja“: `npx.cmd supabase@latest db push` bzw. `db query --remote=$REF -f … --yes`, Kontrollabfrage (Anzahl Fristen, Fotos zeigen auf `kosten_gewerke`), `git push`.
- [ ] **Step 3:** Gedächtnis `bautagebuch-neugestaltung.md` aktualisieren.
