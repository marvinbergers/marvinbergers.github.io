# OneDrive-Abgleich einrichten

Gleicht Belege und Angebote online zwischen App und OneDrive ab (Entwurf: `docs/superpowers/specs/2026-12-24-onedrive-abgleich-design.md`).

1. **App-Registrierung** (entra.microsoft.com → App-Registrierungen → Neue Registrierung): Name „Bautagebuch“, Kontotyp
   mit **persönlichen Microsoft-Konten**. Danach unter *Authentifizierung* **Öffentliche Clientflows zulassen: Ja**.
   Die **Anwendungs-ID** kopieren. Ein Geheimnis braucht es nicht.
2. **Schlüssel erzeugen:** `node tools/onedrive/schluessel.mjs` (schreibt nach `tools/export/.env`, zeigt nichts an).
3. **Secrets der Funktion setzen:** `ONEDRIVE_SCHLUESSEL` und `ONEDRIVE_RUF` aus der `.env`, dazu `ONEDRIVE_ORDNER_RECHNUNGEN`,
   `ONEDRIVE_ORDNER_ANGEBOTE`, `ONEDRIVE_ORDNER_EINGANG` (Pfade ab OneDrive-Wurzel) und `ONEDRIVE_BAUVORHABEN` (ein Satz).
4. **Datenbank:** Migration `0014_onedrive.sql`. **Funktion:** `supabase functions deploy onedrive-abgleich --no-verify-jwt`.
5. In der Dokumentenablage `uebergabe_an_app: false` setzen, damit nichts doppelt ankommt.
6. **Verbinden:** `node tools/onedrive/anmelden.mjs <Anwendungs-ID>`. Der erste Lauf merkt nur den Bestand.

Anmeldung abgelaufen (Hinweis in der App): Schritt 6 ohne ID wiederholen.
Abschalten: in Supabase `select cron.unschedule('onedrive-abgleich');`, Zugriff widerrufen: account.microsoft.com → Datenschutz → Apps.
