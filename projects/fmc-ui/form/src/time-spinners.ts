import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { FMC_FORM_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';

/** Hour and minute as far as they are known: null is «not given», never zero. */
export interface FmcClockTime {
  hour: number | null;
  minute: number | null;
}

/** The steps of the minutes; any other minute can be written. */
const MINUTE_STEP = 5;

interface Unit {
  key: keyof FmcClockTime;
  label: string;
  increase: string;
  decrease: string;
  increaseTip: string;
  decreaseTip: string;
  max: number;
  step: number;
}

const pad = (value: number | null) => (value == null ? '' : String(value).padStart(2, '0'));

/**
 * Internal: the time of the date field, two «spinbutton» of ARIA APG. Up and down arrows and the two
 * buttons move by one hour or five minutes, going round; Home and End go to the ends; digits can be
 * written. The buttons stay out of the Tab order: the keys do the same.
 */
@Component({
  selector: 'fmc-time-spinners',
  imports: [FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fmc-time-spinners' },
  template: `
    @for (unit of units(); track unit.key) {
      <div class="fmc-spin">
        <label class="fmc-spin-label" [for]="fieldId() + '-' + unit.key">{{ unit.label }}</label>
        <div class="fmc-spin-row">
          <button
            type="button"
            tabindex="-1"
            class="fmc-calendar-nav fmc-spin-button"
            [attr.aria-label]="unit.decrease"
            [fmcTip]="unit.decreaseTip"
            (mousedown)="$event.preventDefault()"
            (click)="step(unit, -1)"
          >
            <i class="bi bi-chevron-down" aria-hidden="true"></i>
          </button>
          <input
            type="text"
            role="spinbutton"
            inputmode="numeric"
            autocomplete="off"
            class="fmc-input fmc-spin-input"
            [class]="'fmc-time-' + unit.key + 's'"
            [id]="fieldId() + '-' + unit.key"
            [value]="shown(unit.key)"
            [attr.aria-valuemin]="0"
            [attr.aria-valuemax]="unit.max"
            [attr.aria-valuenow]="value()[unit.key]"
            (input)="write(unit, $any($event.target))"
            (keydown)="keydown(unit, $event)"
            (focus)="$any($event.target).select()"
          />
          <button
            type="button"
            tabindex="-1"
            class="fmc-calendar-nav fmc-spin-button"
            [attr.aria-label]="unit.increase"
            [fmcTip]="unit.increaseTip"
            (mousedown)="$event.preventDefault()"
            (click)="step(unit, 1)"
          >
            <i class="bi bi-chevron-up" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    }
  `,
})
export class FmcTimeSpinners {
  readonly fieldId = input.required<string>();
  readonly value = input.required<FmcClockTime>();
  readonly changed = output<FmcClockTime>();

  private readonly texts = inject(FMC_FORM_TEXTS);

  protected readonly units = computed<Unit[]>(() => [
    {
      key: 'hour',
      label: this.texts.hours,
      increase: this.texts.increaseHours,
      decrease: this.texts.decreaseHours,
      increaseTip: this.texts.increaseHoursTip,
      decreaseTip: this.texts.decreaseHoursTip,
      max: 23,
      step: 1,
    },
    {
      key: 'minute',
      label: this.texts.minutes,
      increase: this.texts.increaseMinutes,
      decrease: this.texts.decreaseMinutes,
      increaseTip: this.texts.increaseMinutesTip,
      decreaseTip: this.texts.decreaseMinutesTip,
      max: 59,
      step: MINUTE_STEP,
    },
  ]);

  protected shown(key: keyof FmcClockTime): string {
    return pad(this.value()[key]);
  }

  // The last two digits written count: «0» then «7» is 07; a pair too big leaves its second digit
  protected write(unit: Unit, input: HTMLInputElement): void {
    const digits = input.value.replace(/\D/g, '').slice(-2);
    let next = digits ? Number(digits) : null;
    if (next != null && next > unit.max) next = next % 10;
    input.value = pad(next);
    this.emit(unit, next);
  }

  // To the next step up or down (07 goes to 10 or to 05), round from one end to the other
  protected step(unit: Unit, direction: 1 | -1): void {
    const now = this.value()[unit.key];
    // The last step before the end: 23 for the hours, 55 for the minutes
    const top = Math.floor(unit.max / unit.step) * unit.step;
    let next: number;
    if (now == null) next = direction > 0 ? 0 : top;
    else {
      next =
        direction > 0
          ? (Math.floor(now / unit.step) + 1) * unit.step
          : (Math.ceil(now / unit.step) - 1) * unit.step;
      if (next > unit.max) next = 0;
      if (next < 0) next = top;
    }
    this.emit(unit, next);
  }

  protected keydown(unit: Unit, event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case 'ArrowUp':
        this.step(unit, 1);
        break;
      case 'ArrowDown':
        this.step(unit, -1);
        break;
      case 'Home':
        this.emit(unit, 0);
        break;
      case 'End':
        this.emit(unit, unit.max);
        break;
      case 'Enter':
        // Must not send the form around the field
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private emit(unit: Unit, next: number | null): void {
    this.changed.emit({ ...this.value(), [unit.key]: next });
  }
}
