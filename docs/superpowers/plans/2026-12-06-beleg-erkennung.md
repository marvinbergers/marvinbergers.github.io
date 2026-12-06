# Beleg-Erkennung Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Beim Hochladen eines Fotos/PDFs zu einem neuen Beleg oder Angebot füllt die App das Formular mit den von Claude erkannten Daten vor.

**Architecture:** Neue Edge Function `beleg-lesen` (Muster `spartipps`: `index.ts` für HTTP/Rechte/Claude, `logic.ts` rein und in Node getestet). App: `lib/belegLesen.js` bereitet die Datei vor (verkleinern, Base64) und übersetzt das Ergebnis in Formularwerte; `api.belegLesen` in remote/memory/lazy; `Formular` bekommt eine Eigenschaft `vorschlag`, die nur unberührte Felder füllt und markiert; `KostenEintrag` startet die Erkennung, sobald eine Datei gewählt ist.

**Tech Stack:** Deno + `npm:@anthropic-ai/sdk@1.15.0`, Preact + htm, Vitest + jsdom, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-beleg-erkennung-design.md`

## Global Constraints
- Modell `claude-sonnet-5-5`, `output_config: { effort: 'low', format: { type: 'json_schema', schema } }`, `betas: ['server-side-fallback-2026-07-01']`, `fallbacks: 'default'`.
- Erlaubte Dateitypen: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`. PDF max. 8 MB roh; Bilder auf max. 1600 px Kante, JPEG 0,85.
- Nichts wird gespeichert; nur unberührte Felder werden gefüllt.
- Keine Werte aus `.env` ausgeben. Bereitstellen und Pushen nur mit Freigabe.
- Neue App-Datei in `sw.js` vorladen, danach `node tools/sw-version.mjs`.

## Review Focus
1. Mensch tippt Firma, dann kommt das Ergebnis → Firma bleibt.
2. Datei während des Lesens gewechselt → altes Ergebnis wird verworfen.
3. Claude liefert Unsinn (Datum „31.02.“, negativer Betrag, unbekanntes Gewerk-Kürzel, Art „Quittung“) → Feld bleibt leer bzw. Standard.
4. Offline / Fehler 4xx/5xx → Hinweis, Formular unverändert bedienbar, Speichern klappt.
5. Bearbeiten eines bestehenden Eintrags löst keine Erkennung aus.

---

### Task 1: Function `beleg-lesen`
**Files:** Create `supabase/functions/beleg-lesen/logic.ts`, `supabase/functions/beleg-lesen/index.ts`; Test `tests/functions/beleg-lesen.test.js`

**Interfaces – Produces:**
- `bereinige(body) → { ok: true, z: { art: 'beleg'|'angebot', typ, daten, gewerke: [{kurz,name,bereich}], ids: {G1: uuid} } } | { ok: false, fehler }`
- `inhalt(z) → Content-Blöcke` (erst `image`/`document` mit base64, dann `text` mit Gewerkliste und Auftrag)
- `uebersetze(json, ids, art) → { datum?, firma?, art?, gegenstand?, gewerk_id?, betrag?, lohnanteil?, faellig_am?, skonto_bis?, betrag_skonto? }` (nur gültige Werte)
- HTTP: `POST { art, typ, daten, gewerke }` → `200 { felder }`.

- [ ] Tests: bereinige lehnt ab (falsche Art, falscher Typ, keine Daten, zu groß, > 80 Gewerke); ersetzt IDs; inhalt erzeugt `document` für PDF und `image` für JPEG, Text enthält keine UUID; uebersetze verwirft ungültiges Datum, negativen Betrag, unbekanntes Kürzel, unbekannte Art, rundet auf Cent, lässt Beleg-Felder bei Angebot weg.
- [ ] RED → umsetzen → GREEN (`npx.cmd vitest run tests/functions/beleg-lesen.test.js`).

### Task 2: App-Anbindung und Formular
**Files:** Create `bautagebuch/js/lib/belegLesen.js`; Modify `data/remote.js`, `data/memory.js`, `data/lazy.js`, `ui/KostenFormulare.js`, `ui/KostenEintrag.js`, `css/app.css`, `sw.js`; Tests `tests/lib/belegLesen.test.js`, `tests/ui/kosten.test.js`, `tests/data/lazy.test.js`

**Interfaces:**
- `vorbereiten(datei, deps?) → Promise<{ typ, daten } | null>`; `anfrage(art, vorbereitet, gewerke)`; `alsFormwerte(felder) → Formularwerte (Zahlen als Text mit Komma)`.
- `api.belegLesen(anfrage) → { felder }`.
- `Formular({ …, vorschlag })`: füllt Felder aus `vorschlag`, die der Mensch nicht berührt hat; markierte Felder bekommen `.erkannt`.

- [ ] Tests (UI, Vorschau-API mit Stub): neuer Beleg + Datei → Firma/Betrag vorbefüllt, `.erkannt` gesetzt; vorher getippte Firma bleibt; Fehler → Hinweis, Formular da; Bearbeiten ruft `belegLesen` nicht; „📄 Datei wählen“ im ersten Schritt vorhanden. Lib: PDF > 8 MB → null; Bild wird verkleinert; alsFormwerte.
- [ ] RED → umsetzen → GREEN, ganze Suite, e2e, `node tools/sw-version.mjs`, Sichtprüfung im Demo-Modus, Commit.
