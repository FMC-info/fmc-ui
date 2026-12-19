/*
 * @fmc/ui/crop: ritaglio delle immagini con proporzione fissa per `fmc-file-field` (con
 * `aspectRatio`). Richiede la peer facoltativa `ngx-image-cropper`: solo questo punto di ingresso
 * la importa, e solo dentro la finestra, caricata con `import()` alla prima immagine. Il progetto
 * registra `provideFmcImageCropper()` e importa `@fmc/ui/styles/crop.css`.
 */
export { FMC_CROP_TEXTS, FMC_CROP_TEXTS_EN, type FmcCropTexts } from '@fmc/ui/texts';
export * from './crop-frame';
export * from './crop-output';
export * from './crop-service';
export * from './crop-catalog';
