// Meldet alle Seiten beim Router an. Wird von main.js beim Start geladen.
import { registerView } from '../main.js';
import { GrundrissView } from './GrundrissView.js';

registerView('grundriss', GrundrissView);
import { Inbox } from './Inbox.js';
registerView('eingang', Inbox);
import { TagebuchView } from './Diary.js';
registerView('tagebuch', TagebuchView);
import { Setup } from './Setup.js';
registerView('einrichtung', Setup);
import { Trash } from './Trash.js';
registerView('papierkorb', Trash);
import { GewerkeView } from './Gewerke.js';
registerView('gewerke', GewerkeView);
import { KostenView } from './Kosten.js';
registerView('kosten', KostenView);
import { Hilfe } from './Hilfe.js';
registerView('hilfe', Hilfe);
