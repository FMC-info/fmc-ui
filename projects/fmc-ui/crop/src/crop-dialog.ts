import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  LOCALE_ID,
  type OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FmcDialog } from '@fmc/ui/dialog';
import type { FmcImageCropResult } from '@fmc/ui/form';
import { FMC_CROP_TEXTS, type FmcCropTexts } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { ImageCropperComponent, type LoadedImage } from 'ngx-image-cropper';
import {
  FMC_CROP_ZOOM_MAX,
  FMC_CROP_ZOOM_MIN,
  FMC_CROP_ZOOM_STEP,
  fmcCropRescaleFrame,
  fmcCropSourceArea,
  fmcCropZoomFrame,
  fmcCropZoomOf,
  type FmcCropBox,
  type FmcCropSize,
} from './crop-frame';
import { FmcCropError, fmcCropPrepareSource, fmcCropRenderArea } from './crop-output';

let nextId = 0;

/**
 * Finestra di ritaglio: `fmc-dialog` (focus dentro, Esc, focus che torna a chi l'ha aperta) con
 * `image-cropper` di ngx-image-cropper dentro, un cursore con due pulsanti per lo zoom e i
 * pulsanti «Use this area» e «Cancel». La crea `FmcImageCropperService` con `import()`: questo
 * file, e con lui la libreria di ritaglio, non entra mai nel pacchetto iniziale.
 *
 * - L'immagine arriva alla libreria dopo `fmcCropPrepareSource`: una foto grande si riduce prima
 *   (area sotto 16 milioni di pixel, lato sufficiente per lo zoom più spinto), altrimenti la
 *   libreria ritaglierebbe a piena risoluzione e su iOS il canvas resterebbe vuoto.
 * - Il riquadro ha la proporzione del campo e si sposta col mouse, col dito (trascinando) e con
 *   le frecce quando ha il focus; il pizzico con due dita e Maiusc + frecce lo ridimensionano. Lo
 *   zoom è la misura del riquadro (vedi crop-frame.ts), non un ingrandimento dell'immagine.
 * - Le maniglie di ridimensionamento della libreria sono spente: sono quadrati di 6 px, inutili
 *   col dito, e lo zoom fa la stessa cosa.
 * - La libreria serve solo a mostrare l'immagine e a muovere il riquadro (`autoCrop` spento, mai
 *   `crop()`): su «Use this area» l'area si calcola dal riquadro (`fmcCropSourceArea`) e
 *   `fmcCropRenderArea` la disegna direttamente sul canvas della misura esatta.
 * - La libreria crea indirizzi `blob:` per l'immagine, non li libera e li dice solo con
 *   `imageLoaded`: si liberano alla distruzione della finestra. Per questo chi la crea la nasconde
 *   alla chiusura e la distrugge quando `isReleasable()` è vero (`released` lo annuncia), o dopo
 *   un tetto di tempo: distrutta prima del caricamento, l'indirizzo non si conoscerebbe mai.
 *   Non si tocca niente di globale (`URL.createObjectURL` resta quella del browser).
 * - Durante il lavoro i pulsanti e il cursore restano nel Tab con `aria-disabled` (un elemento
 *   con il focus che si spegne con `disabled` lo perde) e lo stato è annunciato in `role="status"`.
 * - Un file che il browser non decodifica chiude la finestra con l'errore `unreadable`; se la
 *   libreria fallisce su un'immagine che il browser ha letto, l'errore è `failed`.
 */
@Component({
  selector: 'fmc-crop-dialog',
  imports: [FmcDialog, FmcTip, ImageCropperComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:resize)': 'onResize()' },
  template: `
    <fmc-dialog
      class="fmc-crop-dialog"
      [visible]="open()"
      width="min(36rem, 96vw)"
      [header]="texts.title"
      [closeLabel]="texts.cancel"
      [closeTip]="texts.cancelTip"
      [closable]="!busy()"
      [closeOnBackdrop]="false"
      (closed)="cancel()"
    >
      <p class="fmc-crop-hint" [id]="hintId">{{ texts.hint }}</p>
      <div #stage class="fmc-crop-stage" [attr.aria-busy]="!ready()">
        @if (source(); as src) {
          <image-cropper
            [imageFile]="src"
            [maintainAspectRatio]="true"
            [aspectRatio]="aspectRatio()"
            [autoCrop]="false"
            [hideResizeSquares]="true"
            [format]="'png'"
            [initialStepSize]="10"
            [cropperFrameAriaLabel]="texts.frameLabel"
            [cropper]="frame()"
            (imageLoaded)="onLoaded($event)"
            (cropperReady)="onReady($event)"
            (cropperChange)="onFrame($event)"
            (loadImageFailed)="onLoadFailed()"
          />
        }
        @if (!ready()) {
          <p class="fmc-crop-status" role="status">{{ texts.loading }}</p>
        }
      </div>
      <div class="fmc-crop-zoom">
        <button
          type="button"
          class="fmc-crop-icon-button"
          [attr.aria-label]="texts.zoomOut"
          [fmcTip]="texts.zoomOutTip"
          [disabled]="!ready()"
          [attr.aria-disabled]="busy() || zoom() <= zoomMin || null"
          (click)="zoomBy(-zoomStep)"
        >
          <i class="bi bi-dash-lg" aria-hidden="true"></i>
        </button>
        <input
          type="range"
          class="fmc-crop-slider"
          [attr.aria-label]="texts.zoom"
          [attr.aria-valuetext]="zoomText()"
          [attr.aria-disabled]="busy() || null"
          [min]="zoomMin"
          [max]="zoomMax"
          step="0.05"
          [value]="zoom()"
          [disabled]="!ready()"
          (input)="onSlider($event)"
        />
        <button
          type="button"
          class="fmc-crop-icon-button"
          [attr.aria-label]="texts.zoomIn"
          [fmcTip]="texts.zoomInTip"
          [disabled]="!ready()"
          [attr.aria-disabled]="busy() || zoom() >= zoomMax || null"
          (click)="zoomBy(zoomStep)"
        >
          <i class="bi bi-plus-lg" aria-hidden="true"></i>
        </button>
      </div>
      <!-- Sempre nella pagina, vuota finché non c'è niente da dire: i lettori di schermo
           annunciano solo i cambi di una regione già presente -->
      <p class="fmc-crop-live" role="status">{{ busy() ? texts.working : '' }}</p>
      <div fmcDialogActions>
        <button
          #cancelButton
          type="button"
          class="fmc-crop-button"
          fmcDialogInitialFocus
          [attr.aria-disabled]="busy() || null"
          [fmcTip]="texts.cancelTip"
          (click)="cancel()"
        >
          {{ texts.cancel }}
        </button>
        <button
          type="button"
          class="fmc-crop-button fmc-crop-button-primary"
          [disabled]="!ready()"
          [attr.aria-disabled]="busy() || null"
          [fmcTip]="texts.applyTip"
          (click)="apply()"
        >
          {{ busy() ? texts.working : texts.apply }}
        </button>
      </div>
    </fmc-dialog>
  `,
})
export class FmcCropDialog implements OnInit {
  readonly file = input.required<File>();
  readonly aspectRatio = input.required<number>();
  /** Lato maggiore massimo del file in uscita, in pixel. */
  readonly maxSize = input.required<number>();

  /** Chiusa: ritaglio fatto, annullato o rifiutato. La finestra la toglie chi l'ha creata. */
  readonly finished = output<FmcImageCropResult>();
  /** La libreria ha finito di caricare (bene o male): ora si può distruggere la finestra. */
  readonly released = output<void>();

  protected readonly texts = inject(FMC_CROP_TEXTS);
  protected readonly hintId = `fmc-crop-hint-${nextId++}`;
  protected readonly zoomMin = FMC_CROP_ZOOM_MIN;
  protected readonly zoomMax = FMC_CROP_ZOOM_MAX;
  protected readonly zoomStep = FMC_CROP_ZOOM_STEP;
  /** L'immagine per la libreria (ridotta se grande): finché non c'è, la libreria non esiste. */
  protected readonly source = signal<File | null>(null);
  /** Falso dopo la chiusura: `fmc-dialog` chiude il `<dialog>` e rimette il focus. */
  protected readonly open = signal(true);
  protected readonly ready = signal(false);
  protected readonly busy = signal(false);
  protected readonly zoom = signal(FMC_CROP_ZOOM_MIN);
  /** Il riquadro, in pixel dell'immagine in vista; la libreria lo legge da qui e lo comunica. */
  protected readonly frame = signal<FmcCropBox | undefined>(undefined);

  private readonly locale = inject(LOCALE_ID);
  /** Lo zoom come lo legge un lettore di schermo: «1.5×», con le cifre della lingua. */
  protected readonly zoomText = computed(
    () =>
      `${new Intl.NumberFormat(this.locale, { maximumFractionDigits: 2 }).format(this.zoom())}×`,
  );

  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly cancelButton = viewChild.required<ElementRef<HTMLButtonElement>>('cancelButton');
  private readonly injector = inject(Injector);
  /** Misura dell'immagine in vista: lo zoom si calcola su questa. */
  private area: FmcCropSize | null = null;
  /** Gli indirizzi `blob:` che la libreria ha detto con `imageLoaded`. */
  private loaded: LoadedImage | null = null;
  /** La libreria ha finito di caricare (bene o male): niente più indirizzi da aspettare. */
  private loadSettled = false;
  private closed = false;
  /** Il browser ha letto l'immagine: se poi la libreria fallisce non è «non è un'immagine». */
  private decoded = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.releaseImage());
  }

  /**
   * Si può distruggere senza perdere indirizzi: la libreria non è partita (l'immagine non era
   * ancora pronta) o ha già detto i suoi con `imageLoaded` (o ha fallito).
   */
  isReleasable(): boolean {
    return this.loadSettled || this.source() === null;
  }

  /** Chiude il `<dialog>` (al prossimo rendering) senza distruggere la libreria. */
  close(): void {
    this.open.set(false);
  }

  ngOnInit(): void {
    void this.prepare();
  }

  private async prepare(): Promise<void> {
    try {
      const source = await fmcCropPrepareSource(this.file(), this.maxSize(), FMC_CROP_ZOOM_MAX);
      this.decoded = true;
      if (!this.closed) this.source.set(source);
    } catch (error) {
      if (!this.closed) this.fail(error);
    }
  }

  protected onLoaded(image: LoadedImage): void {
    this.loaded = image;
    this.settleLoad();
  }

  private settleLoad(): void {
    if (this.loadSettled) return;
    this.loadSettled = true;
    this.released.emit();
  }

  protected onReady(area: FmcCropSize): void {
    this.settleLoad();
    this.area = { width: area.width, height: area.height };
    const frame = this.frame();
    if (frame) this.zoom.set(this.zoomOf(frame));
    this.ready.set(true);
    // Il focus iniziale è su «Cancel» (la finestra non ha ancora il riquadro): a immagine pronta,
    // se l'utente non si è mosso, passa al riquadro, dove le frecce funzionano subito. Il riquadro
    // è della libreria: gli si dà il ruolo di gruppo e le istruzioni come descrizione
    afterNextRender(
      () => {
        const target = this.stage().nativeElement.querySelector<HTMLElement>('.ngx-ic-cropper');
        if (!target) return;
        target.setAttribute('role', 'group');
        target.setAttribute('aria-describedby', this.hintId);
        if (document.activeElement === this.cancelButton().nativeElement) target.focus();
      },
      { injector: this.injector },
    );
  }

  /** La libreria sposta o ridimensiona il riquadro (tastiera, dito, mouse): lo zoom lo segue. */
  protected onFrame(frame: FmcCropBox): void {
    this.frame.set(frame);
    if (this.area) this.zoom.set(this.zoomOf(frame));
  }

  protected onLoadFailed(): void {
    // Di un caricamento fallito la libreria non dice gli indirizzi: resta quello della copia
    // ridotta che aveva ricevuto (vedi il README)
    this.settleLoad();
    // Il browser aveva già letto l'immagine (prepare): qui è la libreria che non la mostra (per
    // esempio è larga un pixel), non un file che «non è un'immagine»
    this.fail(new FmcCropError(this.decoded ? 'failed' : 'unreadable'));
  }

  protected onSlider(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (this.busy()) {
      // Al lavoro il cursore resta nel Tab ma non cambia lo zoom: il dito che l'ha mosso lo
      // vede tornare dov'era
      input.value = String(this.zoom());
      return;
    }
    this.zoomTo(Number(input.value));
  }

  protected zoomBy(step: number): void {
    this.zoomTo(this.zoom() + step);
  }

  /** Schermo ruotato o finestra ridimensionata: il riquadro segue la nuova misura dell'immagine. */
  protected onResize(): void {
    const image = this.stage().nativeElement.querySelector<HTMLElement>('img.ngx-ic-source-image');
    const frame = this.frame();
    if (!this.area || !image || !frame) return;
    const style = getComputedStyle(image);
    const next = { width: parseFloat(style.width), height: parseFloat(style.height) };
    if (!(next.width > 0 && next.height > 0)) return;
    if (next.width === this.area.width && next.height === this.area.height) return;
    this.frame.set(fmcCropRescaleFrame(frame, this.area, next));
    this.area = next;
  }

  protected cancel(): void {
    if (this.busy()) return;
    this.finish({ status: 'cancelled' });
  }

  /** «Use this area»: il file ritagliato, della proporzione esatta e senza dati EXIF. */
  protected async apply(): Promise<void> {
    if (!this.ready() || this.busy()) return;
    this.busy.set(true);
    try {
      // La libreria non ritaglia: ha già dato l'immagine (ridotta, con l'EXIF applicato) e il
      // riquadro. L'area si calcola in pixel di quell'immagine e si disegna direttamente sul
      // canvas finale: niente PNG intermedio, niente ridimensionamento in JavaScript
      const loaded = this.loaded;
      const frame = this.frame();
      if (!loaded || !frame || !this.area) throw new FmcCropError('failed');
      const region = fmcCropSourceArea(
        frame,
        this.area,
        loaded.transformed.size,
        this.aspectRatio(),
      );
      const file = await fmcCropRenderArea(
        loaded.transformed.image,
        region,
        this.file(),
        this.aspectRatio(),
        this.maxSize(),
      );
      this.finish({ status: 'done', file });
    } catch (error) {
      this.fail(error);
    }
  }

  private zoomTo(level: number): void {
    const frame = this.frame();
    if (this.busy() || !this.area || !frame) return;
    const next = fmcCropZoomFrame(frame, this.area, this.aspectRatio(), level);
    this.frame.set(next);
    this.zoom.set(this.zoomOf(next));
  }

  private zoomOf(frame: FmcCropBox): number {
    // Due decimali: il cursore non salta per gli errori di virgola mobile del riquadro
    return Math.round(fmcCropZoomOf(frame, this.area!, this.aspectRatio()) * 100) / 100;
  }

  /** Chiude con un rifiuto: il testo dipende dal motivo. */
  private fail(error: unknown): void {
    const reason = error instanceof FmcCropError ? error.reason : 'failed';
    if (!(error instanceof FmcCropError) || reason === 'failed') {
      console.error('fmc-crop: cropping failed', error);
    }
    const texts: FmcCropTexts = this.texts;
    const message =
      reason === 'unreadable'
        ? texts.unreadable
        : reason === 'tooSmall'
          ? texts.tooSmall
          : texts.failed;
    this.finish({ status: 'refused', message });
  }

  private finish(result: FmcImageCropResult): void {
    if (this.closed) return;
    this.closed = true;
    this.finished.emit(result);
  }

  private releaseImage(): void {
    const image = this.loaded;
    this.loaded = null;
    if (!image) return;
    URL.revokeObjectURL(image.original.objectUrl);
    if (image.transformed.objectUrl !== image.original.objectUrl) {
      URL.revokeObjectURL(image.transformed.objectUrl);
    }
  }
}
