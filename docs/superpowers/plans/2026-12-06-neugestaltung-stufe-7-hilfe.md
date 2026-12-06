# Neugestaltung Stufe 7 – Hilfe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans.

**Goal:** „?“ in der Kopfzeile öffnet die Seite „Hilfe“: Suchfeld oben, fertige Erklärungen (Titel + 2–5 Sätze), gruppiert nach Grundriss, Tagebuch, Eingang, Kosten, Einstellungen; offline, ohne KI.

**Architecture:** Texte in `bautagebuch/js/lib/hilfe.js` (`HILFE`, `BEREICHE`, `sucheHilfe(q)`), Seite `bautagebuch/js/ui/Hilfe.js` unter Route `#/hilfe` (optional `?bereich=<k>` stellt den Bereich der aufrufenden Seite nach oben). Rechte Kopf-Pille `KopfRechts({ bereich, zahnrad })` in `Seitenkopf.js` mit „?“ und Zahnrad, genutzt von Seitenkopf, Grundriss, Kosten-Unterseiten und Einstellungs-Unterseiten.

**Spec:** `docs/superpowers/specs/2026-12-05-app-neugestaltung-design.md` §Grundgerüst Kopfzeile, §7

## Global Constraints
- Bereiche in dieser Reihenfolge: Grundriss, Tagebuch, Eingang, Kosten, Einstellungen.
- Suche in Titel, Text und Stichwörtern, ohne Groß-/Kleinschreibung; keine Treffer → „Nichts gefunden“.
- Texte liegen im Repository und kommen über den Service Worker mit (beide neuen Module in `sw.js`).
- Kein KI-Assistent.

## Review Focus
1. Suche mit Leerzeichen am Rand / mehreren Wörtern findet trotzdem (alle Wörter müssen vorkommen).
2. Großschreibung und Umlaute („Ä“/„ä“) werden gleich behandelt.
3. Leere Suche zeigt alles.
4. „‹ Zurück“ ohne Verlauf (Hilfe direkt geöffnet) führt auf den Grundriss statt ins Leere.
5. Jeder Bereich hat mindestens zwei Einträge, jeder Text 2–5 Sätze.

### Task 1: Hilfetexte, Suche, Seite, „?“ in allen Köpfen
- Tests: `tests/lib/hilfe.test.js` (Reihenfolge, 2–5 Sätze, Suche Titel/Text/Stichwort, Groß/klein, mehrere Wörter, leer = alles), `tests/ui/hilfe.test.js` (Gruppen-Überschriften, Tippen filtert, „Nichts gefunden“, `?bereich=kosten` stellt Kosten nach oben, Zurück ohne Verlauf → `#/grundriss`), Kopf-Tests (Seitenkopf, Grundriss, Kosten-Unterseite, Einstellungs-Unterseite haben `a.hilfe-knopf[href^="#/hilfe"]`), `tests/pwa` (Module im Precache).
- RED → umsetzen → GREEN → Suite → `node tools/sw-version.mjs` → Commit `feat(hilfe): Hilfeseite mit Suche und „?“ in der Kopfzeile`.
