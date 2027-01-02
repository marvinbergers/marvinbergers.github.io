# Rezepte-App einrichten

Die App nutzt dasselbe Supabase-Projekt wie das Bautagebuch, hat aber eine eigene Freigabeliste.
Ansehen ohne Einrichtung: `https://marvinbergers.github.io/rezepte/?demo`

## 1. Datenbank und Fotospeicher
Supabase → *SQL Editor* → Inhalt von `supabase/migrations/0015_rezepte.sql` einfügen und einmal ausführen.
Legt Tabellen, Zugriffsregeln und den privaten Speicher `rezepte` an. Die Tabellen des Bautagebuchs bleiben unverändert.

## 2. Freischalten
Im SQL Editor, mit den echten Adressen (nicht ins Repository schreiben, es ist öffentlich):
```sql
insert into rezepte_nutzer(email, name) values
  ('adresse1@…', 'Name 1'), ('adresse2@…', 'Name 2');
```

## 3. Anmeldung
*Authentication → Users*: Beide Adressen müssen dort stehen. Fehlt eine: *Add user → Create new user*,
„Auto Confirm User“ anhaken, Passwort beliebig. Das allein gibt keinen Zugriff aufs Bautagebuch.
Die Code-Mail ist für beide Apps dieselbe. Steht darin „Bautagebuch“, den Text unter
*Authentication → Emails → Magic Link* neutral formulieren, `{{ .Token }}` muss bleiben.

## 4. Auf dem iPhone
`https://marvinbergers.github.io/rezepte/` in Safari öffnen → Teilen → **Zum Home-Bildschirm** → App öffnen und anmelden.

## 5. Karten einlesen
1. SQL Editor: `supabase/migrations/0016_rezepte_hinweise.sql` ausführen (vor der neuen App-Version).
2. Edge Function `karte-lesen` aus `supabase/functions/karte-lesen/` bereitstellen, „Verify JWT with legacy secret“ aus.
   Sie nutzt die vorhandenen Secrets von `beleg-lesen`. An Claude gehen nur die Kartenfotos.
   Als eine Datei: `npx esbuild supabase/functions/karte-lesen/index.ts --bundle --format=esm --external:npm:* --external:https://*`

Ohne die Function (z. B. einmaliger Import aus dem Chat): `tools/karten-vorbereiten.mjs` macht aus gelesenen Karten
Fotos und eine SQL-Datei. Erst die Fotos in den Bucket `rezepte` laden, dann die SQL ausführen. Beides nie einchecken.

## 6. Bring
1. SQL Editor: `supabase/migrations/0017_bring.sql` ausführen (vor der neuen App-Version).
2. Edge Function `bring-seite` aus `supabase/functions/bring-seite/` bereitstellen, „Verify JWT with legacy secret“ aus: Bring meldet sich nicht an.
   Sie zeigt nur Titel und Zutaten eines Einkaufs, nur mit Zufallsschlüssel, 24 Stunden lang.

## 7. Wochenplan
SQL Editor: `supabase/migrations/0018_wochenplan.sql` ausführen (vor der neuen App-Version).

## 8. Import per Link
Edge Function `link-lesen` bereitstellen, als eine Datei gebaut wie `karte-lesen`, JWT-Prüfung aus (die Funktion prüft Anmeldung und Freischaltung selbst). Sie nutzt dasselbe Secret `ANTHROPIC_API_KEY` wie `karte-lesen`. Keine Migration nötig.

## Entwicklung
Nach Änderungen an `rezepte/`: `node tools/sw-liste.mjs && node tools/sw-version.mjs`, sonst kommt das Update nicht auf die Handys.

## PWA: live, offline ändern, Timer-Nachricht

1. SQL Editor: `supabase/migrations/0019_rezepte_app.sql` ausführen (vor der neuen App-Version).
2. Edge Function `timer-push` aus `supabase/functions/timer-push/` bereitstellen, „Verify JWT with legacy secret“ aus. Eigene Secrets braucht sie nicht.
