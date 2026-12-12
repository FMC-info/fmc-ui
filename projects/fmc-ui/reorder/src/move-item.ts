/**
 * Sposta un elemento da una posizione a un'altra e restituisce un elenco nuovo: quello passato
 * non si tocca (i signal e gli input non si cambiano sul posto). Funzione pura, senza DOM.
 * `from` fuori dall'elenco o non intero: l'elenco resta com'è (copia). `to` si ferma ai bordi.
 */
export function fmcMoveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const result = [...items];
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from >= result.length) {
    return result;
  }
  const target = Math.min(Math.max(to, 0), result.length - 1);
  if (target === from) return result;
  const [moved] = result.splice(from, 1);
  result.splice(target, 0, moved);
  return result;
}
