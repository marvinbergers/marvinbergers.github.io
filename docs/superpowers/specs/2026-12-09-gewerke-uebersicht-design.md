# Gewerke-Übersicht mit Zeitplan und Fristen – Design

Stand: 9.12.2026 · abgestimmt im Gespräch (Entwurf A, Weg 1)

## Wozu

Beim Umbau will ich mit einem Blick sehen, **wann welches Gewerk ungefähr geplant ist** und **wann welche Fristen anstehen**
(Angebot einholen, beauftragen, bestellen, fertig bis …). Ansprechpartner und Kontakte kommen in einem zweiten Schritt.
Die Übersicht soll schön aussehen und einfach zu bedienen sein.

Heute gibt es zwei getrennte Gewerke-Listen: `gewerke` (Tagebuch, Fotos, Grundriss-Filter; enthält nur „Elektro“, 7 Fotos
hängen daran, keine Tagebuch-Einträge, keine Firmen) und `kosten_gewerke` (32 Gewerke mit Budget und Status). Termine gibt
es nirgends. Die Listen werden **zusammengeführt**.

## Ziele

- Neuer Reiter **„Gewerke“** in der unteren Leiste (fünfter Reiter) mit Balkenplan und den nächsten Fristen.
- Je Gewerk: ungefährer Zeitraum (Start, Ende), beliebig viele **Fristen mit Bezeichnung**, abhakbar.
- **Stand** je Gewerk wird automatisch abgeleitet, nur „fertig“ setze ich selbst.
- **Eine** Gewerke-Liste für die ganze App: `kosten_gewerke`. Tagebuch, Fotos, Grundriss, Eingang wählen daraus.

## Nicht-Ziele (jetzt)

- Ansprechpartner, Telefon, E-Mail je Gewerk (Schritt 2; das Modell soll ihn nicht verbauen).
- Abhängigkeiten zwischen Gewerken, Balken per Ziehen verschieben, Kalender-Export, Push-Erinnerungen.
- Stundenplanung oder Kapazitäten.

## Anti-Ziele (wäre ein Fehlschlag, auch wenn es technisch läuft)

- Gewerke müssen an zwei Stellen gepflegt werden.
- Der Plan ist auf dem iPhone unlesbar oder überladen (zu viele Spalten, winzige Schrift).
- Die 7 Fotos verlieren ihre Gewerk-Zuordnung.

## Ansätze (betrachtet)

1. **Eine Liste für alles** – `kosten_gewerke` wird die einzige Liste, bekommt Zeitraum und „fertig“, dazu eine Fristen-Tabelle;
   die alte Tagebuch-Liste wird abgelöst. *Gewählt*: einmal pflegen, Firma/Kontakt hängen später direkt dran; Umzug kostet jetzt
   fast nichts (1 Gewerk, 7 Fotos).
2. Beide Listen behalten und verknüpfen – weniger Umbau, aber neue Gewerke weiterhin doppelt anlegen. Verworfen.
3. Erst Übersicht an `kosten_gewerke`, Zusammenführung später – schnell, aber Doppelung bleibt und es wird zweimal gebaut. Verworfen.

## Daten

### `kosten_gewerke` (neue Spalten)

| Spalte | Typ | Bedeutung |
|---|---|---|
| `start` | date, null | ungefährer Beginn |
| `ende` | date, null | ungefähres Ende; `ende >= start`, wenn beide gesetzt |
| `fertig_am` | date, null | gesetzt = fertig (von Hand) |

Ohne `start`/`ende` gilt das Gewerk als „noch nicht geplant“. Eingabe standardmäßig **monatsgenau**
(Start = 1. des Monats, Ende = letzter Tag des Monats); ein genaues Datum ist möglich.

### Neue Tabelle `kosten_fristen`

`id`, `gewerk_id` → `kosten_gewerke` (not null), `datum` date not null, `text` text not null (z. B. „beauftragen“),
`erledigt_am` date null, plus die üblichen Spalten (`erstellt_am`, `erstellt_von`, `geaendert_am`, `geaendert_von`, `geloescht_am`).
Sicht `kosten_fristen_aktiv`, Rechte und Papierkorb wie die übrigen Kosten-Tabellen: **lesen alle Familienmitglieder,
schreiben nur, wer Kosten bearbeiten darf** (`darf_kosten_bearbeiten()`); Grant für `service_role` wie in 0009.

### Zusammenführung (Migration)

- Für jedes nicht gelöschte Gewerk in `gewerke`: passendes `kosten_gewerke` per Name (Groß/Klein egal) suchen, sonst anlegen
  (Bereich übernehmen, falls er in der erlaubten Liste ist, sonst „Ausbau“; `eigenleistung` übernehmen).
- `fotos.gewerk_id`, `tag_abschnitte.gewerk_id`, `anwesenheit.gewerk_id`, `firmen.gewerk_id` auf die neue ID umschreiben,
  Fremdschlüssel auf `kosten_gewerke` umstellen, betroffene `*_aktiv`-Sichten neu anlegen.
- Die Tabelle `gewerke` bleibt als Sicherung stehen, wird aber nirgends mehr benutzt (kein Löschen in dieser Stufe).
- *Übergang (Entscheidung des Planers):* Wird ein Gewerk neu angelegt, übernimmt es die alte UUID. Für per Name zugeordnete
  Gewerke bekommt `gewerke` eine Spalte `kosten_gewerk_id`; ein Trigger auf `fotos`, `tag_abschnitte`, `anwesenheit` und `firmen`
  schreibt beim Einfügen/Ändern eine alte Gewerk-ID auf die neue um. So scheitern Fotos aus der Warteschlange oder von einer
  noch zwischengespeicherten alten App-Version nicht am neuen Fremdschlüssel.
- Folge: Neue Gewerke anlegen darf nur noch, wer Kosten bearbeiten darf. Für die Familie ändert sich praktisch nichts
  (heute pflege nur ich Gewerke).

## Eigenleistung: Dauer aus Stunden

- Jedes Eigenleistungs-Gewerk bekommt **geschätzten Aufwand in Stunden** (`kosten_gewerke.aufwand_stunden`, numeric, null).
- Jede Person, die mitarbeitet, hat **Stunden pro Woche** (`personen.stunden_pro_woche`, numeric, Standard 0);
  einstellbar in der Gewerke-Ansicht („Eigenleistung: Wer arbeitet wie viel?“).
- Für Eigenleistung mit Aufwand gilt: Ich setze nur den **Start**, das **Ende rechnet die App** aus Aufwand und der Summe
  der Wochenstunden. Überschneiden sich mehrere Eigenleistungs-Gewerke, teilen sie sich die Stunden Woche für Woche zu
  gleichen Teilen (Ende verschiebt sich entsprechend). Ein von Hand gesetztes Ende hat Vorrang; dann zeigt das Blatt,
  ob die Stunden dafür reichen („reicht“ / „fehlen ca. N Stunden“).
- Die Rechnung ist eine reine Funktion in `bautagebuch/js/lib/` mit Tests.

## Vorbelegung mit Schätzungen

Nach dem Einspielen werden alle Gewerke einmalig mit geschätzten Zeiträumen, Fristen, Aufwandsstunden und Wochenstunden
vorbelegt (Grundlage: Bauantrag am 14.09.2026 eingereicht, Genehmigung noch offen; Eigenleistung 2 Personen à 15 h/Woche).
Abgestimmte Schätzung (Genehmigung erwartet Ende Januar 2027):

| Gewerk | Zeitraum | Fristen |
|---|---|---|
| Baugenehmigung und Gebühren | – | 31.01.27 Genehmigung erwartet |
| Energieberatung | – | 15.02.27 Förderantrag stellen (vor Beauftragung) |
| Erd- und Kanalarbeiten | 2. Hälfte Apr 27 | 31.01. Angebote einholen · 28.02. beauftragen |
| Abbruch und Anschluss Bestand (EL, ~120 h) | Mär – Mitte Apr 27 | – |
| Bauversicherungen | – | 15.03. abschließen |
| Hausanschlüsse | Sep 27 | 31.03. beantragen |
| Bodenplatte | Mai 27 | 15.03. beauftragen |
| Zimmerer und Holzbau (Fassade enthalten) | Jun – Jul 27 | 15.03. beauftragen |
| Gerüst | Jun – Aug 27 | – |
| Dach und Klempner | Jul 27 | – |
| Fenster und Haustür | Jul 27 | 30.04. bestellen |
| Elektro (EL, ~220 h), Heizung und Sanitär (EL, ~260 h) | ab Aug 27, Ende errechnet (≈ Mitte Nov) | – |
| Trockenbau | Okt – Nov 27 | – |
| Estrich (mit Trocknung) | Dez 27 | – |
| Treppe, Fliesen, Bäder und WC | Jan – Feb 28 | – |
| Maler (EL, ~150 h), Innentüren/Fensterbänke, Bodenbeläge | Feb – Mär 28 | – |
| Küche | Apr 28 | Jan 28 bestellen |
| Renovierung Bestand, Außenanlagen | Apr – Jun 28 | – |

Ohne Zeitraum bleiben: Notar und Grundbuch, Wärmepumpe (optional), Gutachten, Architekt, Statik, Vermessung, Baustelle.

Die Werte stehen danach normal in der Datenbank und sind in der App änderbar. Das Skript dafür enthält Namen und Firmen
und wird **nicht** ins öffentliche Repo committet; es läuft einmal nach Freigabe.

## Stand (automatisch)

Reine Funktion in `bautagebuch/js/lib/` (mit Tests), Reihenfolge, erste passende Regel gewinnt:

1. `fertig_am` gesetzt → **fertig**
2. heute liegt in [`start`, `ende`] → **läuft**
3. ein Angebot des Gewerks hat Status „beauftragt“ oder „Nachtrag beauftragt“ → **beauftragt**
4. Eigenleistung → **Eigenleistung**
5. es gibt ein Angebot, das nicht „abgelehnt“ ist → **Angebote da**
6. sonst → **offen**

Zusätzlich sichtbar (nicht als Stand): „optional“ und „enthalten in …“ aus dem bestehenden Gewerk-Status.

## Ansicht „Gewerke“ (Entwurf A)

Mockup: `.superpowers/brainstorm/…/gewerke-layout.html`, Variante A (lokal, nicht im Repo).

```
Gewerke                          nächste Frist in 6 Tagen
┌ Zeitplan ────────────────────────────────────────────┐
│             Dez Jan Feb Mär Apr Mai Jun Jul           │
│ Holzbau     │◆       ████████                         │
│ Fenster     │   ◆         ██                          │
│ Fassade     │              ▨▨▨▨       (enthalten)     │
│ Wärmepumpe  │                    ┄┄┄┄  (optional)     │
└──────────────────────────────────────────────────────┘
┌ Nächste Fristen ─────────────────────────────────────┐
│ 15.12. Holzbau: beauftragen · Firma · in 6 Tagen      │
│ 10.01. Fenster: bestellen · in 32 Tagen               │
└──────────────────────────────────────────────────────┘
  Noch nicht geplant (N) ›
```

- **Kopf:** Titel „Gewerke“, darunter Anzahl und „nächste Frist in N Tagen“ (bzw. „N Fristen überfällig“ in Warnfarbe).
- **Zeitplan:** eine Zeile je geplantem Gewerk, sortiert nach Start. Monatsspalten, rote Linie für heute,
  rote Rauten für offene Fristen, erledigte Fristen grau. Balkenart: Firma (Akzentfarbe), Eigenleistung (hellere Akzentfarbe),
  enthalten (schraffiert), optional (gestrichelt), fertig (grau).
  Zeitraum: vom aktuellen Monat (oder früherem Start) bis zum spätesten Ende; Gewerknamen bleiben links stehen,
  bei mehr Monaten als auf den Bildschirm passen, scrollt der Plan waagerecht.
- **Nächste Fristen:** die nächsten drei offenen Fristen (überfällige zuerst, in Warnfarbe), mit Gewerk, Firma (falls bekannt)
  und „in N Tagen“. „Alle Fristen“ öffnet die vollständige Liste.
- **Noch nicht geplant:** aufklappbare Liste der Gewerke ohne Zeitraum, damit nichts verloren geht.
- **Antippen** eines Balkens, Namens oder einer Frist öffnet das **Gewerk-Blatt** (bestehendes `Blatt`):
  Stand, Zeitraum (Start/Ende), Fristen (hinzufügen, abhaken, löschen), „fertig“ setzen/aufheben,
  Firma aus dem beauftragten Angebot (nur Anzeige), Verweis „Kosten ansehen“ zum bestehenden Kosten-Gewerk.
- Ohne Kosten-Rechte: alles sichtbar, keine Bearbeiten-Knöpfe.
- Schrift nirgends unter 11 px; Farben und Formen wie der Rest der App (`--accent`, `--warn`, Karten, Milchglas-Leiste);
  Dunkelmodus und reduzierte Bewegung berücksichtigen.

## Bestehende Teile, die umgestellt werden

- Tagebuch (`DayEntry`, `Diary`, `EintragBlatt`), Fotos (`FotoAnsicht`, `CategoryPicker`), Grundriss-Filter, Eingang,
  Stundenauswertung (`hours.js`), In-App-Archiv (`archiv.js`), PC-Export (`tools/export/export.mjs`): lesen `kosten_gewerke`
  statt `gewerke`.
- **Auswahllisten** (Fotos, Tagebuch, Grundriss-Filter, Eingang) zeigen nur die Bereiche Rohbau, Ausbau, Technik und
  Ausstattung – einschließlich „optional“ und „enthalten“. Nebenkosten und Erwerb erscheinen dort nicht, wohl aber in der
  Übersicht. Bereits zugeordnete Werte bleiben sichtbar, auch wenn sie nicht in der Auswahl stehen.
- Einrichtung: Seite „Gewerke“ entfällt bzw. verweist auf den neuen Reiter; Papierkorb kennt `kosten_fristen`.
- Demo-Daten und Speicher-Adapter bekommen Zeiträume und Fristen, damit `?demo` die Übersicht zeigt.
- Hilfe: Einträge „Gewerke-Übersicht“, „Fristen eintragen“, „Stand eines Gewerks“.
- Service Worker: neue Module eintragen, Version erhöhen (`node tools/sw-version.mjs`).

## Randbedingungen

- Preact + htm ohne Build, Supabase (RLS), GitHub Pages; offline lesbar über den bestehenden Zwischenspeicher.
- Keine Familiennamen im öffentlichen Repo; `package-lock.json` und `supabase/.temp/` nicht committen.
- Migration und Push nur nach meiner Freigabe.

## Dem Bauenden überlassen

Genaue Komponentenaufteilung, wie der Monats-/Datums-Eingabewechsel aussieht, Symbol für den neuen Reiter,
Sortierung bei gleichem Start, Testaufteilung.
