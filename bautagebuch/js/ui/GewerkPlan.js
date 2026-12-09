// Pop-up eines Gewerks in der Gewerke-Übersicht (Zeitraum, Fristen, fertig) und die Wochenstunden für Eigenleistung.
import { html } from '../vendor/htm.js';
import { Blatt } from './Blatt.js';

export function GewerkPlanBlatt({ g, onClose }) {
  return html`<${Blatt} titel=${g.name} onClose=${onClose}><div class="gw-blatt"></div><//>`;
}

export function Wochenstunden() { return null; }
