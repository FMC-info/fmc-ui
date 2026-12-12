/*
 * Il file che esce dal ritaglio: tipo, nome, dimensioni in pixel interi e disegno su canvas.
 * Il canvas rilegge solo i pixel: i dati EXIF (posizione GPS, modello del telefono) non passano
 * al file nuovo, e l'orientamento è già applicato dall'immagine che si disegna.
 * Prima della libreria di ritaglio l'immagine si riduce (fmcCropPrepareSource): una foto da 48 MP
 * ritagliata a piena risoluzione blocca la pagina, e su iOS oltre circa 16,7 MP il canvas resta
 * vuoto: si caricherebbe un quadrato bianco senza errore.
 */

import type { FmcCropRegion } from './crop-frame';

/** Tipi che escono com'erano; gli altri (bmp, avif…) escono in PNG, senza perdita. */
const KEEP_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const EXTENSIONS: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
};
/** Qualità di JPEG e WebP: la stessa che usa la libreria di ritaglio. */
export const FMC_CROP_QUALITY = 0.92;
/** Il backend controlla la proporzione con questa tolleranza (1 %). */
export const FMC_CROP_RATIO_TOLERANCE = 0.01;
/** Area massima (pixel) di un canvas: sotto il limite di iOS (16 777 216). */
export const FMC_CROP_MAX_PIXELS = 16_000_000;
/** Lato massimo (pixel) dell'immagine data alla libreria, qualunque sia `cropMaxSize`. */
export const FMC_CROP_MAX_SOURCE_SIDE = 4096;

/** Perché un ritaglio non è riuscito: sceglie il testo da mostrare sul campo. */
export class FmcCropError extends Error {
  constructor(readonly reason: 'unreadable' | 'failed' | 'tooSmall') {
    super(`Image crop failed: ${reason}`);
  }
}

export type FmcCropSupport = 'ok' | 'unsupported' | 'not-image';

/**
 * Si può ritagliare? Una GIF (animata) o un SVG (vettoriale) perderebbero ciò che li rende tali:
 * si rifiutano. Un file senza tipo del browser o che non è un'immagine non si legge.
 */
export function fmcCropSupport(file: File): FmcCropSupport {
  const type = (file.type || '').toLowerCase();
  if (!type.startsWith('image/')) return 'not-image';
  return type === 'image/gif' || type === 'image/svg+xml' ? 'unsupported' : 'ok';
}

/** Tipo del file in uscita: lo stesso se è JPEG, PNG o WebP, altrimenti PNG. */
export function fmcCropOutputType(type: string): string {
  const lower = (type || '').toLowerCase();
  return KEEP_TYPES.includes(lower) ? lower : 'image/png';
}

/** Nome in uscita: quello di prima, con l'estensione giusta per il tipo (mai due estensioni). */
export function fmcCropOutputName(name: string, outputType: string): string {
  const allowed = EXTENSIONS[outputType] ?? ['png'];
  const dot = name.lastIndexOf('.');
  const base = (dot > 0 ? name.slice(0, dot) : name) || 'image';
  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  return allowed.includes(extension) ? name : `${base}.${allowed[0]}`;
}

/**
 * Dimensioni in pixel interi con la proporzione richiesta entro l'1 % (quella che controlla il
 * backend). Si parte dal lato maggiore dell'area ritagliata, non oltre `maxSize` (mai si
 * ingrandisce); l'altro lato è il numero intero più vicino alla proporzione, quindi per 1:1 i lati
 * sono uguali. Se con quel lato nessun intero rispetta la tolleranza (lati piccoli) si prova con
 * lati un po' più corti; se nessuno la rispetta l'immagine è troppo piccola e il risultato è
 * `null`: meglio un errore chiaro di un file che il server rifiuterebbe.
 */
export function fmcCropOutputSize(
  sourceWidth: number,
  sourceHeight: number,
  aspectRatio: number,
  maxSize: number,
): { width: number; height: number } | null {
  const start = Math.max(1, Math.round(Math.min(Math.max(sourceWidth, sourceHeight), maxSize)));
  const wide = aspectRatio >= 1;
  for (let long = start; long >= 1; long--) {
    // L'altro lato, per eccesso e per difetto: vale il più vicino alla proporzione
    const exact = wide ? long / aspectRatio : long * aspectRatio;
    for (const other of [Math.round(exact), Math.floor(exact), Math.ceil(exact)]) {
      if (other < 1) continue;
      const width = wide ? long : other;
      const height = wide ? other : long;
      if (Math.abs(width / height / aspectRatio - 1) <= FMC_CROP_RATIO_TOLERANCE) {
        return { width, height };
      }
    }
  }
  return null;
}

/**
 * Di quanto ridurre l'immagine prima della libreria (1 = lasciarla com'è). Lato massimo: quello
 * che con lo zoom più spinto (riquadro a un quarto) dà ancora `maxSize` pixel in uscita, non oltre
 * 4096; area massima 16 milioni di pixel.
 */
export function fmcCropSourceScale(
  width: number,
  height: number,
  maxSize: number,
  zoomMax: number,
): number {
  const side = Math.min(FMC_CROP_MAX_SOURCE_SIDE, maxSize * zoomMax);
  return Math.min(
    1,
    side / Math.max(width, height),
    Math.sqrt(FMC_CROP_MAX_PIXELS / (width * height)),
  );
}

/** Carica un'immagine da un indirizzo `blob:` (mai `data:`, che una CSP severa non ammette). */
export function fmcCropLoadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The image could not be loaded'));
    image.src = url;
  });
}

/**
 * La sorgente (canvas o immagine) ha almeno un pixel non trasparente in una copia di 16 × 16?
 * `null` se non si può dire (nessun contesto, `getImageData` che dà un errore o niente): nel
 * dubbio chi chiama non rifiuta. Una copia così piccola di un tratto sottile su fondo trasparente
 * può risultare vuota: per questo un canvas vuoto si rifiuta solo se la stessa copia
 * dell'immagine originale non lo è.
 */
export function fmcCropHasPixels(source: CanvasImageSource): boolean | null {
  try {
    const sample = document.createElement('canvas');
    sample.width = 16;
    sample.height = 16;
    const context = sample.getContext('2d');
    if (!context) return null;
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, 0, 0, 16, 16);
    const data = context.getImageData(0, 0, 16, 16)?.data;
    if (!data?.length) return null;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] !== 0) return true;
    }
    return false;
  } catch {
    return null;
  }
}

/** Un canvas che diventa un File, o null se il browser non dà niente. */
function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Prepara l'immagine per la libreria di ritaglio. Se è già piccola (lato e area dentro i limiti) si
 * restituisce lo stesso file, senza ricomprimerla. Altrimenti si ridisegna ridotta con
 * l'orientamento EXIF già applicato (`createImageBitmap` con `imageOrientation: 'from-image'`, o
 * l'elemento `img` su un canvas se il browser non lo sa fare): JPEG resta JPEG, il resto va in PNG
 * (la trasparenza resta). Se la riduzione non riesce o il canvas esce vuoto, errore `failed`: mai
 * un file bianco. `unreadable` solo se il browser non decodifica davvero l'immagine; `tooSmall`
 * se ha un lato di meno di 2 pixel.
 */
export async function fmcCropPrepareSource(
  file: File,
  maxSize: number,
  zoomMax: number,
): Promise<File> {
  const url = URL.createObjectURL(file);
  let image: HTMLImageElement | null = null;
  try {
    try {
      image = await fmcCropLoadImage(url);
    } catch {
      throw new FmcCropError('unreadable');
    }
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!(width >= 2 && height >= 2)) throw new FmcCropError('tooSmall');
    const scale = fmcCropSourceScale(width, height, maxSize, zoomMax);
    if (scale >= 1) return file;
    const targetWidth = Math.max(1, Math.floor(width * scale));
    const targetHeight = Math.max(1, Math.floor(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    try {
      const context = canvas.getContext('2d');
      if (!context) throw new FmcCropError('failed');
      context.imageSmoothingQuality = 'high';
      let drawn = false;
      if (typeof createImageBitmap === 'function') {
        try {
          const bitmap = await createImageBitmap(file, {
            resizeWidth: targetWidth,
            resizeHeight: targetHeight,
            resizeQuality: 'high',
            imageOrientation: 'from-image',
          });
          // Un browser che applica l'orientamento dopo il resize darebbe i lati scambiati: lo si
          // vede dalla misura, e allora si disegna l'elemento img, che l'orientamento lo applica
          if (bitmap.width === targetWidth && bitmap.height === targetHeight) {
            context.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
            drawn = true;
          }
          bitmap.close?.();
        } catch {
          // Il browser non sa farlo con queste opzioni: ripiego sull'elemento img
        }
      }
      if (!drawn) context.drawImage(image, 0, 0, targetWidth, targetHeight);
      // Canvas vuoto (iOS oltre il limite) mentre l'originale non lo è: errore, mai un file
      // bianco. Nel dubbio (`null`) o con un originale già quasi trasparente, non si rifiuta
      if (fmcCropHasPixels(canvas) === false && fmcCropHasPixels(image) === true) {
        throw new FmcCropError('failed');
      }
      const jpeg = (file.type || '').toLowerCase() === 'image/jpeg';
      const type = jpeg ? 'image/jpeg' : 'image/png';
      const blob = await canvasToBlob(canvas, type, 0.95);
      if (!blob || blob.size === 0) throw new FmcCropError('failed');
      return new File([blob], file.name, { type: blob.type || type, lastModified: Date.now() });
    } finally {
      // Libera subito la memoria del canvas (su telefono pesa)
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    URL.revokeObjectURL(url);
    // Il browser lascia andare i pixel decodificati (48 MP sono quasi 200 MB)
    if (image) image.src = '';
  }
}

/**
 * Disegna l'area `region` di `source` (l'immagine, già ridotta e con l'EXIF applicato) su un
 * canvas della misura esatta e ne fa un File col nome e il tipo dell'originale: un solo
 * `drawImage` dall'immagine, un solo `toBlob`, niente PNG intermedio. Se la riduzione supera 2×
 * si passa per canvas a metà misura (un solo salto grande dà bordi seghettati anche con
 * `imageSmoothingQuality: 'high'`). Un JPEG non ha trasparenza: lo sfondo è bianco, non nero. Tipo
 * ed estensione sono quelli che il browser ha davvero prodotto (`blob.type`: Safari dà un PNG se
 * non sa fare WebP). Errori: `tooSmall` se nessuna misura intera rispetta la proporzione, `failed`
 * per il resto.
 */
export async function fmcCropRenderArea(
  source: CanvasImageSource,
  region: FmcCropRegion,
  original: File,
  aspectRatio: number,
  maxSize: number,
): Promise<File> {
  const wanted = fmcCropOutputType(original.type);
  const size = fmcCropOutputSize(region.sw, region.sh, aspectRatio, maxSize);
  if (!size) throw new FmcCropError('tooSmall');
  const { width, height } = size;
  const canvases: HTMLCanvasElement[] = [];
  const newCanvas = (w: number, h: number): CanvasRenderingContext2D => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvases.push(canvas);
    const context = canvas.getContext('2d');
    if (!context) throw new FmcCropError('failed');
    context.imageSmoothingQuality = 'high';
    return context;
  };
  try {
    let current = source;
    let { sx, sy, sw, sh } = region;
    // Mezza misura alla volta finché manca più di un fattore 2 alla misura finale
    while (sw / width > 2 && sh / height > 2) {
      const w = Math.max(width, Math.ceil(sw / 2));
      const h = Math.max(height, Math.ceil(sh / 2));
      const half = newCanvas(w, h);
      half.drawImage(current, sx, sy, sw, sh, 0, 0, w, h);
      current = half.canvas;
      sx = 0;
      sy = 0;
      sw = w;
      sh = h;
    }
    const context = newCanvas(width, height);
    if (wanted === 'image/jpeg') {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(current, sx, sy, sw, sh, 0, 0, width, height);
    const blob = await canvasToBlob(context.canvas, wanted, FMC_CROP_QUALITY);
    if (!blob) throw new FmcCropError('failed');
    const actual = (blob.type || wanted).toLowerCase();
    return new File([blob], fmcCropOutputName(original.name, actual), {
      type: actual,
      lastModified: Date.now(),
    });
  } finally {
    // Libera subito la memoria dei canvas (su telefono pesa)
    for (const canvas of canvases) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
