// Angefangene Rezepte überleben Wegwischen und Neuladen (nur Text, nicht das Foto).
const key = (id) => `rezepte-entwurf-${id ?? 'neu'}`;
export const holeEntwurf = (id) => { try { return JSON.parse(localStorage.getItem(key(id)) ?? 'null'); } catch { return null; } };
export const merkeEntwurf = (id, f) => { try { localStorage.setItem(key(id), JSON.stringify(f)); } catch { /* ohne Entwurf */ } };
export const verwirfEntwurf = (id) => { try { localStorage.removeItem(key(id)); } catch { /* egal */ } };
export const verwirfAlleEntwuerfe = () => { try { Object.keys(localStorage).filter((k) => k.startsWith('rezepte-entwurf-')).forEach((k) => localStorage.removeItem(k)); } catch { /* egal */ } };
