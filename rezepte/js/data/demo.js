// Vorschau (?demo): erfundene Rezepte, nur im Speicher des Browsers.
import { ausText, schritteAusText } from '../lib/zutaten.js';
import { heute, plus } from '../lib/woche.js';
import { Hinweis, Konflikt } from './remote.js';

const r = (nr, titel, untertitel, dauer_min, schlagworte, zutaten, vorrat, schritte, quelle = 'eigen') => ({
  id: `demo-${nr}`, titel, untertitel, quelle, quell_link: null, portionen: 2, dauer_min, schwierigkeit: 1, schlagworte,
  zutaten: [...ausText(zutaten, 2, false), ...ausText(vorrat, 2, true)], schritte: schritteAusText(schritte),
  bild: null, status: 'fertig', erstellt_am: `2026-12-${10 + nr}T12:00:00Z`, geaendert_am: `2026-12-${10 + nr}T12:00:00Z`, geloescht_am: null });

export function demoApi() {
  const rezepte = [
    r(1, 'Linsensuppe mit Zitrone', 'Wärmt durch und reicht für den nächsten Tag', 40, ['Suppe', 'vegetarisch'], '200 g rote Linsen\n2 Möhren\n1 Zwiebel\n1 Dose Tomaten\n1 Zitrone\n½ Bund Petersilie', '2 EL Olivenöl\n1 TL Kreuzkümmel\n700 ml Gemüsebrühe\nSalz', 'Zwiebel und Möhren fein würfeln und im Öl 5 Minuten anschwitzen.\nKreuzkümmel, Linsen, Tomaten und Brühe zugeben. 20 Minuten leise köcheln.\nMit Zitronensaft und Salz abschmecken, Petersilie darüber.'),
    r(2, 'Ofenlachs auf Fenchel', 'Alles auf einem Blech', 30, ['Fisch', 'Ofen'], '2 Lachsfilets\n2 Fenchelknollen\n300 g kleine Kartoffeln\n1 Orange\n1 Bund Dill', '3 EL Olivenöl\nSalz und Pfeffer', 'Ofen auf 200 °C vorheizen. Kartoffeln halbieren, Fenchel in Spalten schneiden.\nGemüse mit Öl und Salz mischen und 15 Minuten backen.\nLachs und Orangenscheiben auflegen, weitere 10 Minuten backen. Mit Dill servieren.'),
    r(3, 'Gnocchi mit Salbeibutter', '', 20, ['Pasta', 'vegetarisch'], '500 g Gnocchi\n10 Salbeiblätter\n80 g Parmesan\n1 Handvoll Rucola', '60 g Butter\nSalz', 'Gnocchi in Salzwasser garen, bis sie oben schwimmen.\nButter bräunen und den Salbei darin knusprig werden lassen.\nGnocchi durch die Butter schwenken, Parmesan und Rucola darüber.'),
    r(4, 'Hähnchencurry mit Kokosmilch', 'Mild, mit knackigen Zuckerschoten', 35, ['Curry', 'Reis'], '300 g Hähnchenbrust\n1 Dose Kokosmilch\n150 g Zuckerschoten\n1 rote Paprika\n150 g Basmatireis\n1 Limette', '1–2 EL Currypaste\n1 EL Öl', 'Reis nach Packung kochen.\nHähnchen in Streifen schneiden und scharf anbraten, Currypaste kurz mitrösten.\nKokosmilch und Gemüse zugeben, 8 Minuten köcheln. Mit Limettensaft abschmecken.'),
    r(5, 'Kartoffelpuffer mit Apfelmus', 'Außen knusprig, innen weich', 45, ['Klassiker', 'vegetarisch'], '800 g Kartoffeln\n1 Zwiebel\n1 Ei\n1 Glas Apfelmus', '2 EL Mehl\nÖl zum Braten\nSalz', 'Kartoffeln und Zwiebel reiben und gut ausdrücken.\nMit Ei, Mehl und Salz mischen.\nPortionsweise in heißem Öl von beiden Seiten goldbraun braten.'),
    r(6, 'Fladenbrot mit Hackfleisch', 'Dazu Joghurt mit Minze', 25, ['Brot'], '250 g Rinderhack\n2 Fladenbrote\n150 g Joghurt\n1 Gurke\n½ Bund Minze', '1 TL Paprikapulver\nSalz', 'Hackfleisch mit Paprikapulver krümelig braten.\nJoghurt mit gehackter Minze und Salz verrühren.\nBrote erwärmen, mit Joghurt, Hackfleisch und Gurke belegen.'),
  ];
  const ich = 'demo-ich';
  const bewertungen = [{ rezept_id: 'demo-3', nutzer_id: ich, name: 'Alex', favorit: true, sterne: 5 }, { rezept_id: 'demo-3', nutzer_id: 'demo-du', name: 'Kim', favorit: false, sterne: 4 },
    { rezept_id: 'demo-1', nutzer_id: ich, name: 'Alex', favorit: true, sterne: null }];
  const notizen = [{ id: 'n1', rezept_id: 'demo-3', name: 'Kim', text: 'Beim nächsten Mal doppelt so viel Salbei.', erstellt_am: '2026-12-20T18:00:00Z' }];
  const plan = [[0, 'demo-1', 4], [1, 'demo-3', 2]].map(([n, rezept_id, portionen]) => ({ id: `p${n}`, datum: plus(heute(), n), rezept_id, portionen, erstellt_am: '2026-12-20T18:00:00Z' }));
  const fotos = new Map();
  const zeit = () => new Date().toISOString();
  const finde = (id) => rezepte.find((x) => x.id === id);
  return {
    laden: async () => structuredClone({ ich, nutzer: ['Alex', 'Kim'], rezepte, bewertungen, notizen, plan }),
    async speichern(id, felder, stand, foto, karten = {}) {
      if (id && finde(id).geaendert_am !== stand) throw new Konflikt();
      const satz = id ? finde(id) : { id: crypto.randomUUID(), bild: null, geloescht_am: null, erstellt_am: zeit() };
      Object.assign(satz, felder, { geaendert_am: zeit() });
      if (foto) { satz.bild = `${crypto.randomUUID()}.jpg`; fotos.set(satz.bild, foto.gross); fotos.set(satz.bild.replace('.jpg', '-k.jpg'), foto.klein); }
      for (const [feld, blob] of Object.entries(karten)) if (blob) { satz[feld] = `${crypto.randomUUID()}.jpg`; fotos.set(satz[feld], blob); }
      if (!id) rezepte.push(satz);
      return structuredClone(satz);
    },
    bildWeg() {},
    /** Tut nur so: liefert immer dieselbe erfundene Karte. */
    async karteLesen() {
      await new Promise((ok) => setTimeout(ok, 400));
      const z = (name, einheit, a, b, c) => ({ name, einheit, vorrat: false, mengen: { 2: a, 3: b, 4: c } });
      return { vorderseite: 1, foto: null, kcal: 640, website: null, hinweise: ['Kürbis für 4: Karte 800, HelloFresh-Website 900 g.'],
        felder: { titel: 'Kürbispasta mit Haselnüssen', untertitel: 'mit knusprigem Salbei', portionen: 2, dauer_min: 30, schlagworte: ['Pasta', 'vegetarisch'],
          zutaten: [z('Penne', 'g', 270, 400, 500), z('Hokkaido-Kürbis', 'g', 400, 600, 800), z('Schalotte', '', 1, 1.5, 2), { name: 'Salz', einheit: '', vorrat: true, mengen: {} }],
          schritte: [{ text: 'Kürbis entkernen und in 1 cm große Würfel schneiden.' }, { text: 'Mit 200 ml [300 ml | 400 ml] Wasser ablöschen und 10 Min. köcheln lassen.' }] } };
    },
    async linkLesen({ url }) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (url?.includes('gesperrt')) throw new Hinweis('Die Seite lässt sich nicht abrufen. Kopiere den Rezepttext und füge ihn unten ein.');
      return { bild: null, hinweise: ['Die Portionszahl war nicht angegeben, bitte prüfen.'], felder: { titel: 'Zitronenrisotto', untertitel: '', portionen: 2, dauer_min: 35, schlagworte: ['Reis'],
        zutaten: [...ausText('200 g Risottoreis\n1 Zitrone\n60 g Parmesan', 2, false), ...ausText('Salz', 2, true)], schritte: [{ text: 'Reis andünsten und nach und nach mit Brühe aufgießen.' }, { text: 'Zitrone und Parmesan unterrühren.' }] } };
    },
    async bringFreigabe() { return null; },
    async webFoto() { throw new Error('Vorschau'); },
    async papierkorb(id, hinein) { return { ...Object.assign(finde(id), { geloescht_am: hinein ? zeit() : null, geaendert_am: zeit() }) }; },
    async bewerten(rezept_id, { favorit, sterne }) {
      const i = bewertungen.findIndex((b) => b.rezept_id === rezept_id && b.nutzer_id === ich);
      const b = { rezept_id, nutzer_id: ich, name: 'Alex', favorit, sterne };
      if (i >= 0) bewertungen[i] = b; else bewertungen.push(b);
      return { ...b };
    },
    async notiz(rezept_id, text) { const n = { id: crypto.randomUUID(), rezept_id, name: 'Alex', text, erstellt_am: zeit() }; notizen.push(n); return { ...n }; },
    async notizWeg(id) { notizen.splice(notizen.findIndex((n) => n.id === id), 1); },
    async einplanen(datum, rezept_id, portionen) { const p = { id: crypto.randomUUID(), datum, rezept_id, portionen, erstellt_am: zeit() }; plan.push(p); return { ...p }; },
    async planPortionen(id, portionen) { plan.find((p) => p.id === id).portionen = portionen; },
    async planWeg(id) { plan.splice(plan.findIndex((p) => p.id === id), 1); },
    async bild(pfad) { return fotos.get(pfad); },
  };
}
