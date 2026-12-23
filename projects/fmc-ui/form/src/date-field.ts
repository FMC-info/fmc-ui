import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
  isDevMode,
  signal,
  type OnChanges,
  type SimpleChanges,
} from '@angular/core';
import {
  FormControl,
  ReactiveFormsModule,
  type AbstractControl,
  type ValidationErrors,
  type Validator,
} from '@angular/forms';
import { FmcFloatingPanel, FmcTip } from '@fmc/ui/tooltip';
import { FmcCalendar } from './calendar';
import { fmcMonthRange, monthNames, yearRange, type FmcYearSpan } from './date-parts';
import {
  fmcDatePattern,
  fmcDayPart,
  fmcFullDate,
  fmcLimitError,
  fmcMonthPart,
  fmcMonthTitle,
  fmcReadDate,
  fmcReadDateTime,
  fmcReadMonth,
  fmcWriteDate,
  fmcWriteDateTime,
  fmcWriteMonth,
  type FmcDateTimeText,
} from './date-text';
import { FmcFieldBase, provideFieldAccessor, provideFieldValidator } from './field-base';
import { FmcFieldFrame } from './field-frame';
import { FmcMonthGrid } from './month-grid';
import { fmcPickerPopup } from './picker-popup';
import { FmcSelectField, type FmcOption } from './select-field';
import { FmcTimeSpinners, type FmcClockTime } from './time-spinners';
import { FMC_TODAY } from './today';

/**
 * - `date` (default): "YYYY-MM-DD", testo nel formato della lingua e calendario (U31); con
 *   `withTime` "YYYY-MM-DDTHH:mm" (senza fuso: lo aggiunge chi invia), testo «data hh:mm» e, nel
 *   pannello, ore e minuti sotto il calendario.
 * - `year`: l'anno, come numero.
 * - `year-month`: "YYYY-MM", un testo «mm/aaaa» e il pannello dei dodici mesi (U35), non `input
 *   type=month`, che Firefox e Safari mostrano come testo libero.
 * - `month`: il mese, come numero da 1 a 12.
 */
export type FmcDateMode = 'date' | 'year' | 'year-month' | 'month';

/** Years before and after this one in `year-month`, when `years` is not given. */
const MONTH_YEARS: FmcYearSpan = { before: 2, after: 2 };
const NO_TIME: FmcClockTime = { hour: null, minute: null };

const pad = (n: number) => String(n).padStart(2, '0');

// A date and time that says its zone: `…Z`, `…+02:00`
const ZONED = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?\s*(Z|[+-]\d{2}(:?\d{2})?)$/i;

/**
 * Data in quattro modi (FmcDateMode). `year` e `month` sono la select del pacchetto, con i mesi
 * dalla lingua della pagina (`Intl`, iniziale maiuscola) e gli anni da `min` e `max` (dai
 * metadati), altrimenti quest'anno −10…+10, dal più recente.
 *
 * The other two, and the date with time, are one text field: the value is there only while the text
 * is whole (date-text.ts), else null with an error of its own; a good text is rewritten in the
 * format on leaving. The button of the panel is inside the field; ArrowDown in the input opens it
 * too. A time is never made up: a day without one is incomplete.
 *
 * In `year-month` the months that can be taken go from `years` around today, `min` and `max`
 * winning; a value written by the form stays valid also outside them, until it is changed.
 */
@Component({
  selector: 'fmc-date-field',
  imports: [
    ReactiveFormsModule,
    FmcFieldFrame,
    FmcFloatingPanel,
    FmcSelectField,
    FmcCalendar,
    FmcMonthGrid,
    FmcTimeSpinners,
    FmcTip,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcDateField), provideFieldValidator(() => FmcDateField)],
  template: `
    @if (selectMode()) {
      <!-- The select of the package, with the frame, the ids and the errors of this field -->
      <fmc-select-field
        [fieldId]="fieldId()"
        [label]="label()"
        [labelHidden]="labelHidden()"
        [required]="required()"
        [readonly]="readonly()"
        [help]="help()"
        [tooltip]="tooltip()"
        [error]="fieldError()"
        [name]="name()"
        [options]="choices()"
        [formControl]="choice"
        (ngModelChange)="updateValue($event)"
        (focusout)="leaveGroup($event)"
      />
    } @else {
      <fmc-field-frame
        [fieldId]="fieldId()"
        [label]="label()"
        [labelHidden]="labelHidden()"
        [required]="asRequired()"
        [help]="helpBelow()"
        [error]="fieldError()"
        [helpId]="helpId()"
        [errorId]="errorId()"
        [tooltip]="tipText()"
        [tipId]="tipId()"
        [tipLabel]="tipLabel()"
      >
        <div #box class="fmc-date" (keydown)="popup.keydown($event)">
          <input
            #control
            type="text"
            class="fmc-input fmc-date-input"
            inputmode="numeric"
            [id]="fieldId()"
            [attr.autocomplete]="autocomplete() ?? 'off'"
            [attr.placeholder]="placeholder() ?? formatHint()"
            [value]="typed()"
            [disabled]="isDisabled()"
            [readOnly]="readonly()"
            [required]="asRequired()"
            [attr.aria-required]="asRequired() || null"
            [attr.aria-invalid]="fieldError() || markInvalid() ? true : null"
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
              [fmcTip]="format() === 'month' ? texts.monthPanelTip : texts.calendarTip"
              (mousedown)="$event.preventDefault()"
              (click)="togglePanel(box, opener)"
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
              (click)="takeFocus($event)"
            >
              @defer (on immediate) {
                @if (format() === 'month') {
                  <fmc-month-grid
                    [heading]="panelName()"
                    [titleId]="fieldId() + '-calendar-title'"
                    [value]="chosenMonth()"
                    [today]="today().slice(0, 7)"
                    [min]="monthRange().min"
                    [max]="monthRange().max"
                    [kept]="savedMonth()"
                    [clearable]="filled()"
                    (picked)="pickMonth($event)"
                    (cleared)="clear()"
                    (focusout)="popup.blur($event, box)"
                  />
                } @else {
                  <fmc-calendar
                    [heading]="panelName()"
                    [titleId]="fieldId() + '-calendar-title'"
                    [value]="chosenDay()"
                    [today]="today()"
                    [min]="minDay()"
                    [max]="maxDay()"
                    [clearable]="filled()"
                    [doneButton]="format() === 'datetime'"
                    (picked)="pickDay($event, box)"
                    (cleared)="clear()"
                    (done)="popup.close(true)"
                    (focusout)="popup.blur($event, box)"
                  >
                    @if (format() === 'datetime') {
                      <fmc-time-spinners
                        [fieldId]="fieldId() + '-time'"
                        [value]="time()"
                        (changed)="setTime($event)"
                      />
                    }
                  </fmc-calendar>
                }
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
      </fmc-field-frame>
    }
  `,
})
export class FmcDateField extends FmcFieldBase<string | number> implements Validator, OnChanges {
  readonly mode = input<FmcDateMode>('date');
  readonly withTime = input(false, { transform: booleanAttribute });
  /** Data minima, o anno minimo nei modi a select ("2020", "2020-01-01" o 2020). */
  readonly min = input<string | number | null | undefined>(null);
  readonly max = input<string | number | null | undefined>(null);
  /** Years around this one in `year-month` (default 2 and 2) and `year` (10 and 10). */
  readonly years = input<FmcYearSpan | null | undefined>(null);
  // The two ends of a range: asterisk and aria-required with no validator of Angular, and the look
  // of an error that the range says, with no message here
  readonly markRequired = input(false, { transform: booleanAttribute });
  readonly markInvalid = input(false, { transform: booleanAttribute });

  protected readonly selectMode = computed(() => this.mode() === 'year' || this.mode() === 'month');
  protected readonly format = computed(() =>
    this.mode() === 'year-month' ? 'month' : this.withTime() ? 'datetime' : 'date',
  );
  protected readonly asRequired = computed(() => this.required() || this.markRequired());
  private readonly todayOf = inject(FMC_TODAY);
  private readonly document = inject(DOCUMENT);
  /** Read when the panel opens. */
  protected readonly today = signal('');

  // `year` and `month`: the value of the select inside
  protected readonly choice = new FormControl<number | null>(null);
  protected readonly choices = computed<FmcOption<number>[]>(() => {
    if (this.mode() === 'month') {
      return monthNames(this.locale).map((label, index) => ({ value: index + 1, label }));
    }
    const now = new Date(Number(this.todayOf().slice(0, 4)), 5, 1);
    const years = yearRange(this.min(), this.max(), now, this.years() ?? undefined);
    // Un valore già salvato fuori dall'intervallo resta scelto e visibile
    const chosen = this.value() == null ? null : Number(this.value());
    const all =
      chosen == null || years.includes(chosen) ? years : [...years, chosen].sort((a, b) => b - a);
    return all.map((year) => ({ value: year, label: String(year) }));
  });

  // The text field and its panel
  private readonly pattern = fmcDatePattern(this.locale);
  protected readonly typed = signal('');
  /** A time given in the panel before the day, or minutes before the hour. */
  private readonly pending = signal<FmcClockTime>(NO_TIME);
  /** What the form wrote. */
  private readonly saved = signal<unknown>(null);
  protected readonly savedMonth = computed(() => fmcMonthPart(this.saved()));
  private readonly read = computed<FmcDateTimeText>(() => {
    const read =
      this.format() === 'month'
        ? fmcReadMonth
        : this.format() === 'datetime'
          ? fmcReadDateTime
          : fmcReadDate;
    return read(this.typed(), this.pattern);
  });

  protected readonly inactive = computed(() => this.isDisabled() || this.readonly());
  protected readonly popup = fmcPickerPopup({
    inactive: this.inactive,
    left: () => {
      this.rewrite();
      this.leave();
    },
  });
  /** The panel is open: the focus may be nowhere for a moment (Safari). */
  readonly panelOpen = computed(() => this.popup.expanded());
  /** Something is written that is not a value yet. */
  readonly halfWritten = computed(() => {
    const kind = this.read().kind;
    return !this.selectMode() && kind !== 'empty' && kind !== 'valid' && this.value() == null;
  });

  protected readonly chosenDay = computed(() => {
    const read = this.read();
    if (read.kind === 'valid') return fmcDayPart(read.iso);
    return 'day' in read ? read.day : null;
  });
  protected readonly chosenMonth = computed(() => {
    const read = this.read();
    return read.kind === 'valid' ? read.iso : null;
  });
  protected readonly time = computed<FmcClockTime>(() => {
    const read = this.read();
    if (this.format() !== 'datetime' || read.kind !== 'valid') return this.pending();
    const [hour, minute] = read.iso.slice(11).split(':').map(Number);
    return { hour, minute };
  });
  protected readonly minDay = computed(() => fmcDayPart(this.min()));
  protected readonly maxDay = computed(() => fmcDayPart(this.max()));
  protected readonly monthRange = computed(() => this.rangeOfMonths(this.today()));
  protected readonly filled = computed(() => !!this.typed() || this.value() != null);
  protected readonly formatHint = computed(() => {
    const names = {
      day: this.texts.dayPlaceholder,
      month: this.texts.monthPlaceholder,
      year: this.texts.yearPlaceholder,
    };
    const month = this.format() === 'month';
    const date = this.pattern.order
      .filter((part) => !month || part !== 'day')
      .map((part) => names[part])
      .join(this.pattern.separator);
    return this.format() === 'datetime' ? `${date} ${this.texts.timePlaceholder}` : date;
  });
  protected readonly buttonLabel = computed(() => {
    const month = this.format() === 'month';
    const chosen = month ? this.chosenMonth() : this.chosenDay();
    let text = month ? this.texts.chooseMonth : this.texts.chooseDate;
    if (chosen) {
      const words = month
        ? fmcMonthTitle(this.locale, `${chosen}-01`)
        : fmcFullDate(this.locale, chosen);
      text = (month ? this.texts.changeMonth : this.texts.changeDate).replace('{date}', words);
    }
    return text.replace('{label}', this.label());
  });
  protected readonly panelName = computed(() =>
    this.texts.calendarLabel.replace('{label}', this.label()),
  );

  // New limits, same value: the form has to check again
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['min'] || changes['max'] || changes['years']) this.revalidate();
  }

  override writeValue(value: string | number | null): void {
    super.writeValue(value);
    if (isDevMode() && this.zoned(value)) {
      console.warn(
        `fmc-date-field: "${value}" has a time zone, the field stays empty. Write it as ` +
          'YYYY-MM-DDTHH:mm in the local time.',
      );
    }
    this.saved.set(value);
    this.pending.set(NO_TIME);
    if (this.selectMode()) {
      this.typed.set('');
      this.choice.setValue(value == null || value === '' ? null : Number(value));
    } else {
      this.typed.set(this.write(value));
    }
  }

  override setDisabledState(disabled: boolean): void {
    super.setDisabledState(disabled);
    if (disabled) this.choice.disable();
    else this.choice.enable();
  }

  /**
   * Testo scritto a metà (il form riceve null) e valore fuori dai limiti: il pannello li blocca,
   * la tastiera no. Nei modi a select gli anni sono già limitati.
   */
  validate(control: AbstractControl): ValidationErrors | null {
    if (this.selectMode()) return null;
    return this.textError() ?? this.limitError(control.value);
  }

  /** Why the text is not a value, as an error of the control; null when it is one, or empty. */
  textError(): ValidationErrors | null {
    switch (this.read().kind) {
      case 'incomplete':
      case 'no-time':
        return { incomplete: true };
      case 'short-year':
        return { shortYear: true };
      case 'no-such-date':
        return { noSuchDate: true };
      case 'no-such-time':
        return { noSuchTime: true };
      default:
        return null;
    }
  }

  /** Empties a half written text that no new value would replace (a filter already empty). */
  discardHalfWritten(): void {
    if (!this.halfWritten()) return;
    this.pending.set(NO_TIME);
    this.showText('');
    this.revalidate();
  }

  protected override incompleteText(): string {
    return this.read().kind === 'no-time' ? this.texts.missingTime : this.texts.incompleteDate;
  }

  protected override ownErrors(): Record<string, string> {
    return {
      shortYear: this.texts.shortYearDate,
      noSuchDate: this.texts.noSuchDate,
      noSuchTime: this.texts.noSuchTime,
    };
  }

  protected override writeControl(element: HTMLElement, value: string | number | null): void {
    (element as HTMLInputElement).value = this.write(value);
  }

  protected typeText(text: string): void {
    this.pending.set(NO_TIME);
    this.commit(text);
  }

  /** A good text takes the format of the language; a wrong one stays, to be corrected. */
  protected rewrite(): void {
    const read = this.read();
    if (read.kind === 'valid') this.showText(this.write(read.iso));
    else if (read.kind === 'empty') this.showText('');
  }

  protected inputKeydown(event: KeyboardEvent, box: HTMLElement): void {
    if (event.key !== 'ArrowDown' || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (this.inactive()) return;
    event.preventDefault();
    if (this.popup.expanded()) box.querySelector<HTMLElement>('td[tabindex="0"]')?.focus();
    else this.openPanel(box, event.target as HTMLElement);
  }

  protected togglePanel(box: HTMLElement, button: HTMLElement): void {
    // Safari does not focus a button on click
    button.focus();
    if (this.popup.expanded()) this.popup.close();
    else this.openPanel(box, button);
  }

  // A press on a blank part of the panel must not take the focus from the day
  protected keepFocus(event: Event): void {
    const target = event.target as Element;
    if (!target.closest('button, input, label, td[data-date], td[data-month]')) {
      event.preventDefault();
    }
  }

  // Safari does not focus a clicked button and leaves the focus on the body, out of reach of Esc.
  // After the handler of the button: one that closes the panel has already moved the focus
  protected takeFocus(event: Event): void {
    const active = this.document.activeElement;
    if (active && active !== this.document.body) return;
    (event.target as Element).closest<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  // With a time the panel stays: the day is half of the value, and the hours are next
  protected pickDay(day: string, box: HTMLElement): void {
    if (this.format() === 'datetime') {
      this.commitShown(this.dayAndTime(day, this.time()));
      box.querySelector<HTMLElement>('.fmc-time-hours')?.focus();
      return;
    }
    this.choose(this.chosenDay(), day);
  }

  protected pickMonth(month: string): void {
    this.choose(this.chosenMonth(), month);
  }

  // Giving the hour sets the minutes to 00; minutes alone give no time
  protected setTime(next: FmcClockTime): void {
    const time = next.hour == null ? next : { hour: next.hour, minute: next.minute ?? 0 };
    const day = this.chosenDay();
    this.pending.set(time);
    if (day) this.commitShown(this.dayAndTime(day, time));
  }

  protected clear(): void {
    this.popup.close(true);
    this.pending.set(NO_TIME);
    this.showText('');
    if (this.value() != null) this.updateValue(null);
    else this.revalidate();
  }

  private choose(before: string | null, next: string): void {
    this.popup.close(true);
    this.showText(this.write(next));
    if (next !== before) this.updateValue(next);
    else this.revalidate();
  }

  private openPanel(box: HTMLElement, opener: HTMLElement): void {
    this.today.set(this.todayOf());
    this.popup.open(box, opener);
  }

  private write(value: unknown): string {
    const text = typeof value === 'string' ? value : null;
    switch (this.format()) {
      case 'month':
        return fmcWriteMonth(text, this.pattern);
      case 'datetime':
        // The hour of another zone read as local would be wrong: empty, as the native field
        return this.zoned(text) ? '' : fmcWriteDateTime(text, this.pattern);
      default:
        return fmcWriteDate(text, this.pattern);
    }
  }

  private zoned(value: unknown): boolean {
    return this.format() === 'datetime' && typeof value === 'string' && ZONED.test(value);
  }

  private dayAndTime(day: string, time: FmcClockTime): string {
    const date = fmcWriteDate(day, this.pattern);
    return time.hour == null ? date : `${date} ${pad(time.hour)}:${pad(time.minute ?? 0)}`;
  }

  /** The text is now this: the form hears of a new value, or of a new reason to have none. */
  private commit(text: string): void {
    const before = this.read().kind;
    this.typed.set(text);
    const now = this.read();
    const iso = now.kind === 'valid' ? now.iso : null;
    if (iso !== this.value()) this.updateValue(iso);
    else if (now.kind !== before) this.revalidate();
  }

  private commitShown(text: string): void {
    this.showInInput(text);
    this.commit(text);
  }

  private showText(text: string): void {
    this.typed.set(text);
    this.showInInput(text);
  }

  private showInInput(text: string): void {
    const input = this.controlElement() as HTMLInputElement | undefined;
    if (input) input.value = text;
  }

  private rangeOfMonths(today: string): { min: string; max: string } {
    const year = Number((today || this.todayOf()).slice(0, 4));
    return fmcMonthRange(this.min(), this.max(), this.years() ?? MONTH_YEARS, year);
  }

  private limitError(value: unknown): ValidationErrors | null {
    const text = typeof value === 'string' && value && !this.zoned(value) ? value : null;
    if (this.format() !== 'month') {
      const min = this.min() == null ? null : String(this.min());
      const max = this.max() == null ? null : String(this.max());
      return fmcLimitError(text, min, max);
    }
    // A value saved long ago stays good until it is changed
    if (text === this.saved()) return null;
    const range = this.rangeOfMonths('');
    return fmcLimitError(text, range.min, range.max);
  }
}
