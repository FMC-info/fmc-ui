import { InjectionToken } from '@angular/core';

/**
 * Testi di @fmc/ui/reorder. Il default è in inglese e senza `$localize`: il progetto li traduce
 * fornendo il token `FMC_REORDER_TEXTS` con un oggetto completo. Segnaposto: `{name}` (nome
 * della riga), `{position}` (da 1) e `{total}`.
 */
export interface FmcReorderTexts {
  /** Nome del pulsante «Su» (ci sta il nome della riga). */
  moveUp: string;
  /** Nome del pulsante «Giù». */
  moveDown: string;
  /** Annuncio ai lettori di schermo dopo uno spostamento. */
  moved: string;
  /** Annuncio quando il progetto rimette l'ordine di prima (salvataggio fallito). */
  notMoved: string;
}

export const FMC_REORDER_TEXTS_EN: FmcReorderTexts = {
  moveUp: 'Move up: {name}',
  moveDown: 'Move down: {name}',
  moved: '{name}: position {position} of {total}',
  notMoved: '{name}: not moved, position {position} of {total}',
};

export const FMC_REORDER_TEXTS = new InjectionToken<FmcReorderTexts>('FMC_REORDER_TEXTS', {
  factory: () => FMC_REORDER_TEXTS_EN,
});

/** Mette i valori al posto dei segnaposto `{chiave}` di un testo. */
export function fmcReorderFormat(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
