import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  booleanAttribute,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import type { ValidationErrors, Validator } from '@angular/forms';
import { FmcFieldBase, provideFieldAccessor, provideFieldValidator } from './field-base';
import { FmcFieldFrame } from './field-frame';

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
 * Il valore è il File scelto, o null. Un file di un tipo non ammesso o più pesante del limite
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
 */
@Component({
  selector: 'fmc-file-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcFileField), provideFieldValidator(() => FmcFileField)],
  template: `
    <fmc-field-frame
      [fieldId]="fieldId()"
      [label]="label()"
      [labelHidden]="labelHidden()"
      [required]="required()"
      [help]="help()"
      [error]="fieldError()"
      [helpId]="helpId()"
      [errorId]="errorId()"
      [tooltip]="tooltip()"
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
          [required]="required() && !currentUrl()"
          [attr.aria-required]="required() || null"
          [attr.aria-invalid]="fieldError() ? true : null"
          [attr.aria-describedby]="fileDescribedBy()"
          (change)="selectFile($any($event.target))"
          (blur)="onTouched()"
        />
        <label class="fmc-file-button" [attr.for]="fieldId()">
          <i
            class="bi"
            [class.bi-image]="isImage()"
            [class.bi-paperclip]="!isImage()"
            aria-hidden="true"
          ></i>
          <span>{{ buttonText() }}</span>
        </label>
      </div>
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
export class FmcFileField extends FmcFieldBase<File> implements Validator {
  readonly accept = input<string | null | undefined>(null);
  readonly maxSize = input<number | null | undefined>(null);
  readonly image = input(false, { transform: booleanAttribute });
  /** Indirizzo del file già salvato, per l'anteprima finché non se ne sceglie un altro. */
  readonly currentUrl = input<string | null | undefined>(null);
  /** Messaggio del file troppo pesante, al posto di FMC_FORM_TEXTS; {max} diventa il limite. */
  readonly tooLargeMessage = input<string | null | undefined>(null);
  /** Messaggio del tipo non ammesso, al posto di FMC_FORM_TEXTS; {types} diventa `accept`. */
  readonly wrongTypeMessage = input<string | null | undefined>(null);

  protected readonly chosen = signal<File | null>(null);
  protected readonly preview = signal<string | null>(null);
  /** Ultimo indirizzo che il browser non ha saputo disegnare (es. una foto HEIC, un file sparito). */
  protected readonly failedSrc = signal<string | null>(null);
  /** Perché l'ultimo file scelto è stato rifiutato (prima il tipo, poi il peso). */
  private readonly rejected = signal<'type' | 'size' | null>(null);

  /** Campo per immagini: dichiarato con `image` o con `accept` di sole immagini. */
  protected readonly isImage = computed(
    () => this.image() || /^\s*image\/\*\s*$/i.test(this.accept() ?? ''),
  );
  protected readonly infoId = computed(() => `${this.fieldId()}-file`);
  /** Anteprima del file scelto se è un'immagine; altrimenti, con `image`, quella già salvata. */
  protected readonly previewSrc = computed(() =>
    this.chosen() ? this.preview() : this.image() ? (this.currentUrl() ?? null) : null,
  );
  protected readonly buttonText = computed(() => {
    const change = !!(this.chosen() || this.currentUrl());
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
      [this.describedBy(), this.chosen() ? this.infoId() : ''].filter(Boolean).join(' ') || null,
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
          this.size(this.maxSize() ?? 0),
        );
      default:
        return this.error() || this.autoError();
    }
  });

  constructor() {
    super();
    inject(DestroyRef).onDestroy(() => this.setPreview(null));
  }

  validate(): ValidationErrors | null {
    switch (this.rejected()) {
      case 'type':
        return { fileType: { accept: this.accept() } };
      case 'size':
        return { fileTooLarge: { max: this.maxSize() } };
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

  protected selectFile(element: HTMLInputElement): void {
    const file = element.files?.[0] ?? null;
    const limit = this.maxSize();
    if (file && !fileMatchesAccept(file, this.accept())) this.rejected.set('type');
    else if (file && limit && file.size > limit) this.rejected.set('size');
    else this.rejected.set(null);
    // Annullare la scelta svuota il campo: anche il file scelto prima esce dal form
    const accepted = this.rejected() ? null : file;
    if (!accepted) element.value = '';
    this.chosen.set(accepted);
    // Anteprima per ogni immagine scelta, anche in un campo file generico
    const isImageFile = !!accepted && (accepted.type || '').toLowerCase().startsWith('image/');
    this.setPreview(isImageFile ? URL.createObjectURL(accepted) : null);
    this.updateValue(accepted);
    this.onTouched();
  }

  /** Il form può solo svuotare il campo (reset): un file non si scrive in un input. */
  protected override writeControl(element: HTMLElement, value: File | null): void {
    if (value) return;
    (element as HTMLInputElement).value = '';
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
