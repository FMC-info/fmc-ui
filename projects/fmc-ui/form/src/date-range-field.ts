import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  effect,
  input,
  untracked,
  viewChild,
  type OnChanges,
  type SimpleChanges,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  ReactiveFormsModule,
  Validators,
  type AbstractControl,
  type ValidationErrors,
  type Validator,
} from '@angular/forms';
import { FmcDateField } from './date-field';
import { fmcLimitError } from './date-text';
import { FmcFieldBase, provideFieldAccessor, provideFieldValidator } from './field-base';
import { FmcFieldMessages } from './field-messages';
import { FmcFieldTip } from './field-tip';

/** Two ends in ISO, as `fmc-date-field` gives them; one may be missing. */
export interface FmcDateRange {
  from: string | null;
  to: string | null;
}

type Side = keyof FmcDateRange;
const SIDES: readonly Side[] = ['from', 'to'];

/** A range with no end at all is no value. */
function rangeOf(value: Partial<FmcDateRange> | null | undefined): FmcDateRange | null {
  const from = value?.from || null;
  const to = value?.to || null;
  return from || to ? { from, to } : null;
}

/**
 * A range of dates, or of dates with their time (`withTime`): a group named by `label` with two
 * `fmc-date-field`, side by side and one under the other where there is no room. The value is
 * `{ from, to }`, or null with both ends empty. A range open on one side is valid unless it is
 * required.
 *
 * Errors of the control: `required` (one message for the two ends) and `dateRange` (the start after
 * the end) are said by the group; `from` and `to` hold the errors of an end (a half written text,
 * a date outside `min` and `max`), which that end says under itself.
 *
 * The days before the start stay open in the calendar of the end: off, they would stop who is
 * moving the whole period from the end; the error says what is wrong.
 */
@Component({
  selector: 'fmc-date-range-field',
  imports: [ReactiveFormsModule, FmcDateField, FmcFieldTip, FmcFieldMessages],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideFieldAccessor(() => FmcDateRangeField),
    provideFieldValidator(() => FmcDateRangeField),
  ],
  host: { class: 'fmc-field', '[class.fmc-field-invalid]': '!!fieldError()' },
  template: `
    <fieldset
      class="fmc-date-range"
      [attr.aria-labelledby]="labelId()"
      [attr.aria-describedby]="describedBy()"
      (focusout)="leaveRange($event)"
    >
      <legend
        class="fmc-field-label fmc-field-label-row"
        [class.fmc-field-label-hidden]="labelHidden()"
      >
        <span [id]="labelId()">{{ label() }}</span>
        @if (required()) {
          <span class="fmc-field-required" aria-hidden="true">*</span>
        }
        @if (tipText(); as text) {
          <fmc-field-tip [tipId]="tipId()" [text]="text" [buttonLabel]="tipLabel()" />
        }
      </legend>
      <div class="fmc-date-range-ends" [class.fmc-date-range-time]="withTime()">
        <fmc-date-field
          #fromField
          data-fmc-range="from"
          [fieldId]="fieldId() + '-from'"
          [label]="fromLabel() ?? texts.rangeFrom"
          [name]="name() ? name() + '-from' : null"
          [markRequired]="required()"
          [markInvalid]="faulty('from')"
          [readonly]="readonly()"
          [withTime]="withTime()"
          [min]="min()"
          [max]="max()"
          [formControl]="controls.from"
          (ngModelChange)="pick('from', $event)"
        />
        <fmc-date-field
          #toField
          data-fmc-range="to"
          [fieldId]="fieldId() + '-to'"
          [label]="toLabel() ?? texts.rangeTo"
          [name]="name() ? name() + '-to' : null"
          [markRequired]="required()"
          [markInvalid]="faulty('to')"
          [readonly]="readonly()"
          [withTime]="withTime()"
          [min]="min()"
          [max]="max()"
          [formControl]="controls.to"
          (ngModelChange)="pick('to', $event)"
        />
      </div>
    </fieldset>
    @if (helpBelow(); as text) {
      <p class="fmc-field-help" [id]="helpId()">{{ text }}</p>
    }
    <fmc-field-messages
      [error]="fieldError()"
      [errorId]="errorId()"
      [announce]="errorAnnounced()"
    />
  `,
})
export class FmcDateRangeField extends FmcFieldBase<FmcDateRange> implements Validator, OnChanges {
  readonly withTime = input(false, { transform: booleanAttribute });
  /** Limits of both ends, as those of `fmc-date-field`. */
  readonly min = input<string | null | undefined>(null);
  readonly max = input<string | null | undefined>(null);
  /** Labels of the two ends, in place of `rangeFrom` and `rangeTo` of FMC_FORM_TEXTS. */
  readonly fromLabel = input<string | null | undefined>(null);
  readonly toLabel = input<string | null | undefined>(null);

  protected readonly controls: Record<Side, FormControl<string | null>> = {
    from: new FormControl<string | null>(null),
    to: new FormControl<string | null>(null),
  };
  private readonly fromField = viewChild<FmcDateField>('fromField');
  private readonly toField = viewChild<FmcDateField>('toField');
  /** Something is written in an end that is not a value yet. */
  readonly halfWritten = computed(
    () => !!this.fromField()?.halfWritten() || !!this.toField()?.halfWritten(),
  );

  /** The range is writing in its ends: what they say back is not news. */
  private writing = false;
  /** Why each end has no value, last told to the form. */
  private told: Record<Side, string> = { from: 'null', to: 'null' };

  constructor() {
    super();
    // Submitted (markAllAsTouched): the ends say their errors too
    effect(() => {
      if (!this.controlTouched()) return;
      untracked(() => SIDES.forEach((side) => this.controls[side].markAsTouched()));
    });
    for (const side of SIDES) {
      this.controls[side].statusChanges
        .pipe(takeUntilDestroyed())
        .subscribe(() => this.endChecked(side));
    }
  }

  // The limits are of the range too, not only of its ends
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['min'] || changes['max']) this.revalidate();
  }

  override writeValue(value: FmcDateRange | null): void {
    const range = rangeOf(value);
    super.writeValue(range);
    this.quietly(() => {
      for (const side of SIDES) {
        this.controls[side].setValue(range?.[side] ?? null);
        if (!this.controlTouched()) this.controls[side].markAsUntouched();
      }
    });
  }

  override setDisabledState(disabled: boolean): void {
    super.setDisabledState(disabled);
    this.quietly(() => {
      for (const side of SIDES) {
        if (disabled) this.controls[side].disable();
        else this.controls[side].enable();
      }
    });
  }

  validate(control: AbstractControl): ValidationErrors | null {
    const range = rangeOf(control.value);
    const min = this.min() ?? null;
    const max = this.max() ?? null;
    const errors: ValidationErrors = {};
    for (const side of SIDES) {
      const wrong = this.field(side)?.textError() ?? fmcLimitError(range?.[side] ?? null, min, max);
      if (wrong) errors[side] = wrong;
    }
    const required = this.required() || control.hasValidator(Validators.required);
    if (required && SIDES.some((side) => !range?.[side] && !errors[side]))
      errors['required'] = true;
    if (range?.from && range.to && range.from > range.to) errors['dateRange'] = true;
    return Object.keys(errors).length ? errors : null;
  }

  discardHalfWritten(): void {
    if (!this.halfWritten()) return;
    this.quietly(() => SIDES.forEach((side) => this.field(side)?.discardHalfWritten()));
    this.revalidate();
  }

  protected override requiredText(): string {
    return this.texts.requiredRange;
  }

  protected override ownErrors(): Record<string, string> {
    return { dateRange: this.texts.dateRange };
  }

  protected pick(side: Side, value: string | null): void {
    this.told[side] = this.why(side);
    const now = this.value() ?? { from: null, to: null };
    this.updateValue(rangeOf({ ...now, [side]: value }));
  }

  /** An end at fault in the error the group says: both for the order, the missing one otherwise. */
  protected faulty(side: Side): boolean {
    if (!this.fieldError()) return false;
    const range = this.value();
    // The message of the page (`error`) is about the range as a whole
    if (this.givenError() !== null || (range?.from && range.to)) return true;
    return !range?.[side];
  }

  // Left only when the focus leaves both ends, calendars included
  protected leaveRange(event: FocusEvent): void {
    // Safari does not focus a clicked button: a focus gone nowhere with a panel open is not a leave
    if (!event.relatedTarget && SIDES.some((side) => this.field(side)?.panelOpen())) return;
    this.leaveGroup(event);
  }

  private field(side: Side): FmcDateField | undefined {
    return side === 'from' ? this.fromField() : this.toField();
  }

  private why(side: Side): string {
    return JSON.stringify(this.field(side)?.textError() ?? null);
  }

  /**
   * An end checked itself again. With a new value `ngModelChange` follows; with the same one but
   * another reason (a text now half written, or emptied) the form is told here, so that who listens
   * to the value hears of it too.
   */
  private endChecked(side: Side): void {
    if (this.writing) return;
    if ((this.value()?.[side] ?? null) !== (this.controls[side].value ?? null)) return;
    const why = this.why(side);
    if (why === this.told[side]) return;
    this.told[side] = why;
    this.updateValue(this.value());
  }

  private quietly(change: () => void): void {
    this.writing = true;
    change();
    this.writing = false;
    this.told = { from: 'null', to: 'null' };
  }
}
