# Grundriss auf dem Handy – Design (kurz)

Stand: 05.12.2026

## Warum
Auf der Baustelle will Marvin einen Raum antippen, um dort Fotos zu machen. Der querformatige Grundriss ist auf dem hochkant gehaltenen Handy ein schmaler Streifen: Räume sind schwer zu treffen, nach dem Hineinzoomen lässt sich der Plan nur mit zwei Fingern verschieben.

## Ziel
Jeder Raum ist mit einem Tipp sicher erreichbar; Hineinzoomen und Verschieben gehen mit einem Finger.

Nicht-Ziele: Raum-Editor und Passpunkte in der Einrichtung bleiben unverändert; untere Leiste und Einstellungen sind ein eigenes Vorhaben.
Anti-Ziel: Antippen eines Raums darf nicht versehentlich durch Verschieben ausgelöst oder verhindert werden.

## Ansätze
- A) Plan im Hochformat um 90° drehen und bildschirmfüllend – größter Plan ohne Drehen des Handys, aber Schrift und Nordrichtung im Bild seitlich.
- B) Plan ungedreht, darunter antippbare Raumnamen – Plan bleibt lesbar wie gezeichnet, Räume per Namen immer treffbar, Plan selbst kaum größer.
- C) Handy quer halten → Plan über den ganzen Bildschirm.

**Gewählt: B + C kombiniert** (Marvins Wahl).

## Design
1. **Ein Finger verschiebt** den Plan, wenn er hineingezoomt ist (Maßstab > 1). Bewegt sich der Finger weniger als ca. 8 px, gilt es als Tipp (Raum wählen). Zwei Finger zoomen wie bisher; + / − bleiben.
2. **Hochformat:** Unter dem Plan eine Zeile mit allen Räumen der Etage als Knöpfe („Küche 3“ = Name + Fotozahl), alphabetisch. Tipp = wie Tipp auf den Raum im Plan. Bei aktivem Filter sind Räume ohne passende Fotos gedimmt (wie im Plan). In der Raumansicht (Raum gewählt) ist die Zeile ausgeblendet. Räume ohne gezeichnete Fläche erscheinen nicht.
3. **Querformat** (Handy quer, niedrige Bildschirmhöhe): untere Leiste ausgeblendet, Kopfzeile schmal, Plan füllt die Bildschirmhöhe. Raumnamen-Zeile ausgeblendet (Platz). Nach Wahl einer Wand erscheint das Foto-Feld darunter wie bisher; die Seite scrollt.
4. **Mehr Platz im Hochformat:** Filter Gewerk/Phase hinter einen Knopf „Filter“ einklappen (aufgeklappt wie bisher), Hinweiszeile „Raum antippen, dann die Wand.“ entfällt, sobald es die Raumnamen gibt.

## Meine Entscheidungen (zum Prüfen)
- Schwelle Tipp/Verschieben 8 px; im ungezoomten Plan verschiebt ein Finger nichts.
- Raumnamen alphabetisch statt nach Fotozahl (feste Reihenfolge, schneller gefunden).
- Querformat nur für die Grundriss-Seite; andere Seiten behalten die Leiste.
- Filter eingeklappt (Punkt 4).

## Für die Umsetzung offen
- Genaue Grenze „Querformat“ (z. B. `orientation: landscape` und Höhe ≤ 500 px).
- Tests: Tipp vs. Verschieben in `FloorPlan`, Raumnamen-Zeile, e2e im Querformat.
