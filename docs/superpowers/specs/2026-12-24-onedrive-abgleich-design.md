# OneDrive-Abgleich für Belege und Angebote

**Ziel:** Jedes Dokument nur einmal ablegen, in OneDrive oder in der App. Die andere Seite zieht online nach, auch bei ausgeschaltetem PC.
**Freigabe:** Weg „online“ am 24.12.2026 vom Nutzer gewählt (Alternative: stündlich über das PC-Skript; verworfen, weil der PC an sein muss).

## Ablauf (Edge Function `onedrive-abgleich`)
- Aufruf alle 15 Minuten (pg_cron) und direkt nach dem Speichern eines Belegs mit Datei in der App. Eine Sperre verhindert parallele Läufe.
- **App → OneDrive:** Neue Dokumente landen als `JJJJ-MM-TT Art Firma Gegenstand` im Rechnungs- bzw. Angebotsordner.
- **OneDrive → App:** Neue PDFs und Bilder aus Rechnungs-, Angebotsordner und Eingang werden mit Claude gelesen und „ungeprüft“ eingetragen.
- Aus dem Eingang wird nur gelesen, was dem Namen nach Rechnung, Angebot, Bon o. Ä. ist. Namen mit Zugangsdaten- oder Ausweiswörtern gehen nie an Claude.
- Beim ersten Lauf gilt der vorhandene Bestand als erledigt.

## Grenzen
- Nichts wird gelöscht, umbenannt oder verschoben, auf keiner Seite. In der App Gelöschtes kommt nicht wieder.
- Gleiche Datei (SHA-256) = ein Eintrag. Gleiche Firma und gleicher Betrag = Eintrag mit Notiz „Möglicherweise doppelt“.
- Höchstens 3 neue Dateien je Lauf und 30 Claude-Aufrufe am Tag; nach 3 Fehlversuchen Hinweis in der App.
- Zugriff nur auf die drei eingestellten Ordner (Prüfung im Programm; Microsoft kann das nicht begrenzen). Der Anmeldeschlüssel liegt mit AES-GCM verschlüsselt in der Datenbank, lesbar nur für die Funktion.
- Ordnernamen und Bauvorhaben stehen als Secrets auf dem Server, nicht im öffentlichen Repo.
