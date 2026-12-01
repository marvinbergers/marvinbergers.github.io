# Kosten im Bautagebuch (Stufe 2) – Design

Stand: 01.12.2026 · Ergebnis des Interviews (F1–F15) · löst die Excel-Kostenübersicht ab

## Ziele

- Jederzeit sehen: Budget, was bezahlt, beauftragt und geplant ist, was noch **frei** ist – je Topf, Bereich und Gewerk.
- Sinnvolle, ruhige Grafiken (Balken, keine Torten).
- **Sparhinweise** aus den Zahlen (automatisch) und **Spartipps** von Claude (auf Knopfdruck).
- **Was-wäre-wenn**: Budget verschieben, Tipps probeweise einsetzen, erst mit „übernehmen“ speichern.
- Die bisherige Excel-Datei wird abgelöst; die Dokumentenablage schreibt direkt in die App.

## Nicht-Ziele

- Keine Buchhaltung, keine Bankanbindung, keine Steuerberechnung (nur Summen für §35a/Förderung).
- Keine Verknüpfung der Kosten-Gewerke mit den Foto-Gewerken (später möglich).

## Rechte

- `erlaubte_nutzer.kosten`: `'bearbeiten'` oder `'lesen'` (Standard `'lesen'`).
- Lesen: alle Familienmitglieder (`ist_familie()`); Schreiben: nur `darf_kosten_bearbeiten()`.
- In der Datenbank per RLS abgesichert; Belege im R2-Speicher (`belege/…`) hochladen/löschen ebenfalls nur mit Schreibrecht.
- Die Dokumentenablage schreibt mit dem geheimen Schlüssel vom PC (umgeht RLS).

## Datenschutz im öffentlichen Repository

- Keine Beträge, Firmen oder Namen im Code. Parteien heißen intern `wir`, `eltern`, `gemeinsam`; die Anzeigenamen stehen in den Einstellungen in der Datenbank.
- Spartipps: an die Claude API gehen nur Gewerke, Bereiche und Beträge – keine Namen, Firmen, Adressen.

## Daten

| Tabelle | Inhalt |
|---|---|
| `kosten_gewerke` | bereich, name, din276, eigenleistung, budget_wir/budget_eltern/budget_gemeinsam, notiz, sortierung |
| `kosten_angebote` | datum, firma, gegenstand, gewerk_id, partei, betrag (brutto), lohnanteil, status, geprueft, dokument_key/-name, notiz, extern_id |
| `kosten_belege` | datum, firma, art, gegenstand, gewerk_id, partei, betrag (brutto, Gutschrift negativ), lohnanteil, foerderfaehig, bezahlt_von, faellig_am, skonto_bis, betrag_skonto, bezahlt_am, geprueft, angebot_id, dokument_key/-name, notiz, extern_id |
| `kosten_einstellungen` | schluessel → wert (Töpfe, Flächen, Ampel, Ausbauverpflichtung, Anzeigenamen) |
| `kosten_spartipps` | erstellt_am, tipps (jsonb), modell |

- Alle mit Standardspalten, Papierkorb (außer Einstellungen/Spartipps) und Änderungsverlauf.
- `extern_id` (eindeutig) macht Einträge der Dokumentenablage wiederholbar ohne Doppelungen.
- Status Angebot: Angebot, Vergleichsangebot, beauftragt, Nachtrag offen, Nachtrag beauftragt, abgelehnt.
- Art Beleg: Rechnung, Abschlag, Schlussrechnung, Bon, Gutschrift.

## Rechnung (aus Baukosten.xlsx übernommen)

Je Gewerk und Partei (gemeinsame Beträge werden nach Wohnfläche umgelegt, Anteil wir = Fläche wir / Summe):

- **Ist** = Summe Belege; **bezahlt** = Belege mit „bezahlt am“.
- **Vergeben** = beauftragt + Nachtrag beauftragt.
- **Prognose** = max(Ist, Vergeben + Nachtrag offen, falls vergeben; sonst Angebote + Nachtrag offen, falls Angebote; sonst Budget).
  Vergleichsangebote und abgelehnte zählen nicht.
- Vier Stufen: **bezahlt**; **beauftragt** = max(Vergeben, Ist) − bezahlt; **geplant** = Prognose − max(Vergeben, Ist); **frei** = Budget − Prognose.
- **Töpfe**: wir, eltern (inkl. Anteil gemeinsam), Erwerb (Bereich „Erwerb“), Reserve = Gesamt − Töpfe.
- **Ampel**: gelb ab Prognose/Budget > 100 %, rot ab 110 % (einstellbar).
- **Ausbauverpflichtung** (eltern): Verpflichtung, von uns bezahlt, Prognose, erfüllt %, von den Eltern selbst bezahlt.
- **Steuer/Förderung**: Lohnanteile bezahlt, davon Renovierung Bestand, förderfähige Kosten.

## Oberfläche: Bereich „Kosten“

Neuer Menüpunkt. Am PC breit (zweispaltig), am Handy untereinander.

1. **Kennzahlen**: Budget, Prognose, frei/überplant, bezahlt; „ungeprüft (n)“.
2. **Balken je Topf**, gestapelt bezahlt/beauftragt/geplant/frei, Budgetlinie; überplant rot über die Linie hinaus.
3. **Gewerke**: Liste mit Balken und Ampel, sortiert nach größter Überschreitung; Tipp öffnet Details (Angebote, Belege, Budget bearbeiten).
4. **Geldabfluss**: bezahlte Beträge kumuliert über die Zeit, offene Fälligkeiten als Ausblick.
5. **Nach Bereich**: Rohbau, Ausbau, Technik, Ausstattung, Nebenkosten, Erwerb.
6. **Hinweise** aus den Zahlen und **Spartipps** (Knopf „Spartipps erstellen“, nur mit Schreibrecht).
7. **Was-wäre-wenn**: Umschalter; Budget verschieben (von Gewerk/Partei → nach Gewerk/Partei), Tipps einsetzen; alle Grafiken rechnen mit; „übernehmen“ schreibt die Budgets.
8. Listen **Angebote** und **Belege** mit Filter „ungeprüft“, Beleg-PDF/Foto ansehen, anlegen/ändern/prüfen.
9. **Einstellungen**: Töpfe, Flächen, Ampel, Verpflichtung, Anzeigenamen.

Ohne Schreibrecht sind alle Eingaben ausgeblendet.

## Sparhinweise aus den Zahlen

- Gewerk über Budget (gelb/rot) mit Betrag.
- Nur ein Angebot über 5.000 € und noch nicht beauftragt → Vergleichsangebot.
- Skonto läuft in ≤ 14 Tagen ab / Rechnung fällig oder überfällig.
- Großer Posten (≥ 10.000 €) ohne Angebot → noch beweglich.
- Eigenleistung ohne Materialbudget.
- Topf überplant.

## Spartipps (Claude)

- Supabase Edge Function `spartipps`: prüft Schreibrecht, baut eine anonymisierte Zusammenfassung, ruft die Claude API (Secret `ANTHROPIC_API_KEY`), speichert das Ergebnis in `kosten_spartipps`.
- Jeder Tipp: Titel, Begründung, Gewerk, geschätzte Ersparnis in €. Ein Tipp lässt sich in den Was-wäre-wenn-Modus übernehmen.

## Ablösung der Excel-Datei

1. `tools/kosten/import-excel.mjs` übernimmt `Baukosten.xlsx` einmal (Blätter Budget, Angebote, Belege, Einstellungen), wiederholbar über `extern_id`.
2. Alte Datei → `Baukosten (bis 2026-12, Archiv).xlsx`.
3. `tools/kosten/eintragen.mjs`: Schnittstelle für die Dokumentenablage (JSON + Datei → R2-Upload + Eintrag, `geprueft = false`).
4. Der wöchentliche Export schreibt zusätzlich `Kosten/Baukosten.xlsx` (Werte).
