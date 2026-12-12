import { InjectionToken } from '@angular/core';

/** Cosa chiede il campo file al ritaglio. */
export interface FmcImageCropRequest {
  /** L'immagine scelta dall'utente. */
  file: File;
  /** Larghezza diviso altezza del riquadro (1 per un quadrato). */
  aspectRatio: number;
  /** Lato maggiore massimo del file in uscita, in pixel. */
  maxSize: number;
  /** Dove rimettere il focus a finestra chiusa (il campo che l'ha aperta). */
  returnFocusTo?: HTMLElement | null;
  /** Il campo non serve più (è sparito o si è scelto un altro file): la finestra si chiude. */
  signal?: AbortSignal;
}

/**
 * Esito del ritaglio. `refused` ha già il testo da mostrare sul campo (file non leggibile come
 * immagine, tipo che non si ritaglia, ritaglio fallito): il fornitore lo sceglie nella lingua
 * del progetto.
 */
export type FmcImageCropResult =
  { status: 'done'; file: File } | { status: 'cancelled' } | { status: 'refused'; message: string };

/** Chi sa ritagliare un'immagine. Lo fornisce `provideFmcImageCropper()` di `@fmc/ui/crop`. */
export interface FmcImageCropper {
  crop(request: FmcImageCropRequest): Promise<FmcImageCropResult>;
}

/**
 * Fornitore del ritaglio, facoltativo. `fmc-file-field` non importa `@fmc/ui/crop`, che richiede
 * la peer `ngx-image-cropper`: chi vuole il ritaglio registra `provideFmcImageCropper()` e il
 * campo lo trova da qui. Senza fornitore, un campo con `aspectRatio` funziona come prima.
 */
export const FMC_IMAGE_CROPPER = new InjectionToken<FmcImageCropper>('FMC_IMAGE_CROPPER');
