# Kosten-Werkzeuge (PC)

Alle Werkzeuge nutzen die Zugangsdaten aus `tools/export/.env` (siehe `tools/export/README.md`).

## 1. Einmalige Übernahme der Excel-Datei

```
node tools/kosten/import-excel.mjs --datei "C:\…\02 Finanzierung und Kosten\Baukosten.xlsx" --probe
node tools/kosten/import-excel.mjs --datei "C:\…\02 Finanzierung und Kosten\Baukosten.xlsx" --dokumente "C:\…\Haus Umbau"
```

- `--probe` liest nur und zeigt, was übernommen würde.
- `--dokumente` sucht die in den Spalten „Dokument“ genannten PDFs rekursiv in diesem Ordner und lädt sie hoch.
- Wiederholbar: Bereits Übernommenes wird erkannt und nicht doppelt angelegt.
- Danach die alte Datei umbenennen: `Baukosten (bis 2026-12, Archiv).xlsx`.

Übernommen werden die Blätter **Budget** (Gewerke mit Budgets), **Angebote**, **Belege** und **Einstellungen**
(Töpfe, Flächen, Ampel, Ausbauverpflichtung). Die Parteinamen kommen aus den Spalten „Budget &lt;Name&gt;“.

## 2. Schnittstelle für die Dokumentenablage

Die Ablage ruft für jede erkannte Rechnung, jeden Bon und jedes Angebot auf:

```
node tools/kosten/eintragen.mjs --json eintrag.json --datei "C:\…\Rechnung.pdf"
```

`eintrag.json`:

```json
{
  "typ": "beleg",
  "datum": "2026-12-01",
  "firma": "Baumarkt",
  "art": "Bon",
  "gegenstand": "Schrauben, Dübel",
  "gewerk": "Trockenbau",
  "partei": "gemeinsam",
  "betrag": 49.90,
  "lohnanteil": null,
  "faellig_am": null,
  "skonto_bis": null,
  "betrag_skonto": null,
  "bezahlt_am": "2026-12-01",
  "bezahlt_von": "wir",
  "foerderfaehig": false,
  "notiz": null
}
```

- `typ`: `beleg` oder `angebot` (Angebote haben `status` statt `art`).
- `art`: Rechnung, Abschlag, Schlussrechnung, Bon, Gutschrift. `status`: Angebot, Vergleichsangebot, beauftragt, Nachtrag offen, Nachtrag beauftragt, abgelehnt.
- `partei`: `wir`, `eltern`, `gemeinsam` oder der Anzeigename aus den Einstellungen. `bezahlt_von`: `wir` oder `eltern` (bzw. Anzeigename).
- `gewerk`: Name wie in der App (Groß-/Kleinschreibung egal); unbekannt → ohne Gewerk.
- Beträge brutto, Zahl oder deutscher Text („1.234,50“). Datum `JJJJ-MM-TT` oder `TT.MM.JJJJ`.
- Kennung gegen Doppelungen: `extern_id` (z. B. die Dokument-ID der Ablage), sonst der Dateiname.
- Neue Einträge sind **ungeprüft** und erscheinen in der App unter Kosten → Belege → „ungeprüft“.
- Ein zweiter Aufruf mit derselben Kennung ändert nichts (in der App korrigierte Werte bleiben); `--aktualisieren` überschreibt.
- Ausgabe: eine Zeile JSON `{"status":"neu"|"vorhanden"|"aktualisiert","id":"…"}`; Exitcode ≠ 0 bei Fehlern.

## 3. Archiv

Der wöchentliche Export (`tools/export/export.mjs`) schreibt zusätzlich:

```
Bautagebuch-Archiv/Kosten/Baukosten.xlsx       Übersicht, Budget, Angebote, Belege, Einstellungen (nur Werte)
Bautagebuch-Archiv/Kosten/Belege/…             alle Rechnungen, Bons und Angebote als Dateien
```
