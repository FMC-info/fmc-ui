import { InjectionToken } from '@angular/core';

/**
 * Testi di @fmc/ui/crop. Il default è in inglese e senza `$localize`: il progetto li traduce
 * fornendo il token `FMC_CROP_TEXTS` con un oggetto completo.
 */
export interface FmcCropTexts {
  /** Titolo della finestra. */
  title: string;
  /** Istruzioni sopra l'immagine. */
  hint: string;
  /** Nome del riquadro di ritaglio per i lettori di schermo (dice anche i tasti). */
  frameLabel: string;
  /** Nome del cursore dello zoom. */
  zoom: string;
  zoomIn: string;
  zoomOut: string;
  /** Pulsante che conferma. */
  apply: string;
  /** Pulsante che annulla (e nome della X della finestra). */
  cancel: string;
  /** Mentre l'immagine si carica. */
  loading: string;
  /** Mentre si prepara il file ritagliato. */
  working: string;
  /** Errore sul campo: il file non si legge come immagine. */
  unreadable: string;
  /** Errore sul campo: GIF e SVG non si ritagliano. */
  unsupported: string;
  /** Errore sul campo: il ritaglio non è riuscito. */
  failed: string;
  /** Errore sul campo: l'immagine è troppo piccola per la proporzione richiesta. */
  tooSmall: string;
  /** Errore sul campo: il pezzo di codice della finestra non si è caricato (rete, sito aggiornato). */
  loadFailed: string;
  // Suggestions of the buttons (U41): what each one does, never its name again
  zoomInTip: string;
  zoomOutTip: string;
  applyTip: string;
  /** Of «Cancel» and of the X of the window. */
  cancelTip: string;
}

export const FMC_CROP_TEXTS_EN: FmcCropTexts = {
  title: 'Crop image',
  hint: 'Move the frame to choose the area. Zoom to make the area smaller or larger.',
  frameLabel: 'Crop area. Use the arrow keys to move it, Shift and the arrow keys to resize it.',
  zoom: 'Zoom',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  apply: 'Use this area',
  cancel: 'Cancel',
  loading: 'Loading the image…',
  working: 'Preparing the image…',
  unreadable: 'This file cannot be read as an image. Choose another one.',
  unsupported: 'GIF and SVG images cannot be cropped. Choose a JPEG, PNG or WebP image.',
  failed: 'The image could not be cropped. Try again or choose another one.',
  tooSmall: 'This image is too small for the required proportion. Choose a larger one.',
  loadFailed: 'The crop window could not be loaded. Reload the page and try again.',
  zoomInTip: 'Makes the frame smaller, to keep a closer detail.',
  zoomOutTip: 'Makes the frame larger, to keep more of the picture.',
  applyTip: 'Cuts the picture to the frame and puts it in the field.',
  cancelTip: 'Closes without cutting: the chosen picture is not used.',
};

export const FMC_CROP_TEXTS = new InjectionToken<FmcCropTexts>('FMC_CROP_TEXTS', {
  factory: () => FMC_CROP_TEXTS_EN,
});
