/** Hält den Bildschirm an, auch nach dem Wechsel in eine andere App und zurück. Liefert die Funktion zum Beenden. */
export function haltWach() {
  let sperre = null; let an = true;
  const hole = async () => {
    if (globalThis.document && document.visibilityState !== 'visible') return;
    const s = await globalThis.navigator?.wakeLock?.request('screen').catch(() => null);
    if (an) sperre = s; else s?.release().catch(() => {});
  };
  hole();
  globalThis.document?.addEventListener('visibilitychange', hole);
  return () => { an = false; globalThis.document?.removeEventListener('visibilitychange', hole); sperre?.release().catch(() => {}); };
}
