import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  booleanAttribute,
  computed,
  inject,
  input,
  forwardRef,
  signal,
} from '@angular/core';
import { NG_VALIDATORS, type ValidationErrors, type Validator } from '@angular/forms';
import { FmcFieldBase, provideFieldAccessor } from './field-base';
import { FmcFieldFrame } from './field-frame';

/** Peso leggibile di un file: «820 B», «120 KB», «1,5 MB» (cifre nella lingua della pagina). */
export function formatFileSize(bytes: number, locale = 'it'): string {
  if (bytes < 1024) return `${bytes} B`;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  if (bytes < 1024 * 1024) return `${number.format(Math.round(bytes / 1024))} KB`;
  return `${number.format(bytes / (1024 * 1024))} MB`;
}

/**
 * File e immagine (U17): un solo campo. Formati (`accept`) e peso massimo (`maxSize`, in byte)
 * li passa chi compone il form, letti dai metadati del backend: mai scritti nel frontend.
 * Il valore è il File scelto, o null. Un file più pesante del limite non entra nel form, il
 * campo mostra `tooLargeMessage` ({max} = limite leggibile) e il controllo resta non valido
 * (`fileTooLarge`) finché non si sceglie un altro file: il form non si salva senza il file
 * credendo di averlo caricato. Il server lo controlla comunque.
 * Con `image` mostra l'anteprima (del file scelto o di `currentUrl`, quello già salvato); per
 * gli altri file nome e peso. Le anteprime si liberano quando cambiano e quando il campo sparisce.
 */
@Component({
  selector: 'fmc-file-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideFieldAccessor(() => FmcFileField),
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => FmcFileField), multi: true },
  ],
  template: `
    <fmc-field-frame
      [fieldId]="fieldId()"
      [label]="label()"
      [labelHidden]="labelHidden()"
      [required]="required()"
      [help]="help()"
      [error]="shownError()"
      [helpId]="helpId()"
      [errorId]="errorId()"
    >
      <input
        #control
        class="fmc-input fmc-file-input"
        type="file"
        [id]="fieldId()"
        [attr.name]="name()"
        [attr.accept]="accept()"
        [disabled]="isDisabled() || readonly()"
        [required]="required() && !currentUrl()"
        [attr.aria-required]="required() || null"
        [attr.aria-invalid]="shownError() ? true : null"
        [attr.aria-describedby]="fileDescribedBy()"
        (change)="selectFile($any($event.target))"
        (blur)="onTouched()"
      />
      @if (image() && (preview() ?? currentUrl()); as src) {
        <img class="fmc-file-preview" [src]="src" alt="" />
      }
      @if (chosen(); as file) {
        <p class="fmc-file-info">{{ file.name }} · {{ size(file.size) }}</p>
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

  private readonly locale = inject(LOCALE_ID);
  protected readonly chosen = signal<File | null>(null);
  protected readonly preview = signal<string | null>(null);
  private readonly tooLarge = signal(false);
  private validatorChange: () => void = () => undefined;

  protected readonly shownError = computed(() =>
    this.tooLarge()
      ? (this.tooLargeMessage() ?? this.texts.fileTooLarge).replace(
          '{max}',
          this.size(this.maxSize() ?? 0),
        )
      : this.error(),
  );
  // describedBy della base guarda solo error(): qui conta anche l'errore del peso
  protected readonly fileDescribedBy = computed(() => {
    const ids = [this.help() ? this.helpId() : '', this.shownError() ? this.errorId() : ''];
    return ids.filter(Boolean).join(' ') || null;
  });

  constructor() {
    super();
    inject(DestroyRef).onDestroy(() => this.setPreview(null));
  }

  validate(): ValidationErrors | null {
    return this.tooLarge() ? { fileTooLarge: { max: this.maxSize() } } : null;
  }

  registerOnValidatorChange(fn: () => void): void {
    this.validatorChange = fn;
  }

  protected size(bytes: number): string {
    return formatFileSize(bytes, this.locale);
  }

  protected selectFile(element: HTMLInputElement): void {
    const file = element.files?.[0] ?? null;
    const limit = this.maxSize();
    this.tooLarge.set(!!file && !!limit && file.size > limit);
    // Annullare la scelta svuota il campo: anche il file scelto prima esce dal form
    const accepted = this.tooLarge() ? null : file;
    if (!accepted) element.value = '';
    this.chosen.set(accepted);
    this.setPreview(accepted && this.image() ? URL.createObjectURL(accepted) : null);
    this.updateValue(accepted);
    this.onTouched();
  }

  /** Il form può solo svuotare il campo (reset): un file non si scrive in un input. */
  protected override writeControl(element: HTMLElement, value: File | null): void {
    if (value) return;
    (element as HTMLInputElement).value = '';
    this.chosen.set(null);
    this.setPreview(null);
    if (this.tooLarge()) {
      this.tooLarge.set(false);
      this.validatorChange();
    }
  }

  private setPreview(url: string | null): void {
    const old = this.preview();
    if (old) URL.revokeObjectURL(old);
    this.preview.set(url);
  }
}
