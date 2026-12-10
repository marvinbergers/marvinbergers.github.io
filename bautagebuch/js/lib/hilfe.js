// Hilfetexte der App: kurz, deutsch, offline (kommen mit dem Service Worker). Keine KI.
// Jeder Eintrag: Bereich, Titel, 2–5 Sätze, Stichwörter für die Suche.

export const BEREICHE = [
  { key: 'grundriss', titel: 'Grundriss' },
  { key: 'tagebuch', titel: 'Tagebuch' },
  { key: 'eingang', titel: 'Eingang' },
  { key: 'gewerke', titel: 'Gewerke' },
  { key: 'kosten', titel: 'Kosten' },
  { key: 'einstellungen', titel: 'Einstellungen' },
];

export const HILFE = [
  { bereich: 'grundriss', titel: 'Etage wechseln', stichworte: ['Stockwerk', 'EG', 'OG', 'KG', 'DG'],
    text: 'Tippe oben links auf die Etagen-Pille und wähle die Etage. Die App merkt sich die zuletzt gewählte Etage.' },
  { bereich: 'grundriss', titel: 'Raum und Wand öffnen', stichworte: ['Stelle', 'Wand', 'Boden', 'Decke'],
    text: 'Tippe auf einen Raum, dann auf eine Wand, den Boden oder die Decke. Unten öffnet sich die Stelle mit allen Fotos. Die Zahl an der Wand zeigt, wie viele Fotos dort schon liegen.' },
  { bereich: 'grundriss', titel: 'Foto an einer Wand aufnehmen', stichworte: ['Kamera', 'Bild', 'aufnehmen'],
    text: 'Öffne die Wand und tippe auf „📷 Foto aufnehmen“. Gewerk und Phase kannst du direkt danach wählen. Ohne Netz bleibt das Foto auf dem Handy und wird später hochgeladen.' },
  { bereich: 'grundriss', titel: 'Zoomen und verschieben', stichworte: ['vergrößern', 'Finger', 'wischen', 'Zoom'],
    text: 'Mit zwei Fingern ziehst du den Grundriss größer oder kleiner. Mit einem Finger verschiebst du ihn, sobald er vergrößert ist. Ein Tipp auf einen Raum zoomt auf diesen Raum.' },
  { bereich: 'grundriss', titel: 'Filter und Bestandsplan', stichworte: ['Gewerk', 'Phase', 'alter Plan', 'Bestand'],
    text: 'Das Filter-Symbol zeigt nur Fotos eines Gewerks oder einer Phase; Räume ohne Treffer werden blass. Das Bestand-Symbol blendet den alten Plan ein, falls einer hinterlegt ist. Aktive Symbole sind hellgrün hinterlegt.' },

  { bereich: 'tagebuch', titel: 'Tag ansehen', stichworte: ['Woche', 'Datum', 'Kalender', 'Monat'],
    text: 'Oben siehst du die Woche; wische zur Seite für die Woche davor oder danach. Tippe auf einen Tag, um seine Einträge, Fotos und das Wetter zu sehen. Über die Monats-Pille springst du in einen anderen Monat.' },
  { bereich: 'tagebuch', titel: 'Eintrag schreiben', stichworte: ['Arbeiten', 'Lieferung', 'Problem', 'Absprache', 'Notiz'],
    text: 'Tippe auf „+ Eintrag“ und wähle die Art: Arbeiten, Lieferung oder „Problem / Absprache“. Schreibe kurz, was passiert ist, und wähle bei Bedarf ein Gewerk. Aus der Übersicht landet der Eintrag beim heutigen Tag, auf der Seite eines Tages bei diesem Tag.' },
  { bereich: 'tagebuch', titel: 'Anwesenheit eintragen', stichworte: ['Stunden', 'Handwerker', 'Firma', 'Person'],
    text: 'Unter „+ Eintrag“ hältst du mit der Kachel „Anwesenheit“ fest, wer auf der Baustelle war und wie lange. Die Stunden zählen pro Tag zusammen. Personen und Firmen pflegst du unter Einstellungen.' },
  { bereich: 'tagebuch', titel: 'Wetter', stichworte: ['Temperatur', 'Regen', 'Standort'],
    text: 'Das Wetter wird beim ersten Eintrag eines Tages einmal für den Standort des Hauses geholt. Fehlte da der Standort oder das Netz, trägst du es auf der Tagesseite mit „ändern“ von Hand ein.' },

  { bereich: 'eingang', titel: 'Was liegt im Eingang?', stichworte: ['unsortiert', 'Galerie', 'Import'],
    text: 'Im Eingang landen Fotos, die noch keiner Stelle im Grundriss zugeordnet sind. Das sind schnelle Fotos, geteilte Bilder und importierte Bilder aus der Galerie. Die Zahl in der Leiste unten zeigt, wie viele noch warten.' },
  { bereich: 'eingang', titel: 'Fotos einsortieren', stichworte: ['zuordnen', 'Stelle', 'Wand', 'Auswählen'],
    text: 'Tippe auf „Auswählen“ und markiere ein oder mehrere Fotos. Mit „Einsortieren (N)“ wählst du Raum und Wand, Gewerk und Phase. Danach verschwinden die Fotos aus dem Eingang.' },
  { bereich: 'eingang', titel: 'Foto löschen', stichworte: ['entfernen', 'Papierkorb', 'wiederherstellen'],
    text: 'Öffne ein Foto groß und tippe auf „In den Papierkorb“. Nach der Rückfrage liegt es 90 Tage im Papierkorb und lässt sich dort wiederherstellen.' },
  { bereich: 'eingang', titel: 'Upload und Warteschlange', stichworte: ['offline', 'hochladen', 'Netz', 'Synchronisieren'],
    text: 'Fotos werden zuerst auf dem Handy gespeichert und dann hochgeladen. Ohne Netz warten sie in der Warteschlange; oben zeigt eine kleine Anzeige, wie viele noch fehlen. Lass die App offen, bis alles hochgeladen ist.' },

  { bereich: 'gewerke', titel: 'Gewerke-Übersicht lesen', stichworte: ['Zeitplan', 'Balkenplan', 'Gantt', 'wann', 'Monat'],
    text: 'Jede Zeile ist ein Gewerk mit seinem geplanten Zeitraum, die rote Linie ist heute. Dunkelgrün arbeitet eine Firma, hellgrün ist Eigenleistung, gestreift ist in einem anderen Gewerk enthalten, gestrichelt optional und grau fertig. Rote Rauten sind Fristen. Tippe auf eine Zeile, um das Gewerk zu öffnen; wische zur Seite, wenn der Plan breiter als der Bildschirm ist.' },
  { bereich: 'gewerke', titel: 'Fristen eintragen und abhaken', stichworte: ['Frist', 'Termin', 'erinnern', 'erledigt', 'überfällig'],
    text: 'Öffne ein Gewerk und trage unter „Fristen“ Datum und Aufgabe ein, zum Beispiel „beauftragen“. Mit dem Kreis hakst du eine Frist ab, ein zweiter Tipp öffnet sie wieder. Die nächsten drei Fristen stehen auf der Übersicht, überfällige zuerst und in Rot.' },
  { bereich: 'gewerke', titel: 'Stand eines Gewerks', stichworte: ['Status', 'beauftragt', 'läuft', 'fertig', 'Angebote'],
    text: 'Den Stand rechnet die App selbst aus: fertig, wenn du es als fertig markiert hast; läuft, wenn heute im Zeitraum liegt; beauftragt, sobald ein Angebot beauftragt ist. Sonst steht dort Eigenleistung, Angebote da oder offen. Angebote trägst du wie gewohnt unter Kosten ein.' },
  { bereich: 'gewerke', titel: 'Eigenleistung: Dauer aus Stunden', stichworte: ['Eigenleistung', 'Stunden', 'Woche', 'Aufwand', 'selbst', 'Firma', 'Ausführung'],
    text: 'Ob ein Gewerk Eigenleistung ist oder eine Firma es macht, stellst du im Pop-up des Gewerks unter „Ausführung“ um. Bei Eigenleistung trägst du Start und Aufwand in Stunden ein; das Ende rechnet die App aus den Wochenstunden unten auf der Seite. Laufen mehrere Eigenleistungen gleichzeitig, teilen sie sich die Stunden. Setzt du selbst ein Ende, zeigt die App, wie viele Stunden bis dahin fehlen.' },
  { bereich: 'kosten', titel: 'Die große Zahl', stichworte: ['Übersicht', 'ausgegeben', 'Budget', 'Prognose', 'Reserve'],
    text: 'Oben steht, was schon bezahlt ist. Der Balken zeigt bezahlt und die Prognose gegen die Budgetlinie. Darunter siehst du Budget, Prognose und Offen; ein roter Wert bei Offen heißt, die Prognose liegt über dem Budget.' },
  { bereich: 'kosten', titel: 'Beleg erfassen', stichworte: ['Rechnung', 'Quittung', 'Foto', 'Kassenbon'],
    text: 'Tippe auf „+ Beleg“ und nimm die Rechnung mit der Kamera auf oder wähle „Ohne Foto“. Trage Firma, Betrag und Gewerk ein. Ein Beleg ohne Zahlungsdatum gilt als offen.' },
  { bereich: 'kosten', titel: 'Gewerke und Ampel', stichworte: ['Gewerk', 'rot', 'gelb', 'grün', 'überschritten'],
    text: 'Jedes Gewerk hat einen Balken in Ampelfarbe: grün im Budget, gelb leicht darüber (bis 10 %), rot deutlich darüber. Die Grenzen stellst du unter Kosten-Einstellungen ein. Tippe auf ein Gewerk für Belege, Angebote und die Aufteilung; dort legst du auch neue an.' },
  { bereich: 'kosten', titel: 'Nachträge', stichworte: ['Nachtrag', 'Mehrkosten', 'Angebot'],
    text: 'Ein Angebot mit dem Status „Nachtrag offen“ oder „Nachtrag beauftragt“ ist eine Mehrleistung zum Auftrag. Belege dazu tragen das Abzeichen „Nachtrag“. Im Gewerk siehst du, welcher Teil einer Überschreitung aus Nachträgen kommt.' },
  { bereich: 'kosten', titel: 'Optional oder in anderem Gewerk enthalten', stichworte: ['optional', 'später', 'enthalten', 'Status', 'doppelt'],
    text: 'Unter „Gewerk bearbeiten“ → Status stellst du ein Gewerk auf „optional / später“ oder „in anderem Gewerk enthalten“, zum Beispiel die Fassade im Holzbau-Angebot. Optionale zählen dann nicht in Prognose und Gesamtsumme; bei „enthalten in …“ zählt nur noch das gewählte Gewerk mit seinem Angebot und Budget, damit nichts doppelt zählt. Deckt dessen Budget die Leistung noch nicht ab, erhöhe es dort. Beide stehen in der Liste unten. Optionale Gewerke siehst du oben in der eigenen Zeile „Optional / später“.' },
  { bereich: 'kosten', titel: 'Beleg automatisch auslesen', stichworte: ['erkennen', 'auslesen', 'PDF', 'Foto', 'Betrag', 'Firma', 'Claude'],
    text: 'Bei einem neuen Beleg oder Angebot liest die App ein Foto oder PDF aus, sobald du es wählst („📷 Foto aufnehmen“, „📄 Datei wählen“ oder das Dateifeld im Formular). Datum, Firma, Betrag, Fälligkeit, Skonto und ein passendes Gewerk werden vorgeschlagen; bei Kassenbons und Kartenzahlungen auch „bezahlt am“ und mit ✨ markiert – bitte prüfen, gespeichert wird erst mit „Speichern“. Was du schon eingetippt hast, bleibt stehen. Dafür geht das Dokument an Claude; ohne Netz füllst du das Formular wie gewohnt selbst aus.' },
  { bereich: 'kosten', titel: 'Beleg als bezahlt markieren', stichworte: ['bezahlt', 'überwiesen', 'Zahlung', 'offen', 'Bank'],
    text: 'Öffne einen offenen Beleg und tippe „✓ Heute bezahlt“ – oder trage bei „bezahlt am“ das Datum der Überweisung ein. Nur bezahlte Belege zählen bei „Ausgegeben“, im Geldabfluss, bei der Ausbauverpflichtung und bei den Lohnanteilen für die Steuer. Offene Belege findest du unter „Alle Belege“ mit dem Filter „offen“.' },
  { bereich: 'kosten', titel: 'Ausbauverpflichtung', stichworte: ['Verpflichtung', 'Ziel', 'Haken', 'prüfen'],
    text: 'Gewerke und Belege können zur Ausbauverpflichtung zählen. Der Haken am Gewerk gilt für alle seine Belege, ein Beleg kann ihn überschreiben. Unter „Ausbauverpflichtung“ siehst du den Stand und ordnest die Belege unter „Bitte prüfen“ mit Ja oder Nein zu.' },
  { bereich: 'kosten', titel: 'Zuschuss und Finanzierung', stichworte: ['Förderung', 'Zuschuss', 'Eigenmittel'],
    text: 'Die Karte Finanzierung zeigt Eigenmittel, möglichen Zuschuss und bereits erhaltene Zuschüsse. Erhaltene Zuschüsse trägst du unter Kosten-Einstellungen ein.' },
  { bereich: 'kosten', titel: 'Was wäre, wenn', stichworte: ['Simulation', 'verschieben', 'Spartipps'],
    text: 'Hier verschiebst du probeweise Budget zwischen Gewerken und siehst sofort die Wirkung. Nichts wird gespeichert, bis du „Übernehmen“ bestätigst. Auf der Seite Spartipps setzt „probeweise einsetzen“ einen Tipp direkt hier ein.' },

  { bereich: 'einstellungen', titel: 'Etagen und Grundrisse', stichworte: ['Plan', 'hochladen', 'Nordrichtung', 'Bild'],
    text: 'Lege für jede Etage einen Namen an und lade den Grundriss als Bild hoch. Mit dem Regler stellst du die Nordrichtung ein. Ein alter Bestandsplan kann zusätzlich hinterlegt werden.' },
  { bereich: 'einstellungen', titel: 'Räume zeichnen', stichworte: ['Raum', 'Ecken', 'Vieleck', 'Fläche'],
    text: 'Öffne unter der Etage „Räume“ und tippe „+ Neuer Raum“. Tippe die Ecken nacheinander an und schließe mit einem Tipp auf den ersten Punkt oder mit „Fertig“. Ecken in der Nähe eines Nachbarraums rasten dort ein.' },
  { bereich: 'einstellungen', titel: 'Passpunkte für den Bestandsplan', stichworte: ['Bestand', 'ausrichten', 'Punkte'],
    text: 'Damit der alte Plan genau über dem neuen liegt, tippe zwei markante Punkte im neuen Plan an. Danach dieselben zwei Punkte im Bestandsplan. Die App richtet beide Pläne daran aus.' },
  { bereich: 'einstellungen', titel: 'Standort für das Wetter', stichworte: ['Koordinaten', 'Breite', 'Länge'],
    text: 'Trage Breite und Länge des Hauses ein, mit Punkt oder Komma. Daraus kommt das Wetter im Tagebuch.' },
  { bereich: 'einstellungen', titel: 'Papierkorb', stichworte: ['löschen', 'wiederherstellen', 'gelöscht', '90 Tage'],
    text: 'Gelöschte Fotos, Einträge, Belege und Listeneinträge liegen 90 Tage im Papierkorb. Dort stellst du sie mit einem Tipp wieder her, danach entfernt sie der wöchentliche Export endgültig. Gelöschte Foto-Checklisten sind sofort weg.' },
  { bereich: 'einstellungen', titel: 'Archiv herunterladen', stichworte: ['ZIP', 'Export', 'Sicherung', 'Backup'],
    text: 'Unter Archiv lädst du einen Monat mit Daten und Fotos als ZIP herunter. Das vollständige Archiv erstellt der wöchentliche Export.' },
];

const klein = (s) => `${s ?? ''}`.toLocaleLowerCase('de-DE');

/** Filtert die Hilfe: jedes Wort der Suche muss in Titel, Text oder Stichwörtern vorkommen (Groß-/Kleinschreibung egal). */
export function sucheHilfe(q, eintraege = HILFE) {
  const woerter = klein(q).split(/\s+/).filter(Boolean);
  if (!woerter.length) return eintraege;
  return eintraege.filter((h) => {
    const heu = klein([h.titel, h.text, ...(h.stichworte ?? [])].join(' '));
    return woerter.every((w) => heu.includes(w));
  });
}
