# Beleg-Erkennung beim Hochladen – Design (kurz)

**Stand:** 06.12.2026, vom Nutzer freigegeben („Ja, passt“).

## Absicht
Wer in der App einen Beleg oder ein Angebot als Foto oder PDF hochlädt, soll Betrag, Firma, Datum usw. nicht abtippen müssen. Die App liest das Dokument aus und füllt das Formular vor; der Mensch prüft und speichert.

## Ziele / Nicht-Ziele
- Ziel: neue Belege und neue Angebote, Foto (Kamera) oder Datei (PDF/Bild). Erkannte Felder: Datum, Firma, Art (nur Beleg), Gegenstand, Betrag brutto, Lohnanteil, fällig am, Skonto bis, Betrag mit Skonto (nur Beleg) und ein Gewerk-Vorschlag aus der eigenen Gewerke-Liste.
- Nicht-Ziel: bestehende Einträge nachträglich auslesen; Belege aus der Ablage (die liest schon `kosten.py` am PC); automatisches Speichern.
- Anti-Ziel: Es wird nie etwas ohne „Speichern“ gespeichert. Was der Mensch schon eingetippt hat, wird nie überschrieben.

## Ansätze
1. **Supabase Edge Function `beleg-lesen` mit Claude (gewählt).** Gleicher Schlüssel und gleiche Rechteprüfung wie `spartipps`. Liest auch Handschrift, schiefe Fotos und PDFs, schlägt ein Gewerk vor. Kostet etwa 1–2 Cent je Beleg, braucht Netz.
2. On-Device-Texterkennung (OCR im Browser): kostenlos, aber nur Rohtext, unzuverlässig bei Beträgen, kein Gewerk-Vorschlag, große Bibliothek. Verworfen.
3. Über die PC-Ablage (`kosten.py`): hilft unterwegs nicht. Verworfen.

## Entscheidungen
- Modell: `claude-sonnet-5-5` (günstiger als spartipps, reicht fürs Auslesen), `effort: low`, strukturierte Ausgabe (JSON-Schema), Server-Fallback bei Ablehnung wie bei spartipps.
- Rechte: angemeldet + `darf_kosten_bearbeiten()`; sonst 401/403.
- Gesendet werden nur das Dokument und die Gewerk-Namen/Bereiche (IDs als G1, G2 … ersetzt). Nichts wird in der Datenbank gespeichert.
- App: Bilder werden vorher auf max. 1600 px verkleinert (JPEG); PDFs bis 8 MB gehen unverändert, größere werden nicht ausgelesen.
- Ablauf: Neuer Beleg fragt wie bisher „📷 Foto aufnehmen“ / „Ohne Foto“, dazu neu „📄 Datei wählen“. Sobald bei einem neuen Beleg/Angebot eine Datei gewählt ist (auch über das Dateifeld im Formular), steht „Beleg wird gelesen …“ im Formular; das Formular bleibt bedienbar. Das Ergebnis füllt nur Felder, die der Mensch noch nicht angefasst hat; diese Felder sind leicht markiert („erkannt – bitte prüfen“).
- Ohne Netz oder bei Fehler: kurzer Hinweis „Konnte den Beleg nicht lesen – bitte selbst ausfüllen.“, sonst wie heute. Ein älteres Ergebnis (Datei inzwischen gewechselt) wird verworfen.
- Vorschau (`?demo`): feste Beispielwerte statt Claude.

## Dem Bauenden überlassen
CSS der Markierung, genaue Hinweistexte, Aufteilung in Dateien.
