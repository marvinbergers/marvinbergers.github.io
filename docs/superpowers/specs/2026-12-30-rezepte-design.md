# Rezepte-App – Design

**Stand:** 30.12.2026, vom Nutzer freigegeben („Ja, passt so“).

## Absicht
Zwei Personen führen eine gemeinsame Rezeptsammlung am Handy: schön, übersichtlich, mit den vorhandenen HelloFresh-Karten. Zutaten landen mit einem Tipp in der gemeinsamen Bring-Liste.

## Ziele der ersten Version
- Rezepte suchen, filtern, Portionen umrechnen; Favoriten, Bewertung, Notizen.
- Rezepte anlegen: HelloFresh-Karte (Foto), Link von einer Webseite, von Hand.
- Sammelimport für 30–150 Karten (Vorder- und Rückseite).
- Zutaten nach Bring: einzelnes Rezept oder mehrere gesammelt.
- Wochenplan und Kochmodus.

## Nicht-Ziele
- Keine eigene Einkaufsliste (das macht Bring), keine Nährwert-Auswertung, kein öffentliches Teilen.
- Kartenfotos und Rezepttexte kommen nie ins Repository, denn es ist öffentlich.

## Aufbau
| Teil | Lösung |
|---|---|
| App | `rezepte/`, PWA mit Preact/htm ohne Build-Schritt, wie `bautagebuch/` |
| Datenbank, Anmeldung | bestehendes Supabase-Projekt, Anmeldung per E-Mail-Code |
| Fotos | privater Supabase-Speicher `rezepte` (siehe Nachtrag) |
| Karten und Links lesen | Edge Functions mit Claude, nach dem Muster von `beleg-lesen` |
| Seite für Bring | kleiner Cloudflare Worker (Konto besteht durch R2) |

**Zugriff:** eigene Freigabeliste `rezepte_nutzer` und Prüffunktion `darf_rezepte()`. `ist_familie()` reicht nicht, weil das Bautagebuch mehr Nutzer hat. Alle Tabellen mit RLS, `anon` ohne Rechte.

**Warum ein Worker:** Bring ruft die Rezeptseite von seinen Servern ab, sie muss also ohne Anmeldung erreichbar sein. Supabase-Funktionen liefern HTML bei GET nur als `text/plain` aus. GitHub Pages ist statisch und öffentlich, dort müssten die Rezepte ins Repository.

## Daten
- `rezepte`: Titel, Untertitel, Quelle (`hellofresh`, `link`, `eigen`), Quell-Link, Basisportionen, Dauer, Schwierigkeit, Schlagworte, Bild, Kartenfotos vorn/hinten, Status (`pruefen`, `fertig`).
- `rezept_zutaten`: Reihenfolge, Name, Menge, Einheit, Portionszahl, `vorrat` (z. B. Salz, Öl). HelloFresh druckt Mengen je Portionszahl; gedruckte Werte haben Vorrang, nur dazwischen wird gerechnet.
- `rezept_schritte`: Reihenfolge, Text, optionale Timer-Minuten.
- `rezept_bewertungen`: je Person Favorit und Sterne. Notizen: gemeinsam, mit Verfasser.
- `wochenplan`: Datum, Rezept, Portionen.
- `bring_freigaben`: zufälliger Schlüssel (128 Bit), Titel, Portionen, Zutaten, Ablauf nach 24 Stunden.

## Bring
1. Rezept öffnen, Portionen wählen, „In Bring“ tippen. Vorräte sind abgewählt, einzelne Zutaten lassen sich abwählen.
2. Die App legt eine Freigabe an und öffnet den Bring-Import mit der Worker-Adresse.
3. Der Worker liefert nur Titel, Portionen und Zutaten als schema.org-`Recipe`; `noindex`, abgelaufene Schlüssel ergeben 404.
4. In Bring die Auswahl bestätigen.

**Gesammelt:** Rezepte in der Sammlung oder im Wochenplan markieren. Gleiche Zutaten mit gleicher Einheit werden addiert (g/kg und ml/l umgerechnet), alles andere bleibt getrennt stehen. Bring bekommt daraus eine Freigabe „Einkauf KW …“.

**Risiko:** Die Entwickleranleitung von Bring war beim Entwurf nicht abrufbar. Link-Format und Übernahme der Mengen sind unbestätigt. Deshalb Stufe 0. Der inoffizielle Weg über die Bring-Zugangsdaten ist nur Rückfall und braucht eine neue Entscheidung.

## Import
**Karten:** Viele Fotos auf einmal wählen. Die App verkleinert sie, die Erkennung ordnet Vorder- und Rückseite über Titel und Reihenfolge zu. Pro Karte ein Aufruf, damit ein Abbruch nur eine Karte betrifft und der Import fortgesetzt werden kann. Ergebnis landet unter „Zu prüfen“: Foto neben den erkannten Feldern, unsichere oder fehlende Angaben markiert. Gleiche Titel werden als mögliche Dublette gemeldet. Nichts wird ungeprüft fertig.

**Link:** Die Funktion liest zuerst die schema.org-Daten der Seite, sonst wertet Claude den Text aus. Nur `https`, keine internen Adressen, Größen- und Zeitgrenze.

**Fehler:** Kartenfoto bleibt immer erhalten, das Rezept lässt sich dann von Hand ausfüllen.

## Oberfläche
Vier Bereiche: **Rezepte** (Bildkacheln, Suche, Filter nach Dauer, Schlagwort, Favorit), **Woche**, **Neu**, **Mehr**. Rezeptseite: großes Bild, Portionsregler, Zutaten, Schritte, feste Knöpfe „In Bring“ und „Kochen“. Kochmodus: ein Schritt je Seite in großer Schrift, Bildschirm bleibt an, Timer, passende Zutaten eingeblendet. Eigene Gestaltung mit Food-Fotos im Mittelpunkt, hell und dunkel. Gespeicherte Rezepte sind offline lesbar; Bearbeiten, Import und Bring brauchen Netz.

## Stufen
0. **Bring-Probe:** erfundenes Testrezept, Import auf einem echten Handy prüfen (Zutaten, Mengen, Portionen).
1. Sammlung, Rezeptseite, eigene Rezepte, Favoriten und Notizen, Anmeldung.
2. Karten-Erkennung und Sammelimport, zuerst mit fünf Karten.
3. Bring einzeln und gesammelt.
4. Wochenplan und Kochmodus.
5. Import per Link.

## Prüfung
Unit-Tests für Portionsrechnung, Zusammenzählen und Antwortprüfung; Datenbank-Tests für RLS (Nutzer nur des Bautagebuchs sieht nichts); Worker-Test für Ablauf und fehlende Schlüssel; E2E für Anlegen, Suchen, Freigabe.

## Nachtrag 30.12.2026
- **Stufe 0 bestanden:** Import am iPhone klappt, auch mit 4 Portionen. Link: `https://api.getbring.com/rest/bringrecipes/deeplink?url=…&source=web&baseQuantity=2&requestedQuantity=4`.
- **Fotos in Supabase statt R2:** kein weiterer Bucket, keine Schlüssel, keine Signier-Funktion. Zugriff regelt dieselbe Prüfung `darf_rezepte()`. Grenze ist der Speicher des Supabase-Tarifs; die App verkleinert Fotos deshalb auf 1600 px.
- **Zutaten und Schritte als JSON am Rezept** statt eigener Tabellen: ein Rezept wird immer ganz gespeichert.
- **Kein Eintrag in `aenderungen`:** Den Verlauf können alle Bautagebuch-Nutzer lesen.
- **Gleichzeitiges Bearbeiten:** Wer auf veraltetem Stand speichert, bekommt einen Hinweis, nichts wird überschrieben.

## Nachtrag Stufe 2: Karten und HelloFresh-Website
Viele Karten stehen auch auf hellofresh.de, oft in anderer Fassung (andere Zutaten, anderes Foto). Deshalb:
- **Text und Mengen kommen von der Karte.** Die passende Seite dient als Gegenprobe; Abweichungen stehen beim Prüfen als Hinweis.
- **Foto von der Website nur, wenn es dasselbe Bild ist** wie auf der Karte (Bildvergleich im Gerät), sonst ein Ausschnitt der Karte. Gleiche Zutaten reichen nicht: Eine Seite mit passenden Mengen zeigte Brokkoli statt Spargel.
- Gesucht wird über die öffentliche Sitemap. Ist die Website nicht erreichbar, läuft der Import ohne sie weiter.
- Mengen für 2, 3 und 4 Personen stehen im Formular als `270 | 360 | 500 g`; im Kochtext wird aus `300 ml [450 ml | 600 ml]` der Wert der gewählten Portionen.

## Nachtrag Stufe 3: Bring ohne Cloudflare Worker
- Bring liest die schema.org-Daten auch aus einer Seite, die als `text/plain` ausgeliefert wird (geprüft am 30.12.2026). Die Seite kommt deshalb aus der Edge Function `bring-seite`, der Worker entfällt.
- Schreibweise für Bring: „1,5“ statt „1½“ (wird sonst „11⁄2“) und „Tomaten (2 Dosen)“, weil viele Einheiten unbekannt sind.
- Die Freigabe entsteht schon beim Öffnen der Einkaufsansicht, damit „In Bring“ ein echter Link ist.

## Nachtrag Stufe 4: Wochenplan und Kochmodus
- Ein Gericht kann mehrmals in der Woche stehen, jeweils mit eigenen Portionen. „Einkaufen“ nimmt nur Tage ab heute.
- Timer entstehen aus den Zeiten im Kochtext, bei „8–10 Min.“ zum früheren Zeitpunkt. Sie laufen beim Blättern weiter; der Ton braucht die offene App, denn eine Web-App darf im Hintergrund nicht klingeln.
- Der Schritt steht in der Adresse, so geht beim Neuladen nichts verloren.

## Nachtrag Stufe 5: Import per Link
- Reihenfolge: HelloFresh-Daten (Mengen für 2, 3 und 4), dann schema.org-Daten der Seite, erst zuletzt liest Claude den Seitentext. Nur der letzte Weg kostet etwas.
- Sperrt eine Seite den Abruf (Instagram, Bezahlschranken), wird der Rezepttext eingefügt; ihn liest immer Claude.
- Ergebnis landet als „Zu prüfen“ im Formular, wie bei den Karten.
- Der Abruf erlaubt nur öffentliche https-Adressen, prüft jede Weiterleitung und begrenzt Größe und Zeit.

## Nachtrag: App-Gefühl
Bauweise wie Notenarchiv und Vereinsverwaltung, Farben, Schrift und Geschirrtuch bleiben eigen.
- Glas nur für Schwebendes (Leiste, runde Knöpfe im Kopf, Timer); Inhalte stehen auf weißen Karten über getöntem Grund.
- Leiste am Handy schwebend unten, ab 700 px links. Auf Unterseiten verschwindet sie am Handy, dort zählt der Knopf unten.
- Großer Titel im Inhalt, beim Rollen klein im Kopf (`Kopf`); in der Sammlung bleibt stattdessen die Suche stehen.
- Auswahl in Fenstern von unten (`Blatt`). Gleiche Art Liste überall (`.gruppe`, `Zeile`).
- Zurück geht im Verlauf zurück (`lib/weg.js`), deshalb nie `location.replace` direkt verwenden.
- Bewegung nur als Antwort auf ein Tippen, aus bei „Bewegung reduzieren“; deckende Flächen bei „Transparenz reduzieren“.

## Nachtrag: PWA (Januar 2027)
- **Fotos offline:** `data/vorrat.js` lädt Foto und Kachel jedes Rezepts, beim ersten Mal per Knopf unter „Mehr“, danach neue von selbst. Nicht mehr gebrauchte fliegen raus. Kartenfotos nur nach Ansehen.
- **Ändern ohne Netz:** Favorit, Sterne, Notizen und Wochenplan gelten sofort und liegen in `rezepte-offen`, bis der Server sie hat (`data/aenderung.js`, `store.js`). Der Anzeigestand ist immer Serverstand plus offene Änderungen. Nur ein Fehler mit Code nimmt eine Änderung zurück. Ganze Rezepte nur mit Netz.
- **Live:** Supabase Realtime für vier Tabellen, Rezepte werden nach einer Meldung frisch geholt (große Felder fehlen dort manchmal). Nach jedem Verbinden einmal alles laden.
- **Timer-Nachricht:** `data/klingel.js` meldet laufende Timer mit Restzeit an (`rezept_timer_stellen`). Der Zeitplan `rezept-timer` prüft alle 10 Sekunden und ruft nur bei fälligen Timern die Funktion `timer-push`. Sie holt jeden Timer genau einmal ab und sendet verschlüsselt (RFC 8291). Das Schlüsselpaar erzeugt sie selbst und legt es in `rezept_push_zugang` ab, in der App nicht lesbar. Nur das Gerät, das den Timer gestellt hat, meldet sich.
