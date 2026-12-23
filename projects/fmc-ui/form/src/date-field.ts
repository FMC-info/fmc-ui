import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import type { AbstractControl, ValidationErrors, Validator } from '@angular/forms';
import { FmcFloatingPanel } from '@fmc/ui/tooltip';
import { FmcCalendar } from './calendar';
import { monthNames, yearRange } from './date-parts';
import {
  fmcDatePattern,
  fmcDayPart,
  fmcFullDate,
  fmcReadDate,
  fmcWriteDate,
  type FmcDateText,
} from './date-text';
import { FmcFieldBase, badInput, provideFieldAccessor, provideFieldValidator } from './field-base';
import { FmcFieldFrame } from './field-frame';
import { fmcPickerPopup } from './picker-popup';
import { FMC_TODAY } from './today';

/**
 * - `date` (default): "YYYY-MM-DD", testo nel formato della lingua e calendario (U31); con
 *   `withTime` "YYYY-MM-DDTHH:mm" (senza fuso: lo aggiunge chi invia), controllo nativo del browser.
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
 *
 * Date without time: the value is the ISO day only while the text is one (date-text.ts), else null
 * with an error of its own; a good text is rewritten in the format on leaving. The calendar button
 * is inside the field; ArrowDown in the input opens it too.
 */
@Component({
  selector: 'fmc-date-field',
  imports: [FmcFieldFrame, FmcFloatingPanel, FmcCalendar],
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
          @if (withTime()) {
            <input
              #control
              class="fmc-input"
              type="datetime-local"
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
          } @else {
            <div #box class="fmc-date" (keydown)="popup.keydown($event)">
              <input
                #control
                type="text"
                class="fmc-input fmc-date-input"
                inputmode="numeric"
                [id]="fieldId()"
                [attr.autocomplete]="autocomplete() ?? 'off'"
                [attr.placeholder]="placeholder() ?? formatHint()"
                [value]="shownText()"
                [disabled]="isDisabled()"
                [readOnly]="readonly()"
                [required]="required()"
                [attr.aria-required]="required() || null"
                [attr.aria-invalid]="fieldError() ? true : null"
                [attr.aria-describedby]="describedBy()"
                (input)="typeText($any($event.target).value)"
                (change)="rewrite()"
                (keydown)="inputKeydown($event, box)"
                (blur)="popup.blur($event, box)"
              />
              @if (!inactive()) {
                <!-- The press does not move the focus: Safari would blur the input and go nowhere -->
                <button
                  #opener
                  type="button"
                  class="fmc-date-button"
                  aria-haspopup="dialog"
                  [attr.aria-expanded]="popup.expanded()"
                  [attr.aria-label]="buttonLabel()"
                  (mousedown)="$event.preventDefault()"
                  (click)="toggleCalendar(box, opener)"
                  (blur)="popup.blur($event, box)"
                >
                  <i class="bi bi-calendar3" aria-hidden="true"></i>
                </button>
              }
              @if (name(); as fieldName) {
                <input
                  type="hidden"
                  [name]="fieldName"
                  [value]="value() ?? ''"
                  [disabled]="isDisabled()"
                />
              }
              @if (popup.expanded()) {
                <div
                  fmcFloatingPanel
                  class="fmc-floating fmc-date-panel"
                  align="end"
                  matchWidth="none"
                  [anchor]="box"
                  (mousedown)="keepFocus($event)"
                >
                  @defer (on immediate) {
                    <fmc-calendar
                      [heading]="calendarName()"
                      [titleId]="fieldId() + '-calendar-title'"
                      [value]="chosenDay()"
                      [today]="today()"
                      [min]="minDay()"
                      [max]="maxDay()"
                      [clearable]="filled()"
                      (picked)="pickDay($event)"
                      (cleared)="clearDate()"
                      (focusout)="popup.blur($event, box)"
                    />
                  } @placeholder {
                    <div class="fmc-calendar-loading" aria-hidden="true"></div>
                  } @error {
                    <p class="fmc-field-error fmc-calendar-failed" role="alert">
                      {{ texts.calendarLoadError }}
                    </p>
                  }
                </div>
              }
            </div>
          }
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

  // Date without time: what the text input holds, and the calendar
  private readonly pattern = fmcDatePattern(this.locale);
  private readonly typed = signal('');
  private readonly todayOf = inject(FMC_TODAY);
  protected readonly today = signal('');
  protected readonly inactive = computed(() => this.isDisabled() || this.readonly());
  protected readonly popup = fmcPickerPopup({
    inactive: this.inactive,
    left: () => {
      this.rewrite();
      this.leave();
    },
  });
  protected readonly shownText = computed(() =>
    fmcWriteDate(fmcDayPart(this.shown()), this.pattern),
  );
  protected readonly chosenDay = computed(() => fmcDayPart(this.value()));
  protected readonly minDay = computed(() => fmcDayPart(this.min()));
  protected readonly maxDay = computed(() => fmcDayPart(this.max()));
  protected readonly filled = computed(() => !!this.typed() || !!this.value());
  protected readonly formatHint = computed(() => {
    const names = {
      day: this.texts.dayPlaceholder,
      month: this.texts.monthPlaceholder,
      year: this.texts.yearPlaceholder,
    };
    return this.pattern.order.map((part) => names[part]).join(this.pattern.separator);
  });
  protected readonly buttonLabel = computed(() => {
    const day = this.chosenDay();
    const text = day
      ? this.texts.changeDate.replace('{date}', fmcFullDate(this.locale, day))
      : this.texts.chooseDate;
    return text.replace('{label}', this.label());
  });
  protected readonly calendarName = computed(() =>
    this.texts.calendarLabel.replace('{label}', this.label()),
  );

  protected partLabel(part: string): string {
    return `${this.label()} (${part})`;
  }

  override writeValue(value: string | number | null): void {
    super.writeValue(value);
    this.typed.set(fmcWriteDate(fmcDayPart(value), this.pattern));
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
    const wrong = this.wrongText();
    if (wrong) return wrong;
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

  protected override ownErrors(): Record<string, string> {
    return { shortYear: this.texts.shortYearDate, noSuchDate: this.texts.noSuchDate };
  }

  /** Nei modi a select il controllo nativo lo aggiornano le scelte, non la base. */
  protected override writeControl(element: HTMLElement, value: string | number | null): void {
    if (this.mode() !== 'date') return;
    if (this.withTime()) super.writeControl(element, value);
    else (element as HTMLInputElement).value = fmcWriteDate(fmcDayPart(value), this.pattern);
  }

  protected typeText(text: string): void {
    const before = this.read().kind;
    this.typed.set(text);
    const now = this.read();
    const iso = now.kind === 'valid' ? now.iso : null;
    if (iso !== this.value()) this.updateValue(iso);
    // Same value, other reason: the form must hear it too
    else if (now.kind !== before) this.revalidate();
  }

  /** A good text takes the format of the language; a wrong one stays, to be corrected. */
  protected rewrite(): void {
    const read = this.read();
    if (read.kind === 'valid') this.showText(fmcWriteDate(read.iso, this.pattern));
    else if (read.kind === 'empty') this.showText('');
  }

  protected inputKeydown(event: KeyboardEvent, box: HTMLElement): void {
    if (event.key !== 'ArrowDown' || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (this.inactive()) return;
    event.preventDefault();
    if (this.popup.expanded()) box.querySelector<HTMLElement>('td[tabindex="0"]')?.focus();
    else this.openCalendar(box, event.target as HTMLElement);
  }

  protected toggleCalendar(box: HTMLElement, button: HTMLElement): void {
    // Safari does not focus a button on click
    button.focus();
    if (this.popup.expanded()) this.popup.close();
    else this.openCalendar(box, button);
  }

  // A press on a blank part of the panel must not take the focus from the day
  protected keepFocus(event: Event): void {
    if (!(event.target as Element).closest('button, td[data-date]')) event.preventDefault();
  }

  protected pickDay(iso: string): void {
    this.popup.close(true);
    const changed = iso !== this.chosenDay();
    this.showText(fmcWriteDate(iso, this.pattern));
    if (changed) this.updateValue(iso);
    else this.revalidate();
  }

  protected clearDate(): void {
    this.popup.close(true);
    this.showText('');
    if (this.value() != null) this.updateValue(null);
    else this.revalidate();
  }

  private openCalendar(box: HTMLElement, opener: HTMLElement): void {
    this.today.set(this.todayOf());
    this.popup.open(box, opener);
  }

  private read(): FmcDateText {
    return fmcReadDate(this.typed(), this.pattern);
  }

  private showText(text: string): void {
    this.typed.set(text);
    const input = this.controlElement() as HTMLInputElement | undefined;
    if (input) input.value = text;
  }

  private wrongText(): ValidationErrors | null {
    if (this.withTime()) {
      return badInput(this.controlElement()) ? { incomplete: true } : null;
    }
    switch (this.read().kind) {
      case 'incomplete':
        return { incomplete: true };
      case 'short-year':
        return { shortYear: true };
      case 'no-such-date':
        return { noSuchDate: true };
      default:
        return null;
    }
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
