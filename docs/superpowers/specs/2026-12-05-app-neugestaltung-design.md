# Bautagebuch-App neu gestaltet – Design

Stand: 05.12.2026 · Grundlage: Gespräch mit Marvin und die Entwürfe `richtung-1` bis `richtung-3` und `tagebuch-kosten-1` (Brainstorming-Begleiter, nicht im Repository)

## Warum
Marvin findet die App unübersichtlich: die Einstellungen sind eine lange Seite, die untere Leiste wirkt unstrukturiert, Knöpfe sind teils unnötig riesig, und manche Abläufe sind umständlich, etwa die Löschbestätigung, für die man erst nach unten scrollen muss, oder die kleinen Bilder im Eingang. Vorbild für Aussehen und Bedienung ist die N26-App: ruhige Karten, schwebende Leiste, Pop-ups statt langer Seiten, Einstellungen als anklickbare Liste.

## Ziele
- Jede Seite hat eine klare Hauptaktion; Nebensachen liegen eine Ebene tiefer (Menü, Pop-up, Unterseite).
- Einheitliche Bausteine überall: Karte, Pille, Listenzeile mit „›“, Pop-up von unten, Bestätigung in der Mitte.
- Knöpfe so klein wie möglich, aber gut treffbar (mindestens 40 px hoch, Hauptaktionen 44–50 px) und lesbar (Schrift mindestens 12 px, Leistenbeschriftung 11,5–12 px).
- Auf dem Tablet lässt sich jede Seite scrollen (heute füllt der Plan dort die Seite und blockiert das Scrollen).

## Nicht-Ziele
- Keine neue Technik: Preact + htm ohne Build bleiben, Farben bleiben (`--accent #2f5d50`, `--bg #f6f4ef`, `--warn #a3471c`, Dunkelmodus weiter unterstützt).
- Kein KI-Assistent in der Hilfe (vielleicht später).
- Raum-Editor und Passpunkte in der Einrichtung bleiben in der Bedienung unverändert, bekommen nur den neuen Rahmen.

## Anti-Ziele
- Keine Funktion darf beim Umbau verloren gehen (jede heutige Aktion ist danach noch erreichbar).
- Kein versehentliches Löschen: Löschen fragt immer per Pop-up, Ziel bleibt der Papierkorb (90 Tage).
- Der Plan darf das Scrollen der Seite nicht verhindern, solange er nicht hineingezoomt ist.

## Ansätze
- **A) Schrittweise je Seite umbauen, gemeinsame Bausteine zuerst** – zuerst Leiste, Kopfzeile, Pop-up-Bausteine und CSS-Grundlagen, dann Seite für Seite. Jede Stufe ist für sich nutzbar und kann einzeln veröffentlicht werden.
- B) Alles auf einmal in einem großen Zweig – ein Guss, aber lange nichts Nutzbares und schwer zu prüfen.
- C) Nur CSS umgestalten, Abläufe gleich lassen – billig, löst aber Löschbestätigung, Eingang, Einstellungen nicht.

**Gewählt: A.** Marvin will die ganze App, aber bei begrenztem Budget; Stufen lassen sich einzeln abnehmen.

## Design

### 1. Grundgerüst (alle Seiten)
- **Untere Leiste:** schwebende Pille (abgerundet, leicht durchscheinend, Schatten) mit vier Einträgen Grundriss · Tagebuch · Eingang · Kosten, je Strich-Symbol und Beschriftung (11,5–12 px). Aktiver Eintrag hellgrün hinterlegt. Eingang zeigt die Zahl unsortierter Fotos als rotes Abzeichen.
- **Kopfzeile:** links seitenbezogen (Grundriss: Etagen-Pille „EG ▾“; andere Seiten: Titel groß), rechts eine Pille mit **„?“ (Hilfe)** und **Zahnrad (Einstellungen)** als Strich-Symbole wie in Marvins Vorlage. Das „MB“-Logo und die Suche entfallen.
- **Pop-up von unten** (Blatt mit Griff, abgedunkelter Hintergrund, schließt mit Wischen nach unten, Tipp daneben oder Zurück-Taste) für: Wand-Fotos, neuer Tagebuch-Eintrag, Gewerk-Detail in Kosten, Formulare.
- **Bestätigung in der Mitte** für jedes Löschen und jede nicht umkehrbare Aktion: Titel („Foto in den Papierkorb?“), eine Zeile Erklärung („90 Tage wiederherstellbar.“), Knöpfe „Abbrechen“ (hell) und „Löschen“ (rot). Ersetzt die heutige Bestätigung unten auf der Seite (z. B. „Ja, in den Papierkorb“).
- **Kleine Menüs** (Liste direkt unter einer Pille) für Filter und „⋯“-Aktionen.
- Zurück-Taste des Handys / Wischen vom Rand schließt zuerst ein offenes Pop-up, dann die Unterseite.

### 2. Grundriss
- Kopfzeile: Etagen-Pille · Pille mit **Filter**-Symbol und **Bestand**-Symbol · Abstand · Hilfe/Zahnrad. Tipp auf Filter öffnet ein kleines Menü (Gewerk, Phase); Tipp auf Bestand schaltet den Bestandsplan direkt ein/aus. Jedes Symbol ist für sich hellgrün hinterlegt, solange es aktiv ist.
- Plan in einer Karte, darunter die Raumknöpfe (wie heute).
- **Schwebender Kamera-Knopf** rechts unten über der Leiste (Variante B).
- **+ / − nur am PC** (Gerät mit Maus, `(pointer: fine)`); am Handy Zoomen mit zwei Fingern.
- **Tablet-Fix:** Planhöhe auf allen Geräten begrenzen, sodass die Raumknöpfe ohne Scrollen sichtbar bleiben; ungezoomt lässt ein senkrechtes Wischen über den Plan die Seite scrollen, erst gezoomt verschiebt ein Finger den Plan.
- **Raum angetippt → Vollbild:** Leiste, Raumknöpfe und Kamera-Knopf verschwinden. Oben „‹ EG“ (zurück), Raumname in der Mitte, rechts ein **grüner, hervorgehobener Kamera-Knopf** (wie der schwebende auf der Übersicht). Wände als Pillen mit Fotozahl, unten Boden/Decke. Zurück: „‹ EG“, Wischen vom linken Rand oder Zurück-Taste (Browser-Verlauf).
- Tipp auf eine Wand → Pop-up von unten mit den Fotos der Wand, „Foto aufnehmen“, „Teilen“, „Checkliste“.
- Querformat-Verhalten aus dem letzten Umbau bleibt.

### 3. Tagebuch
- **Übersicht:** Titel „Tagebuch“, Monats-Pille. Darunter eine **Wochenleiste** (Mo–So, heute grün, Punkt unter Tagen mit Eintrag; seitlich wischen = Woche wechseln). Darunter **eine Karte pro Tag**, neueste zuerst, nach Monat gruppiert: Datum groß links, Wetter, die ersten zwei Zeilen Text, bis zu drei Foto-Vorschauen + „+N“, Abzeichen „👷 Leute · Stunden“, Gewerke, rotes Abzeichen bei Problemen.
- **Schwebender Knopf „＋ Eintrag“** öffnet das Pop-up für heute.
- **Ein Tag:** „‹ Tagebuch“, „Teilen“, „⋯“ (Kopieren, Löschen). Titel mit Wochentag und Datum, Wetter mit Hinweis „automatisch“. Einträge als Liste mit farbigem Rand und kleiner Überschrift **Art · Gewerk** (Arbeiten grün, Lieferung neutral, Problem/Absprache rot). Fotos als Reihe (Tipp = groß). Karte „Anwesend“ mit Stunden je Person/Firma und Summe.
- **Pop-up „Neuer Eintrag“:** vier Kacheln **Arbeiten · Lieferung · Problem / Absprache · Anwesenheit**, dann Gewerk-Auswahl (optional) und Textfeld mit Hinweis aufs Diktieren (Mikrofon der Handy-Tastatur), daneben Kamera-Knopf, „Speichern“. Bei „Anwesenheit“ stattdessen Person/Firma + Stunden + Gewerk; das Datenmodell bleibt (eine Zeile `anwesenheit` je Person/Firma und Tag, erneutes Eintragen ändert diese Zeile). Auf der Tagesseite öffnet „＋ Eintrag“ das Pop-up für diesen Tag, auch rückwirkend. Bestehende Einträge bleiben antippbar zum Bearbeiten (mit Verlauf); Löschen über die Bestätigung in der Mitte.
- **Neu: Gewerk je Eintrag.** Die drei Arten gibt es schon (`tag_abschnitte.typ` = `arbeiten` / `lieferungen` / `probleme`). Neu ist eine optionale Spalte `gewerk_id` (Bau-Gewerke aus `gewerke`) per Migration `0010`. Die Migration wird vor der Veröffentlichung von Stufe 4 eingespielt (Claude per Supabase-CLI nach Marvins Freigabe); alte Einträge in der Offline-Warteschlange ohne `gewerk_id` bleiben gültig.
- **Stunden-Auswertung** (heute Tabelle unter der Liste) wandert in eine Zeile „Stunden (Eigenleistung) ›“ am Ende der Übersicht, die eine Unterseite mit Person / Monat / Gewerk öffnet.

### 4. Eingang
- Titel „Eingang · N“, rechts Pille „Auswählen“.
- **Zwei Fotos pro Reihe**, groß. Tipp → **Vollbild**: wischen zum nächsten Foto, oben ✕, „2 / 4“, Aufnahmezeit; unten „Einsortieren …“ und „In den Papierkorb“ (mit Bestätigung in der Mitte).
- „Auswählen“: Haken auf den Fotos, unten „Einsortieren (N)“ und Papierkorb-Knopf.

### 5. Kosten
- **Oben eine Karte:** „Ausgegeben“ als große Zahl, Balken mit bezahlt (voll) und Prognose (schraffiert), darunter Budget · Prognose · Offen (rot, wenn negativ). Keine Parteien-Pille mehr (siehe 5a).
- **Hinweise** als eine Warnkarte (die wichtigste, „›“ führt zur Liste aller).
- **Gewerke** als Liste mit **Ampel-Balken**. Farbe und Reihenfolge kommen unverändert aus der heutigen Logik: `ampel(prognose, budget, e)` mit den Schwellen aus den Kosten-Einstellungen, sortiert nach größter Abweichung `prognose − budget`. Der Balken zeigt Prognose im Verhältnis zum Budget; rechts Prozent bzw. Mehrbetrag; darunter „Prognose von Budget“. Nur die Darstellung ist neu.
- **Auswertungen** als Listenzeilen mit „›“, je eine Unterseite: Diagramm nach Gewerk, Steuer & Förderung, Ausbauverpflichtung, Was wäre, wenn …, Spartipps.
- **Zuletzt:** die letzten Belege mit Mini-Vorschau (bei Bildern das Bild selbst über die vorhandene Download-Adresse, bei PDF oder ohne Dokument ein Symbol; kein neues Vorschaubild), ungeprüfte rot markiert.
- **Verwaltung** (Marvins Wahl: alles bleibt in Kosten) als Listenzeilen unter den Gewerken: „Alle Belege ›“ und „Alle Angebote ›“ (vollständige Listen mit Filter alle / ungeprüft / offen und „Als geprüft markieren“) sowie „Kosten-Einstellungen ›“ (Budgets, Rechenregeln, „+ Gewerk“). Die Reiterleiste in Kosten entfällt.
- **Schwebender Knopf „＋ Beleg“** (Kamera zuerst, dann Formular im Pop-up). Nur sichtbar, wer Kosten bearbeiten darf.
- **Tipp auf ein Gewerk → Pop-up:** Name, Mehrbetrag, Balken, Zahlen **Angebot · Bezahlt · davon Nachtrag**, Reiter **Belege · Angebote · Aufteilung**, unten „＋ Angebot“ und „📷 Beleg“.
- **Neu: Nachträge getrennt ausweisen.** Nachträge gibt es schon als Angebots-Status (`Nachtrag offen` / `Nachtrag beauftragt`). Die Anzeige trennt die Überschreitung `ü = max(0, prognose − budget)` in **„davon Nachträge“ = min(ü, Summe der Angebote mit Status `Nachtrag offen` oder `Nachtrag beauftragt`)** und **„echte Überschreitung“ = ü − davon Nachträge**. Im Gewerk-Pop-up steht unter „davon Nachtrag“ dieselbe Nachtrag-Summe; Belege, deren `angebot_id` auf ein Nachtrag-Angebot zeigt, tragen ein Abzeichen „Nachtrag“. Keine Datenbank-Änderung nötig.

### 5a. Kosten: ein Kostenträger statt Aufteilung (neu)
Marvin und seine Partnerin tragen alle Kosten; die Eltern geben eventuell später einen Zuschuss. Die Aufteilung auf zwei Parteien entfällt.
- **Ein Budget je Gewerk.** Migration `0011` fügt `kosten_gewerke.budget` hinzu und füllt es mit `budget_wir + budget_eltern + budget_gemeinsam`. Die alten Spalten bleiben unangetastet in der Datenbank (keine Daten weg), die App liest und schreibt nur noch `budget`. Gesamtbudget wie heute `budget_gesamt`.
- **Belege und Angebote ohne Partei.** Felder `partei` und `bezahlt_von` werden nicht mehr angezeigt und nicht mehr gerechnet; vorhandene Werte bleiben gespeichert. Umlage nach Wohnfläche (`anteilWir`, `umlage`), Töpfe je Partei und `SEITEN` entfallen in der Rechnung; der freie Rest heißt nur noch „Reserve“.
- **Finanzierung** als Karte unter der großen Zahl: Eigenes Budget · Möglicher Zuschuss (Betrag in den Kosten-Einstellungen, Schlüssel `zuschuss_moeglich`) · Erhalten (Summe aus neuer Tabelle `kosten_zuschuesse` mit `datum`, `betrag`, `notiz`, gleiche Rechte wie andere Kosten-Tabellen). Hinweiszeile, wenn „Offen“ negativ ist: „Zuschuss könnte bis X € decken“. Ampel und Prognose rechnen nur gegen das eigene Budget.
- **Ausbauverpflichtung bleibt**, aber ohne Parteien: Haken `zur_verpflichtung` (boolean) am Gewerk (Vorgabe) und am Beleg (`null` = wie das Gewerk, sonst überschreibt er). Erfüllt = Summe der bezahlten Belege mit Haken gegen den Zielbetrag `verpflichtung_eltern` (Bezeichnung über `name_eltern` wie heute). Die Zeile „von den Eltern selbst bezahlt“ entfällt. Beim Umbau bekommen Belege mit `partei = 'eltern'` den Haken; Belege mit `partei = 'gemeinsam'` bleiben ohne und erscheinen einmalig in einem Hinweis „N Belege prüfen: zählen sie zur Ausbauverpflichtung?“.
- **Kostenregister-Import** (`eintragen.mjs`, außerhalb dieses Repositorys) vor Stufe 5 prüfen: schreibt er Budgets in die alten Spalten, muss er künftig `budget` setzen.
- Migrationen `0010`/`0011` spielt Claude erst nach Marvins Freigabe per Supabase-CLI ein.

### 6. Einstellungen
- Zahnrad → Seite „Einstellungen“ als **gruppierte Liste**, jede Zeile mit Symbol, Titel, grauer Unterzeile (z. B. „3 Etagen · Räume · Nordrichtung“) und „›“ zur Unterseite:
  - **Haus:** Etagen & Grundrisse, Standort (für das Wetter)
  - **Bauprojekt:** Gewerke, Phasen, Firmen & Personen
  - **Fotos & Ablage:** Foto-Checklisten, Dokumente, Archiv, Papierkorb
- Unterseiten enthalten die heutigen Formulare, Löschen dort ebenfalls mit Bestätigung in der Mitte.

### 7. Hilfe
- „?“ → Seite „Hilfe“ mit Suchfeld oben und vorgefertigten Erklärungen (Titel + 2–5 Sätze), gruppiert nach Bereich (Grundriss, Tagebuch, Eingang, Kosten, Einstellungen).
- Die Suche filtert in Titel, Text und Stichwörtern, ohne Groß-/Kleinschreibung; keine Treffer → „Nichts gefunden“.
- Texte liegen in einer Datei im Repository (z. B. `js/lib/hilfe.js`) und werden mit der App ausgeliefert, funktionieren also offline.

## Entscheidungen, die ich getroffen habe (bitte prüfen)
- Die Kacheln im Eintrag-Pop-up heißen wie die vorhandenen Arten: Arbeiten, Lieferung, Problem / Absprache (statt „Leistung / Mangel / Notiz“ aus dem Entwurf), damit keine Daten umgezogen werden müssen.
- Gewerk je Tagebuch-Eintrag ist optional.
- Ampel und Sortierung bleiben die heutige Logik (Prognose gegen Budget, Schwellen aus den Kosten-Einstellungen); nur die Darstellung ändert sich.
- Nachtrag-Aufteilung per Formel oben (Nachträge offen und beauftragt zählen).
- Kosten: alte Budget- und Parteien-Spalten bleiben in der Datenbank, werden nur nicht mehr genutzt; Zuschuss-Zahlungen in eigener Tabelle; „von den Eltern selbst bezahlt“ entfällt.
- „+ Beleg“ öffnet zuerst die Kamera; ohne Foto geht es über „Ohne Foto“ im selben Pop-up.
- Reihenfolge der Stufen: 1 Grundgerüst + Bestätigung/Pop-up-Bausteine → 2 Grundriss (inkl. Tablet-Fix) → 3 Eingang → 4 Tagebuch → 5 Kosten → 6 Einstellungen → 7 Hilfe. Jede Stufe einzeln veröffentlichbar.

## Für die Umsetzung offen (Entscheidung des Umsetzers)
- Genaue Abstände, Schatten, Symbole (Strich-Symbole, 2 px, 20–22 px), solange die Mindestgrößen oben eingehalten werden.
- Login, Erst-Einrichtung, Teilen, Verlauf, Papierkorb-Seite: nur in den neuen Stil bringen (Karten, Pillen, Bestätigung in der Mitte), Abläufe bleiben.
- Wie das Wischen vom linken Rand technisch umgesetzt wird (z. B. Browser-Zurück auf iOS nutzen).
- Text der Hilfe-Einträge (mit Marvin abstimmen, kurz und deutsch).
- Tests: Bestätigungs-Pop-up, Raum-Vollbild + Zurück, Eingang-Vollbild, Eintrag mit Gewerk, Ampel-Berechnung und Nachtrag-Trennung (Unit), Tablet-Scroll (e2e).
