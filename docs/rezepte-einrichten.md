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

## Entwicklung
Nach Änderungen an `rezepte/`: `node tools/sw-liste.mjs && node tools/sw-version.mjs`, sonst kommt das Update nicht auf die Handys.
