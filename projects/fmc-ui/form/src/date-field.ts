import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
  signal,
} from '@angular/core';
import type { AbstractControl, ValidationErrors, Validator } from '@angular/forms';
import { monthNames, yearRange } from './date-parts';
import { FmcFieldBase, badInput, provideFieldAccessor, provideFieldValidator } from './field-base';
import { FmcFieldFrame } from './field-frame';

/**
 * - `date` (default): "YYYY-MM-DD", o con `withTime` "YYYY-MM-DDTHH:mm" (senza fuso: lo aggiunge
 *   chi invia); controllo nativo del browser.
 * - `year`: l'anno, come numero.
 * - `year-month`: "YYYY-MM", con due select (mese e anno), non `input type=month`, che Firefox e
 *   Safari mostrano come testo libero.
 * - `month`: il mese, come numero da 1 a 12.
 */
export type FmcDateMode = 'date' | 'year' | 'year-month' | 'month';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Data in quattro modi (FmcDateMode). Nei modi a select i mesi vengono dalla lingua della pagina
 * con `Intl` e l'iniziale maiuscola; gli anni da `min` e `max` (dai metadati), altrimenti
 * quest'anno −10…+10, dal più recente. In «anno e mese» il valore c'è solo con tutte e due le
 * scelte: con una sola il form riceve null e il campo dice che la data è incompleta.
 */
@Component({
  selector: 'fmc-date-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcDateField), provideFieldValidator(() => FmcDateField)],
  template: `
    <fmc-field-frame
      [fieldId]="fieldId()"
      [label]="label()"
      [labelHidden]="labelHidden()"
      [required]="required()"
      [help]="helpBelow()"
      [error]="fieldError()"
      [helpId]="helpId()"
      [errorId]="errorId()"
      [tooltip]="tipText()"
      [tipId]="tipId()"
      [tipLabel]="tipLabel()"
    >
      @switch (mode()) {
        @case ('date') {
          <input
            #control
            class="fmc-input"
            [type]="withTime() ? 'datetime-local' : 'date'"
            [id]="fieldId()"
            [attr.name]="name()"
            [value]="shown() ?? ''"
            [disabled]="isDisabled()"
            [readOnly]="readonly()"
            [required]="required()"
            [attr.aria-required]="required() || null"
            [attr.aria-invalid]="fieldError() ? true : null"
            [attr.aria-describedby]="describedBy()"
            [attr.min]="min()"
            [attr.max]="max()"
            (input)="updateValue($any($event.target).value || null)"
            (blur)="leave()"
          />
        }
        @case ('year') {
          <select
            class="fmc-input"
            [id]="fieldId()"
            [attr.name]="name()"
            [disabled]="isDisabled() || readonly()"
            [required]="required()"
            [attr.aria-required]="required() || null"
            [attr.aria-invalid]="fieldError() ? true : null"
            [attr.aria-describedby]="describedBy()"
            [attr.aria-readonly]="readonly() || null"
            (change)="chooseYear($any($event.target).value)"
            (blur)="leave()"
          >
            <option value="" [selected]="year() == null">{{ texts.selectPlaceholder }}</option>
            @for (y of years(); track y) {
              <option [value]="y" [selected]="y === year()">{{ y }}</option>
            }
          </select>
        }
        @case ('month') {
          <select
            class="fmc-input"
            [id]="fieldId()"
            [attr.name]="name()"
            [disabled]="isDisabled() || readonly()"
            [required]="required()"
            [attr.aria-required]="required() || null"
            [attr.aria-invalid]="fieldError() ? true : null"
            [attr.aria-describedby]="describedBy()"
            [attr.aria-readonly]="readonly() || null"
            (change)="chooseMonth($any($event.target).value)"
            (blur)="leave()"
          >
            <option value="" [selected]="month() == null">{{ texts.selectPlaceholder }}</option>
            @for (name of months(); track $index) {
              <option [value]="$index + 1" [selected]="$index + 1 === month()">{{ name }}</option>
            }
          </select>
        }
        @case ('year-month') {
          <div class="fmc-date-parts" (focusout)="leaveGroup($event)">
            <select
              class="fmc-input"
              [id]="fieldId()"
              [attr.name]="name() ? name() + '-month' : null"
              [attr.aria-label]="partLabel(texts.month)"
              [disabled]="isDisabled() || readonly()"
              [required]="required()"
              [attr.aria-required]="required() || null"
              [attr.aria-invalid]="fieldError() ? true : null"
              [attr.aria-describedby]="describedBy()"
              [attr.aria-readonly]="readonly() || null"
              (change)="chooseMonth($any($event.target).value)"
            >
              <option value="" [selected]="month() == null">{{ texts.month }}</option>
              @for (name of months(); track $index) {
                <option [value]="$index + 1" [selected]="$index + 1 === month()">
                  {{ name }}
                </option>
              }
            </select>
            <select
              class="fmc-input"
              [id]="fieldId() + '-year'"
              [attr.name]="name() ? name() + '-year' : null"
              [attr.aria-label]="partLabel(texts.year)"
              [disabled]="isDisabled() || readonly()"
              [required]="required()"
              [attr.aria-required]="required() || null"
              [attr.aria-invalid]="fieldError() ? true : null"
              [attr.aria-describedby]="describedBy()"
              [attr.aria-readonly]="readonly() || null"
              (change)="chooseYear($any($event.target).value)"
            >
              <option value="" [selected]="year() == null">{{ texts.year }}</option>
              @for (y of years(); track y) {
                <option [value]="y" [selected]="y === year()">{{ y }}</option>
              }
            </select>
          </div>
        }
      }
    </fmc-field-frame>
  `,
})
export class FmcDateField extends FmcFieldBase<string | number> implements Validator {
  readonly mode = input<FmcDateMode>('date');
  readonly withTime = input(false, { transform: booleanAttribute });
  /** Data minima, o anno minimo nei modi a select ("2020", "2020-01-01" o 2020). */
  readonly min = input<string | number | null | undefined>(null);
  readonly max = input<string | number | null | undefined>(null);

  /** Parti scelte nei modi a select: in «anno e mese» una può esserci senza l'altra. */
  protected readonly year = signal<number | null>(null);
  protected readonly month = signal<number | null>(null);
  protected readonly months = computed(() => monthNames(this.locale));
  protected readonly years = computed(() => {
    const years = yearRange(this.min(), this.max());
    // Un valore già salvato fuori dall'intervallo resta scelto e visibile
    const chosen = this.year();
    return chosen == null || years.includes(chosen)
      ? years
      : [...years, chosen].sort((a, b) => b - a);
  });

  protected partLabel(part: string): string {
    return `${this.label()} (${part})`;
  }

  override writeValue(value: string | number | null): void {
    super.writeValue(value);
    this.readParts(value);
  }

  /**
   * Data scritta a metà (il form riceve null) e data fuori da min e max: il calendario del
   * browser le blocca, la tastiera no. Le date ISO si confrontano come testo.
   * Nei modi a select gli anni sono già limitati; resta solo «anno e mese» con una parte sola.
   */
  validate(control: AbstractControl): ValidationErrors | null {
    if (this.mode() === 'year-month') {
      return (this.year() == null) !== (this.month() == null) ? { incomplete: true } : null;
    }
    if (this.mode() !== 'date') return null;
    if (badInput(this.controlElement())) return { incomplete: true };
    const value = control.value as string | null;
    const min = this.min() == null ? null : String(this.min());
    const max = this.max() == null ? null : String(this.max());
    // Un limite di sola data vale per tutto il giorno: con withTime si confronta la sola data
    const cut = (bound: string) => (value && !bound.includes('T') ? value.slice(0, 10) : value);
    if (value && min && cut(min)! < min) return { minDate: { min } };
    if (value && max && cut(max)! > max) return { maxDate: { max } };
    return null;
  }

  protected override incompleteText(): string {
    return this.texts.incompleteDate;
  }

  /** Nei modi a select il controllo nativo lo aggiornano le scelte, non la base. */
  protected override writeControl(element: HTMLElement, value: string | number | null): void {
    if (this.mode() === 'date') super.writeControl(element, value);
  }

  protected chooseYear(raw: string): void {
    this.year.set(raw ? Number(raw) : null);
    this.emitParts();
  }

  protected chooseMonth(raw: string): void {
    this.month.set(raw ? Number(raw) : null);
    this.emitParts();
  }

  private emitParts(): void {
    const year = this.year();
    const month = this.month();
    switch (this.mode()) {
      case 'year':
        this.updateValue(year);
        break;
      case 'month':
        this.updateValue(month);
        break;
      default:
        this.updateValue(year != null && month != null ? `${year}-${pad(month)}` : null);
    }
  }

  private readParts(value: string | number | null): void {
    if (value == null || value === '') {
      this.year.set(null);
      this.month.set(null);
      return;
    }
    if (this.mode() === 'month') {
      this.month.set(Number(value));
      return;
    }
    const [y, m] = String(value).split('-').map(Number);
    this.year.set(Number.isInteger(y) ? y : null);
    this.month.set(Number.isInteger(m) ? m : null);
  }
}
