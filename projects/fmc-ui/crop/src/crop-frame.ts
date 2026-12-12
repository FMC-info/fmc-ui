/*
 * Riquadro e zoom. Lo zoom è la misura del riquadro: a 1 è il più grande che sta nell'immagine
 * con la proporzione voluta, a 4 ha un quarto del lato. Il riquadro si sposta (mouse, dito,
 * frecce) e si rimpicciolisce attorno al suo centro; in questo modo ogni punto dell'immagine
 * resta raggiungibile e il file in uscita ha sempre la risoluzione dell'originale.
 */

export interface FmcCropBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface FmcCropSize {
  width: number;
  height: number;
}

export const FMC_CROP_ZOOM_MIN = 1;
export const FMC_CROP_ZOOM_MAX = 4;
export const FMC_CROP_ZOOM_STEP = 0.25;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** Il riquadro più grande con la proporzione data dentro l'area (a zoom 1). */
export function fmcCropFullFrame(area: FmcCropSize, aspectRatio: number): FmcCropSize {
  const width = Math.min(area.width, area.height * aspectRatio);
  return { width, height: width / aspectRatio };
}

/** Lo zoom di un riquadro, tenuto fra il minimo e il massimo. */
export function fmcCropZoomOf(frame: FmcCropBox, area: FmcCropSize, aspectRatio: number): number {
  const width = frame.x2 - frame.x1;
  if (width <= 0) return FMC_CROP_ZOOM_MIN;
  return clamp(
    fmcCropFullFrame(area, aspectRatio).width / width,
    FMC_CROP_ZOOM_MIN,
    FMC_CROP_ZOOM_MAX,
  );
}

/** Il riquadro allo zoom dato, attorno al centro di quello di prima e dentro l'area. */
export function fmcCropZoomFrame(
  frame: FmcCropBox,
  area: FmcCropSize,
  aspectRatio: number,
  zoom: number,
): FmcCropBox {
  const full = fmcCropFullFrame(area, aspectRatio);
  const level = clamp(zoom, FMC_CROP_ZOOM_MIN, FMC_CROP_ZOOM_MAX);
  const width = full.width / level;
  const height = full.height / level;
  const centerX = (frame.x1 + frame.x2) / 2;
  const centerY = (frame.y1 + frame.y2) / 2;
  const x1 = clamp(centerX - width / 2, 0, Math.max(0, area.width - width));
  const y1 = clamp(centerY - height / 2, 0, Math.max(0, area.height - height));
  return { x1, y1, x2: x1 + width, y2: y1 + height };
}

/** Un'area in pixel dell'immagine vera (non di quella in vista). */
export interface FmcCropRegion {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Il riquadro (in pixel dell'immagine in vista, grande `area`) come area dell'immagine vera
 * (`image`, di cui si disegna). La proporzione della regione è esattamente `aspectRatio`: si parte
 * dalla larghezza e l'altezza ne segue, così gli arrotondamenti del riquadro non la sporcano. La
 * regione sta sempre dentro l'immagine: se esce di un pixel per un arrotondamento si sposta, se è
 * più grande si riduce.
 */
export function fmcCropSourceArea(
  frame: FmcCropBox,
  area: FmcCropSize,
  image: FmcCropSize,
  aspectRatio: number,
): FmcCropRegion {
  const scaleX = image.width / area.width;
  const scaleY = image.height / area.height;
  let sw = Math.min((frame.x2 - frame.x1) * scaleX, image.width);
  let sh = sw / aspectRatio;
  if (sh > image.height) {
    sh = image.height;
    sw = sh * aspectRatio;
  }
  return {
    sx: clamp(frame.x1 * scaleX, 0, Math.max(0, image.width - sw)),
    sy: clamp(frame.y1 * scaleY, 0, Math.max(0, image.height - sh)),
    sw,
    sh,
  };
}

/** Il riquadro dopo che l'immagine in vista ha cambiato misura (schermo ruotato, finestra). */
export function fmcCropRescaleFrame(
  frame: FmcCropBox,
  from: FmcCropSize,
  to: FmcCropSize,
): FmcCropBox {
  const scaleX = to.width / from.width;
  const scaleY = to.height / from.height;
  return {
    x1: frame.x1 * scaleX,
    x2: frame.x2 * scaleX,
    y1: frame.y1 * scaleY,
    y2: frame.y2 * scaleY,
  };
}
