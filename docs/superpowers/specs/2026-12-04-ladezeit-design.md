# Ladezeit der Bautagebuch-App – Design

Stand 04.12.2026. Bedienung und Design sind eine eigene, spätere Runde.

## Warum

Die App startet spürbar langsam, vor allem bei schwachem Netz auf der Baustelle. Ziel: Nach dem Antippen
erscheint sofort der zuletzt bekannte Stand; frische Daten kommen im Hintergrund nach.

## Ursachen heute

1. **Service Worker „Netz zuerst“** (`sw.js`): Jede der rund 60 Dateien fragt erst das Netz und wartet bis zu 3 s.
   Die Module laden in mehreren Stufen nacheinander (main → views → Seiten → lib), die Wartezeiten addieren sich.
2. **Listen „Netz zuerst“** (`data/offline.js`): Der gespeicherte Stand wird nur bei einem Fehler genutzt,
   nicht für die erste Anzeige.
3. **Eine Signier-Anfrage je Foto** (`ui/hooks.js` `useUrls` → `storage.js` `signedUrl`): 30 Fotos = 30 Aufrufe
   der Edge Function `r2-sign`, obwohl sie bis zu 50 Ops je Aufruf annimmt (`MAX_OPS = 50`).
4. **Supabase-Bibliothek vor der ersten Anzeige** (`main.js`): 224 KB werden geladen und `getClient()` abgewartet,
   bevor überhaupt etwas erscheint.

## Ansätze (gewählt: A)

- **A – Speicher zuerst, im Hintergrund aktualisieren.** Behebt alle vier Ursachen, kein Build-Schritt. Preis:
  Updates der App kommen erst beim nächsten Öffnen bzw. nach Tippen auf einen Hinweis; kurz kann ein alter Stand
  sichtbar sein. **Gewählt.**
- B – wie A plus Bündeln mit esbuild. Bringt nach A nur beim allerersten Laden etwas, kostet einen Build-Schritt
  und macht die Nachbau-Anleitung komplizierter. Verworfen.
- C – nur den Service Worker ändern. Kleinster Eingriff, Seiten und Fotos bleiben langsam. Verworfen.

## Design (A)

1. **Service Worker: Speicher zuerst.** Dateien der App-Hülle kommen aus dem Cache; nicht im Cache → Netz.
   Der Cache einer Version wird nie nachträglich überschrieben (ursprünglich war stale-while-revalidate geplant;
   das Review zeigte, dass es alte und neue Dateien mischen kann – „Darf nicht passieren“ hat Vorrang).
   Neue Version = neue `CACHE`-Nummer: `node tools/sw-version.mjs` zählt sie hoch, ein Test schlägt fehl, wenn
   App-Dateien ohne neue Version geändert wurden. Installation lädt am HTTP-Cache vorbei (`cache: 'reload'`).
   Der Share-Target-POST bleibt unverändert.
2. **Hinweis bei neuer Version.** Wartet ein neuer Service Worker, zeigt die App oben einen Streifen
   „Neue Version – tippen zum Aktualisieren“; Tippen aktiviert ihn und lädt neu. Kein `skipWaiting()` mehr beim
   Installieren, damit nie alte und neue Dateien gemischt werden.
3. **Listen: erst gespeichert, dann frisch.** Die Offline-Schicht liefert für `list()` sofort den gespeicherten
   Stand (falls vorhanden) und danach den frischen. `useLoad` zeigt beides nacheinander an, ohne „Lädt …“
   dazwischen. Ohne gespeicherten Stand bleibt alles wie heute. Fehler beim Nachladen bei vorhandenem Stand:
   kein Fehlertext, alter Stand bleibt stehen.
4. **Foto-Adressen gesammelt signieren.** `useUrls` fragt alle noch nicht zwischengespeicherten Schlüssel in
   einem Aufruf ab (in Paketen zu höchstens 50). Der 4-Minuten-Zwischenspeicher bleibt. Keine Änderung an der
   Edge Function nötig.
5. **Supabase parallel laden.** Mit gespeicherter Sitzung erscheint die Oberfläche sofort aus dem Speicher;
   Netzabfragen warten intern auf den Client. Ohne Sitzung (Anmeldung) bleibt der Ablauf wie heute.

## Ziele und Grenzen

- Ziel: Start bis zur ersten Anzeige mit Inhalt bei gedrosseltem Netz (Chrome „Slow 4G“) deutlich unter heute;
  vorher/nachher gemessen und im Abschluss genannt.
- Nicht: Bündeln, Build-Schritt, neue Abhängigkeiten, Änderungen an Datenbank oder Edge Functions,
  Änderungen an Bedienung oder Aussehen (außer dem Update-Hinweis).
- Darf nicht passieren: Fotos in der Warteschlange gehen verloren; Offline-Start bricht; nach einem Update laufen
  alte und neue Dateien gemischt; ein alter Stand überschreibt frisch gespeicherte Eingaben.

## Dem Umsetzer überlassen

Wie `useLoad` die zwei Lieferungen erhält (Callback, zweiter Aufruf o. Ä.), Aufbau des Update-Streifens,
Messverfahren. Bestehende Tests (`npm test`) müssen grün bleiben; neue Tests für SW-Strategie, Listen-Reihenfolge
und Sammel-Signierung.
