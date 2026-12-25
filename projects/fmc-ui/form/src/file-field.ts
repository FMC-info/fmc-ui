import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  booleanAttribute,
  computed,
  inject,
  input,
  effect,
  isDevMode,
  signal,
  untracked,
} from '@angular/core';
import {
  FormControl,
  FormControlDirective,
  FormControlName,
  NgControl,
  type ValidationErrors,
  type Validator,
} from '@angular/forms';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcFieldBase, provideFieldAccessor, provideFieldValidator } from './field-base';
import { FmcFieldFrame } from './field-frame';
import { FMC_IMAGE_CROPPER, type FmcImageCropper, type FmcImageCropResult } from './image-cropper';

/** Lato maggiore massimo (px) dell'immagine ritagliata, se il progetto non dice altro. */
export const FMC_CROP_DEFAULT_MAX_SIZE = 1024;

/**
 * Con il ritaglio attivo, il peso massimo (byte) del file scelto: un tetto di sicurezza, non il
 * `maxSize` del campo. Una foto da telefono pesa 3-12 MB e dopo il ritaglio ne pesa 200 KB: il
 * limite del backend vale sul file ritagliato. Il tetto evita solo di decodificare file enormi.
 */
export const FMC_CROP_MAX_INPUT_SIZE = 50 * 1024 * 1024;

/** `cropMaxSize` come numero positivo; null, NaN, zero o negativo valgono il default. */
function toCropMaxSize(value: number | string | null | undefined): number {
  const size = value === null || value === undefined || value === '' ? NaN : Number(value);
  return Number.isFinite(size) && size > 0 ? size : FMC_CROP_DEFAULT_MAX_SIZE;
}

/** `aspectRatio` come numero positivo (arriva dai metadati o da un attributo): altrimenti null. */
function toAspectRatio(value: number | string | null | undefined): number | null {
  const ratio = value === null || value === undefined || value === '' ? NaN : Number(value);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
}

/** Peso leggibile di un file: «820 B», «120 KB», «1,5 MB» (cifre nella lingua della pagina). */
export function formatFileSize(bytes: number, locale = 'it'): string {
  if (bytes < 1024) return `${bytes} B`;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  if (bytes < 1024 * 1024) return `${number.format(Math.round(bytes / 1024))} KB`;
  return `${number.format(bytes / (1024 * 1024))} MB`;
}

/**
 * Il file rispetta `accept` come fa il browser: estensioni (`.pdf`), tipi (`application/pdf`) e
 * famiglie (`image/*`), senza badare a maiuscole. Senza `accept` va bene tutto.
 * La finestra del browser filtra già, ma «Tutti i file» o il trascinamento la saltano.
 */
export function fileMatchesAccept(file: File, accept: string | null | undefined): boolean {
  const tokens = (accept ?? '')
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (!tokens.length) return true;
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return tokens.some((token) => {
    if (token.startsWith('.')) return name.endsWith(token);
    if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1));
    return type === token;
  });
}

/**
 * File e immagine (U17): un solo campo. Formati (`accept`) e peso massimo (`maxSize`, in byte)
 * li passa chi compone il form, letti dai metadati del backend: mai scritti nel frontend.
 * Il valore è il File scelto, `null` (invariato) o `''` (togliere il file salvato, solo con
 * `clearable`: vedi l'input). Un file di un tipo non ammesso o più pesante del limite
 * non entra nel form: il campo lo dice subito (`wrongTypeMessage` con {types}, `tooLargeMessage`
 * con {max}) e il controllo resta non valido (`fileType`, `fileTooLarge`) finché non si sceglie
 * un altro file: il form non si salva senza il file credendo di averlo caricato. Il server lo
 * controlla comunque.
 * Si vede come un pulsante («Choose image» / «Change file»…, FMC_FORM_TEXTS), non come il campo
 * nativo, che resta nella pagina per tastiera e lettori di schermo; il trascinamento di un file
 * sul campo non c'è più. Sotto: nome e peso del file scelto e, se è un'immagine, l'anteprima (o un
 * testo, se il browser non sa disegnarla); con `image`, prima della scelta, l'anteprima di
 * `currentUrl`, il file già salvato. Le anteprime si liberano quando cambiano e quando il campo
 * sparisce.
 *
 * Con `aspectRatio` (larghezza diviso altezza, dai metadati del backend) l'immagine scelta passa
 * da una finestra di ritaglio con quella proporzione, se il progetto ha registrato
 * `provideFmcImageCropper()` di `@fmc/ui/crop` (token `FMC_IMAGE_CROPPER`, così questo pacchetto
 * non richiede la libreria di ritaglio). Il valore del campo è il file ritagliato, di lato
 * maggiore al massimo `cropMaxSize`; tipo e peso si controllano sul file scelto e su quello
 * ritagliato. «Annulla» lascia tutto com'era. Senza fornitore il campo funziona come prima e, in
 * sviluppo, lo dice con `console.warn`.
 */
@Component({
  selector: 'fmc-file-field',
  imports: [FmcFieldFrame, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcFileField), provideFieldValidator(() => FmcFileField)],
  template: `
    <fmc-field-frame
      [fieldId]="fieldId()"
      [label]="label()"
      [labelHidden]="labelHidden()"
      [required]="required()"
      [help]="helpBelow()"
      [error]="fieldError()"
      [announce]="errorAnnounced()"
      [helpId]="helpId()"
      [errorId]="errorId()"
      [tooltip]="tipText()"
      [tipId]="tipId()"
      [tipLabel]="tipLabel()"
    >
      <!-- Il campo vero resta nella pagina, invisibile ma raggiungibile da tastiera (Spazio o
           Invio aprono la scelta); il pulsante che si vede è una seconda etichetta del campo -->
      <div class="fmc-file-pick">
        <input
          #control
          class="fmc-file-input"
          type="file"
          [id]="fieldId()"
          [attr.name]="name()"
          [attr.accept]="accept()"
          [disabled]="isDisabled() || readonly()"
          [required]="required() && (!currentUrl() || removed())"
          [attr.aria-required]="required() || null"
          [attr.aria-invalid]="fieldError() ? true : null"
          [attr.aria-describedby]="fileDescribedBy()"
          (change)="selectFile($any($event.target))"
          (blur)="onTouched()"
        />
        <label class="fmc-file-button" [attr.for]="fieldId()" [fmcTip]="texts.chooseFileTip">
          <i
            class="bi"
            [class.bi-image]="isImage()"
            [class.bi-paperclip]="!isImage()"
            aria-hidden="true"
          ></i>
          <span>{{ buttonText() }}</span>
        </label>
        <!-- Un solo pulsante che cambia testo: il focus resta dov'è. Il nome accessibile
             comincia con il testo visibile e ha l'etichetta del campo -->
        @if (canRemove()) {
          <button
            type="button"
            class="fmc-file-remove"
            [attr.aria-label]="removeAriaLabel()"
            [fmcTip]="removed() ? texts.undoRemoveFileTip : texts.removeFileTip"
            (click)="toggleRemoval()"
          >
            <i
              class="bi"
              [class.bi-trash]="!removed()"
              [class.bi-arrow-counterclockwise]="removed()"
              aria-hidden="true"
            ></i>
            <span>{{ removeText() }}</span>
          </button>
        }
      </div>
      @if (limitText(); as limit) {
        <p class="fmc-file-info" [id]="limitId()">{{ limit }}</p>
      }
      @if (removed()) {
        <p class="fmc-file-info" [id]="removedId()">{{ texts.fileWillBeRemoved }}</p>
      }
      <!-- Annuncio ai lettori di schermo: l'elemento c'è sempre (nei campi clearable), solo il
           testo cambia -->
      @if (clearable()) {
        <span class="fmc-field-label-hidden" role="status" aria-live="polite">{{
          announcement()
        }}</span>
      }
      @if (chosen(); as file) {
        <p class="fmc-file-info" [id]="infoId()">{{ file.name }} · {{ size(file.size) }}</p>
      }
      @if (previewSrc(); as src) {
        @if (!previewFailed()) {
          <img class="fmc-file-preview" [src]="src" alt="" (error)="failedSrc.set(src)" />
        } @else if (chosen()) {
          <!-- Solo per il file scelto: un'immagine salvata che non si carica non ha un testo -->
          <p class="fmc-file-info">{{ unavailableText() }}</p>
        }
      }
    </fmc-field-frame>
  `,
})
export class FmcFileField extends FmcFieldBase<File | ''> implements Validator {
  readonly accept = input<string | null | undefined>(null);
  readonly maxSize = input<number | null | undefined>(null);
  readonly image = input(false, { transform: booleanAttribute });
  /** Indirizzo del file già salvato, per l'anteprima finché non se ne sceglie un altro. */
  readonly currentUrl = input<string | null | undefined>(null);
  /** Messaggio del file troppo pesante, al posto di FMC_FORM_TEXTS; {max} diventa il limite. */
  readonly tooLargeMessage = input<string | null | undefined>(null);
  /** Messaggio del tipo non ammesso, al posto di FMC_FORM_TEXTS; {types} diventa `accept`. */
  readonly wrongTypeMessage = input<string | null | undefined>(null);
  /** Proporzione (larghezza / altezza) imposta dal backend: ritaglio dell'immagine scelta. */
  readonly aspectRatio = input<number | null, number | string | null | undefined>(null, {
    transform: toAspectRatio,
  });
  /**
   * Con un file già salvato (`currentUrl`) compare «Rimuovi»: il valore diventa `''` (da togliere
   * al salvataggio), l'anteprima sparisce e il pulsante diventa «Annulla», che rimette `null`
   * (invariato). Scegliere un file dopo «Rimuovi» vince. Niente pulsante senza file salvato, con
   * un file appena scelto, disabilitato o in sola lettura.
   */
  readonly clearable = input(false, { transform: booleanAttribute });
  /** Lato maggiore massimo, in pixel, dell'immagine ritagliata. */
  readonly cropMaxSize = input<number, number | string | null | undefined>(
    FMC_CROP_DEFAULT_MAX_SIZE,
    { transform: toCropMaxSize },
  );

  protected readonly chosen = signal<File | null>(null);
  protected readonly preview = signal<string | null>(null);
  /** Ultimo indirizzo che il browser non ha saputo disegnare (es. una foto HEIC, un file sparito). */
  protected readonly failedSrc = signal<string | null>(null);
  /** Perché l'ultimo file scelto è stato rifiutato (prima il tipo, poi il peso, poi il ritaglio). */
  private readonly rejected = signal<'type' | 'size' | 'crop' | null>(null);
  /** Testo del ritaglio rifiutato, scelto dal fornitore nella lingua del progetto. */
  private readonly cropMessage = signal('');
  /** Il limite di peso che ha rifiutato l'ultimo file: `maxSize`, o il tetto del ritaglio. */
  private readonly rejectedLimit = signal(0);
  private readonly imageCropper: FmcImageCropper | null = inject(FMC_IMAGE_CROPPER, {
    optional: true,
  });
  /** Il ritaglio aperto adesso: si annulla se il campo sparisce o si sceglie un altro file. */
  private cropAbort: AbortController | null = null;
  private warnedNoCropper = false;

  /** Campo per immagini: dichiarato con `image` o con `accept` di sole immagini. */
  protected readonly isImage = computed(
    () => this.image() || /^\s*image\/\*\s*$/i.test(this.accept() ?? ''),
  );
  /**
   * Limiti di peso e formati («Massimo 5 MB»): sempre sotto il pulsante, qualunque lunghezza abbia,
   * a differenza di `help` che oltre 40 caratteri va nel fumetto del pallino «?».
   */
  readonly limitText = input<string | null | undefined>(null);
  protected readonly limitId = computed(() => `${this.fieldId()}-limit`);
  protected readonly infoId = computed(() => `${this.fieldId()}-file`);
  /** Anteprima del file scelto se è un'immagine; altrimenti, con `image`, quella già salvata. */
  protected readonly previewSrc = computed(() =>
    this.chosen()
      ? this.preview()
      : this.image() && !this.removed()
        ? (this.currentUrl() ?? null)
        : null,
  );
  /** Il file salvato è segnato da togliere: il valore del controllo è `''`. */
  protected readonly removed = computed(() => this.clearable() && this.value() === '');
  /**
   * L'utente ha premuto «Remove» e non «Cancel»: dura anche se poi sceglie un file e riapre il
   * selettore annullando, e allora il valore torna `''` invece di perdere la rimozione in silenzio.
   */
  private readonly removalPending = signal(false);
  protected readonly removedId = computed(() => `${this.fieldId()}-removed`);
  /** Testo detto ai lettori di schermo a ogni cambio di stato (regione sempre presente). */
  protected readonly announcement = signal('');
  /** «Rimuovi» solo con un file salvato e nessun file nuovo; «Annulla» finché è da togliere. */
  protected readonly canRemove = computed(
    () =>
      this.clearable() &&
      !this.isDisabled() &&
      !this.readonly() &&
      (this.removed() || (!!this.currentUrl() && !this.chosen())),
  );
  protected readonly removeText = computed(() =>
    this.removed() ? this.texts.undoRemoveFile : this.texts.removeFile,
  );
  protected readonly removeAriaLabel = computed(() =>
    (this.removed() ? this.texts.undoRemoveFileLabel : this.texts.removeFileLabel).replace(
      '{label}',
      this.label(),
    ),
  );
  protected readonly buttonText = computed(() => {
    const change = !!(this.chosen() || (this.currentUrl() && !this.removed()));
    if (this.isImage()) return change ? this.texts.changeImage : this.texts.chooseImage;
    return change ? this.texts.changeFile : this.texts.chooseFile;
  });
  /** Vale solo per l'indirizzo che ha fallito: un indirizzo nuovo si riprova da sé. */
  protected readonly previewFailed = computed(
    () => !!this.previewSrc() && this.failedSrc() === this.previewSrc(),
  );
  protected readonly unavailableText = computed(() =>
    this.texts.previewUnavailable.replace('{name}', this.chosen()?.name ?? ''),
  );
  /** Aiuto, tooltip ed errore della base, più nome e peso del file scelto. */
  protected readonly fileDescribedBy = computed(
    () =>
      [
        this.describedBy(),
        this.limitText() ? this.limitId() : '',
        this.chosen() ? this.infoId() : '',
        this.removed() ? this.removedId() : '',
      ]
        .filter(Boolean)
        .join(' ') || null,
  );

  /**
   * Il file appena rifiutato si dice subito, anche prima di un errore del progetto: riguarda la
   * scelta di adesso, mentre l'errore del server è dell'invio precedente.
   */
  protected override readonly fieldError = computed(() => {
    switch (this.rejected()) {
      case 'type':
        return (this.wrongTypeMessage() ?? this.texts.fileWrongType).replace(
          '{types}',
          this.typesText(),
        );
      case 'size':
        return (this.tooLargeMessage() ?? this.texts.fileTooLarge).replace(
          '{max}',
          this.size(this.rejectedLimit() || (this.maxSize() ?? 0)),
        );
      case 'crop':
        return this.cropMessage();
      default:
        return this.givenError() ?? this.autoError();
    }
  });
  // A file just refused is said by the field itself, over the error of the page
  protected override readonly errorAnnounced = computed(
    () => this.rejected() === null && this.announceError() && this.givenError() !== null,
  );

  /** Ultimo indirizzo visto di `currentUrl` (null: nessun file salvato). */
  private lastUrl: string | null = null;
  private readonly selfInjector = inject(Injector);

  constructor() {
    super();
    // Il file salvato sparisce (dopo il salvataggio la rimozione è stata eseguita): `''` non deve
    // restare nel controllo e rispedirsi al prossimo invio. Un indirizzo che cambia soltanto (stesso
    // file, altra query) non annulla la rimozione
    effect(() => {
      const url = this.currentUrl() || null;
      untracked(() => {
        if (this.lastUrl && !url && this.removed()) this.clearRemoval();
        // Un file nuovo è stato salvato: la rimozione chiesta prima è superata, e riaprire il
        // selettore annullando non deve più togliere il file appena salvato
        else if (url !== this.lastUrl && this.value() instanceof File) {
          this.removalPending.set(false);
        }
        this.lastUrl = url;
      });
    });
    // Senza `clearable` un `''` non ha più senso (il campo non sa più mostrarlo né annullarlo)
    effect(() => {
      if (this.clearable()) return;
      untracked(() => {
        if (this.value() === '') this.clearRemoval();
        else this.removalPending.set(false);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.cropAbort?.abort();
      this.setPreview(null);
    });
    // Un campo che si spegne (disabilitato o in sola lettura) a finestra aperta la fa chiudere
    effect(() => {
      if (this.isDisabled() || this.readonly()) {
        this.cropAbort?.abort();
        this.cropAbort = null;
      }
    });
  }

  validate(): ValidationErrors | null {
    switch (this.rejected()) {
      case 'type':
        return { fileType: { accept: this.accept() } };
      case 'size':
        return { fileTooLarge: { max: this.rejectedLimit() || this.maxSize() } };
      case 'crop':
        return { fileCrop: true };
      default:
        return null;
    }
  }

  /** «.pdf, .jpg» o «image/*»: i formati ammessi come li scrive `accept`. */
  private typesText(): string {
    return (this.accept() ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .join(', ');
  }

  protected override requiredText(): string {
    return this.texts.requiredFile;
  }

  protected size(bytes: number): string {
    return formatFileSize(bytes, this.locale);
  }

  /**
   * Tipo contro `accept` e peso contro `limit` (di norma `maxSize`): il motivo del rifiuto, o null.
   * Il limite che ha rifiutato si ricorda per il messaggio.
   */
  private verdict(file: File | null, limit = this.maxSize()): 'type' | 'size' | null {
    if (file && !fileMatchesAccept(file, this.accept())) return 'type';
    if (file && limit && file.size > limit) {
      this.rejectedLimit.set(limit);
      return 'size';
    }
    return null;
  }

  protected selectFile(element: HTMLInputElement): void {
    // Una scelta nuova chiude il ritaglio ancora aperto del file di prima
    this.cropAbort?.abort();
    this.cropAbort = null;
    const file = element.files?.[0] ?? null;
    const ratio = this.aspectRatio();
    if (file && ratio && this.imageCropper) {
      // Col ritaglio il peso non si guarda sul file scelto (una foto da telefono pesa 3-12 MB e
      // dopo il ritaglio molto meno): solo il tipo e un tetto di sicurezza; `maxSize` vale sul
      // file ritagliato
      const reason = this.verdict(file, FMC_CROP_MAX_INPUT_SIZE);
      if (!reason) {
        void this.cropAndApply(file, element, ratio, this.imageCropper);
        return;
      }
      this.rejected.set(reason);
      this.apply(null, element);
      return;
    }
    if (file && ratio) this.warnNoCropper();
    this.rejected.set(this.verdict(file));
    this.apply(this.rejected() ? null : file, element);
  }

  /**
   * Il file passa dalla finestra di ritaglio; il valore cambia solo alla fine. Annullando non
   * cambia niente (restano il file e l'anteprima di prima); un file che il fornitore rifiuta, o
   * che dopo il ritaglio non rispetta più tipo e peso, esce dal form con il suo messaggio.
   */
  private async cropAndApply(
    file: File,
    element: HTMLInputElement,
    aspectRatio: number,
    cropper: FmcImageCropper,
  ): Promise<void> {
    const abort = new AbortController();
    this.cropAbort = abort;
    let result: FmcImageCropResult;
    try {
      result = await cropper.crop({
        file,
        aspectRatio,
        maxSize: this.cropMaxSize(),
        returnFocusTo: element,
        signal: abort.signal,
      });
    } catch (error) {
      // Il fornitore non dovrebbe mai rifiutare: come un annullo, ma lo dice a chi sviluppa
      console.error('fmc-file-field: the image cropper failed', error);
      result = { status: 'cancelled' };
    }
    // Scelta superata da un'altra, o campo sparito: l'esito non conta più
    if (abort.signal.aborted) {
      // Anche qui il campo nativo si svuota: riscegliere lo stesso file deve far scattare `change`
      element.value = '';
      return;
    }
    this.cropAbort = null;
    // Il campo nativo si svuota in ogni esito: scegliere di nuovo lo stesso file farebbe scattare
    // `change` solo così. Il valore del form non dipende da lui
    element.value = '';
    if (result.status === 'cancelled') {
      // Un errore di una scelta di prima non ha più motivo di restare: il file è andato
      if (this.rejected()) {
        this.rejected.set(null);
        this.revalidate();
      }
      return;
    }
    if (result.status === 'refused') {
      this.cropMessage.set(result.message);
      this.rejected.set('crop');
      this.apply(null, element);
      return;
    }
    this.rejected.set(this.verdict(result.file));
    this.apply(this.rejected() ? null : result.file, element);
  }

  private warnNoCropper(): void {
    if (!isDevMode() || this.warnedNoCropper) return;
    this.warnedNoCropper = true;
    console.warn(
      `fmc-file-field "${this.fieldId()}" has an aspectRatio but no image cropper is provided: ` +
        'add provideFmcImageCropper() from @fmc/ui/crop. The image is used without cropping.',
    );
  }

  /**
   * «Rimuovi» e «Annulla»: `''` dice al progetto di togliere il file salvato, `null` che non
   * cambia niente. Un file rifiutato, scelto prima, non c'è più: l'errore sparisce con lui.
   */
  protected toggleRemoval(): void {
    const undo = this.removed();
    this.cropAbort?.abort();
    this.cropAbort = null;
    // In entrambi i versi un file rifiutato di prima non c'è più: via anche il suo errore
    if (this.rejected()) {
      this.rejected.set(null);
      this.revalidate();
    }
    this.removalPending.set(!undo);
    this.announcement.set(undo ? this.texts.fileRemovalCancelled : this.texts.fileWillBeRemoved);
    this.updateValue(undo ? null : '');
    this.onTouched();
  }

  /**
   * Lo stato da togliere finisce (il file salvato non c'è più, o `clearable` si è spento).
   * Con un `FormControl` vero, legato con `formControl` o `formControlName`, il valore si scrive
   * con `setValue` senza passare da `onChange`, che segnerebbe il form come modificato
   * (`valueChanges` vede un solo `null`). Con `ngModel` o i signal forms `setValue` non
   * aggiornerebbe il modello del progetto (o non esiste): si passa da `onChange` e il campo
   * risulta modificato.
   */
  private clearRemoval(): void {
    this.removalPending.set(false);
    this.announcement.set('');
    if (this.rejected()) {
      this.rejected.set(null);
      this.revalidate();
    }
    const ngControl = this.selfInjector.get(NgControl, null, { self: true, optional: true });
    if (
      (ngControl instanceof FormControlDirective || ngControl instanceof FormControlName) &&
      ngControl.control instanceof FormControl
    ) {
      this.value.set(null);
      ngControl.control.setValue(null, { emitModelToViewChange: false });
    } else {
      this.updateValue(null);
    }
  }

  override writeValue(value: File | '' | null): void {
    this.removalPending.set(value === '');
    super.writeValue(value);
  }

  /** Il file scelto entra nel campo (o, se è null, il campo si svuota). */
  private apply(accepted: File | null, element: HTMLInputElement): void {
    // Annullare la scelta svuota il campo: anche il file scelto prima esce dal form
    if (!accepted) element.value = '';
    this.chosen.set(accepted);
    // Anteprima per ogni immagine scelta, anche in un campo file generico
    const isImageFile = !!accepted && (accepted.type || '').toLowerCase().startsWith('image/');
    this.setPreview(isImageFile ? URL.createObjectURL(accepted) : null);
    // Una scelta vuota o rifiutata non annulla una rimozione chiesta prima, nemmeno se nel
    // frattempo c'era un file nuovo: il valore torna `''` (solo «Cancel» la toglie)
    this.updateValue(accepted ?? (this.clearable() && this.removalPending() ? '' : null));
    this.announcement.set('');
    this.onTouched();
  }

  /**
   * Il form può solo svuotare il campo (reset, `''` incluso): un file non si scrive in un input.
   * `''` lo ha già messo `writeValue` nel valore: qui si toglie ciò che l'utente aveva scelto.
   */
  protected override writeControl(element: HTMLElement, value: File | '' | null): void {
    if (value) return;
    this.cropAbort?.abort();
    this.cropAbort = null;
    (element as HTMLInputElement).value = '';
    this.announcement.set('');
    this.chosen.set(null);
    this.setPreview(null);
    if (this.rejected()) {
      this.rejected.set(null);
      this.revalidate();
    }
  }

  private setPreview(url: string | null): void {
    const old = this.preview();
    if (old) URL.revokeObjectURL(old);
    this.preview.set(url);
  }
}
