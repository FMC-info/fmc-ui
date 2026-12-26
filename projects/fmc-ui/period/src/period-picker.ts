import { DOCUMENT } from '@angular/common';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  input,
  LOCALE_ID,
  output,
  signal,
  type OnChanges,
  type SimpleChanges,
} from '@angular/core';
import { ɵFmcPeriodPanel, ɵfmcPickerPopup } from '@fmc/ui/form';
import {
  fmcFitPeriod,
  FmcPeriodMemory,
  fmcYearAllowed,
  type FmcPeriodChoice,
  type FmcPeriodValue,
  type FmcYearLimits,
} from '@fmc/ui/period-memory';
import { FmcSegmented, type FmcSegmentedOption } from '@fmc/ui/segmented';
import { FMC_PERIOD_TEXTS, FMC_TODAY } from '@fmc/ui/texts';
import { FmcFloatingPanel, FmcTip } from '@fmc/ui/tooltip';
import { fmcStepPeriod, samePeriod } from './period-logic';

/** Wait after the last arrow before the period is told: one request for many clicks. */
export const FMC_PERIOD_DEBOUNCE_MS = 300;

const DEFAULT_MODES: readonly FmcPeriodChoice[] = ['month', 'year'];

let nextId = 0;

/**
 * The period picker: the modes, the arrows around the period, which opens the months or the years,
 * and «Today».
 *
 *   <fmc-period-picker remember [value]="period()" (periodChange)="load($event)" />
 *
 * The page gives the value (from `FmcPeriodMemory`): the component reads no storage. With
 * `remember` every choice is also written there. `periodChange` follows the arrows after
 * `FMC_PERIOD_DEBOUNCE_MS`, once, and every other choice at once; never for the period the page
 * already has. A «Reset» of the page calls `discardPending()` and `FmcPeriodMemory.resetTo()`.
 */
@Component({
  selector: 'fmc-period-picker',
  imports: [FmcFloatingPanel, ɵFmcPeriodPanel, FmcSegmented, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'fmc-period',
    role: 'group',
    '[attr.aria-label]': 'label() ?? texts.group',
  },
  template: `
    @if (modeOptions().length > 1) {
      <fmc-segmented
        class="fmc-period-modes"
        [label]="texts.modes"
        [options]="modeOptions()"
        [value]="shown().mode"
        (valueChange)="chooseMode($event)"
      />
    }
    <!-- With «All» there is no period to move -->
    @if (shown().mode !== 'all') {
      <div class="fmc-period-move">
        <!-- Off with aria-disabled: a focused arrow that reaches the limit keeps the focus. DaisyUI
             takes the pointer from such a button, so the box around it has the bubble of the reason
             for the mouse (UI65). The bubbles are below: above they would cover the modes -->
        <span
          class="fmc-period-step"
          [class.fmc-period-off]="!previous()"
          [fmcTip]="previous() ? null : texts.firstReached"
          fmcTipPlacement="below"
          fmcTipSilent
          (mousedown)="holdFocus($event, !previous())"
        >
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-square fmc-period-previous"
            [attr.aria-label]="monthly() ? texts.previousMonth : texts.previousYear"
            [fmcTip]="
              previous()
                ? monthly()
                  ? texts.previousMonthTip
                  : texts.previousYearTip
                : texts.firstReached
            "
            fmcTipPlacement="below"
            [attr.aria-disabled]="previous() ? null : true"
            [attr.aria-describedby]="previous() ? null : uid + '-first'"
            (click)="step(-1)"
          >
            <i class="bi bi-chevron-left" aria-hidden="true"></i>
          </button>
        </span>
        <div #box class="fmc-period-value" (keydown)="popup.keydown($event)">
          <button
            #opener
            type="button"
            class="btn btn-outline btn-sm fmc-period-current"
            aria-haspopup="dialog"
            [attr.aria-expanded]="popup.expanded()"
            [attr.aria-label]="chooseName()"
            [fmcTip]="monthly() ? texts.chooseMonthTip : texts.chooseYearTip"
            fmcTipPlacement="below"
            (mousedown)="$event.preventDefault()"
            (click)="togglePanel(box, opener)"
            (blur)="popup.blur($event, box)"
          >
            <span aria-live="polite">{{ periodText() }}</span>
          </button>
          @if (popup.expanded()) {
            <div
              fmcFloatingPanel
              class="fmc-floating fmc-date-panel fmc-period-panel"
              matchWidth="none"
              [anchor]="box"
              (mousedown)="keepFocus($event)"
              (click)="takeFocus($event)"
              (focusout)="popup.blur($event, box)"
            >
              <fmc-period-panel
                [monthly]="monthly()"
                [titleId]="uid + '-title'"
                [month]="monthValue()"
                [year]="shown().year"
                [today]="currentDay()"
                [years]="years()"
                (pickedMonth)="pickMonth($event)"
                (pickedYear)="pickYear($event)"
              />
            </div>
          }
        </div>
        <span
          class="fmc-period-step"
          [class.fmc-period-off]="!next()"
          [fmcTip]="next() ? null : texts.lastReached"
          fmcTipPlacement="below"
          fmcTipSilent
          (mousedown)="holdFocus($event, !next())"
        >
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-square fmc-period-next"
            [attr.aria-label]="monthly() ? texts.nextMonth : texts.nextYear"
            [fmcTip]="
              next() ? (monthly() ? texts.nextMonthTip : texts.nextYearTip) : texts.lastReached
            "
            fmcTipPlacement="below"
            [attr.aria-disabled]="next() ? null : true"
            [attr.aria-describedby]="next() ? null : uid + '-last'"
            (click)="step(1)"
          >
            <i class="bi bi-chevron-right" aria-hidden="true"></i>
          </button>
        </span>
        <span
          class="fmc-period-step fmc-period-today-step"
          [class.fmc-period-off]="todayOff()"
          [fmcTip]="todayOff() ? texts.todayUnavailable : null"
          fmcTipPlacement="below"
          fmcTipSilent
          (mousedown)="holdFocus($event, todayOff())"
        >
          <button
            type="button"
            class="btn btn-outline btn-sm fmc-period-today"
            [fmcTip]="
              todayOff()
                ? texts.todayUnavailable
                : monthly()
                  ? texts.thisMonthTip
                  : texts.thisYearTip
            "
            fmcTipPlacement="below"
            [attr.aria-disabled]="todayOff() || null"
            [attr.aria-describedby]="todayOff() ? uid + '-today' : null"
            (click)="goToday()"
          >
            {{ texts.today }}
          </button>
        </span>
        @if (!previous()) {
          <span class="sr-only" [id]="uid + '-first'">{{ texts.firstReached }}</span>
        }
        @if (!next()) {
          <span class="sr-only" [id]="uid + '-last'">{{ texts.lastReached }}</span>
        }
        @if (todayOff()) {
          <span class="sr-only" [id]="uid + '-today'">{{ texts.todayUnavailable }}</span>
        }
      </div>
    }
  `,
})
export class FmcPeriodPicker implements OnChanges {
  protected readonly texts = inject(FMC_PERIOD_TEXTS);

  readonly value = input.required<FmcPeriodValue>();
  /** Some of `month`, `year` and `all`; with one alone there are no buttons of the mode. */
  readonly modes = input<readonly FmcPeriodChoice[]>(DEFAULT_MODES);
  /** A year outside them that comes with `value` stays shown and chosen. */
  readonly years = input<FmcYearLimits | null>(null);
  /** Every choice is also written in `FmcPeriodMemory`. */
  readonly remember = input(false, { transform: booleanAttribute });
  /** Name of the group; without, the one of the texts. */
  readonly label = input<string | null | undefined>(null);
  readonly periodChange = output<FmcPeriodValue>();

  private readonly locale = inject(LOCALE_ID);
  private readonly today = inject(FMC_TODAY);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  protected readonly uid = `fmc-period-${nextId++}`;

  /** What the screen shows, at once; `applied` is what the page knows. */
  protected readonly shown = signal<FmcPeriodValue>({ mode: 'month', year: 1000, month: 1 });
  private applied = this.shown();
  private given: FmcPeriodValue | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly popup = ɵfmcPickerPopup({ inactive: signal(false), left: () => undefined });

  protected readonly modeOptions = computed<FmcSegmentedOption<FmcPeriodChoice>[]>(() => {
    const all: FmcSegmentedOption<FmcPeriodChoice>[] = [
      { value: 'month', label: this.texts.month, tip: this.texts.monthTip },
      { value: 'year', label: this.texts.year, tip: this.texts.yearTip },
      { value: 'all', label: this.texts.all, tip: this.texts.allTip },
    ];
    return all.filter((option) => this.modes().includes(option.value));
  });
  protected readonly monthly = computed(() => this.shown().mode === 'month');
  protected readonly previous = computed(() => fmcStepPeriod(this.shown(), -1, this.years()));
  protected readonly next = computed(() => fmcStepPeriod(this.shown(), 1, this.years()));
  protected readonly monthValue = computed(() => {
    const { year, month } = this.shown();
    return `${year}-${String(month).padStart(2, '0')}`;
  });
  // As `Intl` writes it, in lower case where the language does so («dicembre 2026»): not a title
  protected readonly periodText = computed(() => {
    const { mode, year, month } = this.shown();
    if (mode === 'year') return String(year);
    return new Intl.DateTimeFormat(this.locale, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(Date.UTC(year, month - 1, 1));
  });
  protected readonly chooseName = computed(() =>
    this.texts.choose.replace('{period}', this.periodText()),
  );

  constructor() {
    // An arrow not yet told is dropped, never emitted to a page that is going away
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['value'] && !changes['modes']) return;
    const next = fmcFitPeriod(this.value(), this.modes());
    // The page passing again what it had, or what is already shown (a value read from the memory
    // just written), does not undo a choice not yet told
    const repeated = this.given !== null && identical(next, this.given);
    this.given = next;
    if (repeated || identical(next, this.shown())) return;
    this.cancelPending();
    if (next.mode !== this.shown().mode) this.popup.close();
    this.applied = next;
    this.shown.set(next);
  }

  /** Drops a choice of the arrows not yet told (a «Reset» of the page). */
  discardPending(): void {
    if (this.timer === undefined) return;
    this.cancelPending();
    this.shown.set(this.applied);
  }

  // Read from the template at each render: a tab left open past midnight stays right
  protected currentDay(): string {
    return this.today();
  }

  protected todayOff(): boolean {
    return !fmcYearAllowed(this.years(), Number(this.today().slice(0, 4)));
  }

  // A press on a button that is off lands on its box: the focus stays where it is
  protected holdFocus(event: Event, off: boolean): void {
    if (off) event.preventDefault();
  }

  protected step(direction: -1 | 1): void {
    const next = direction < 0 ? this.previous() : this.next();
    if (next) this.choose(next, true);
  }

  protected chooseMode(mode: FmcPeriodChoice): void {
    this.popup.close();
    this.choose({ ...this.shown(), mode });
  }

  protected goToday(): void {
    if (this.todayOff()) return;
    const [year, month] = this.today().split('-').map(Number);
    const value = this.shown();
    this.choose(this.monthly() ? { ...value, year, month } : { ...value, year });
  }

  protected pickMonth(picked: string): void {
    this.popup.close(true);
    const [year, month] = picked.split('-').map(Number);
    this.choose({ ...this.shown(), year, month });
  }

  protected pickYear(year: number): void {
    this.popup.close(true);
    this.choose({ ...this.shown(), year });
  }

  protected togglePanel(box: HTMLElement, button: HTMLElement): void {
    // Safari does not focus a button on click
    button.focus();
    if (this.popup.expanded()) this.popup.close();
    else this.popup.open(box, button);
  }

  // A press on a blank part of the panel must not take the focus from the cell
  protected keepFocus(event: Event): void {
    const target = event.target as Element;
    if (!target.closest('button, td[data-month], td[data-year]')) event.preventDefault();
  }

  // Safari does not focus a clicked button and leaves the focus on the body, out of reach of Esc
  protected takeFocus(event: Event): void {
    const active = this.document.activeElement;
    if (active && active !== this.document.body) return;
    (event.target as Element).closest<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  private choose(next: FmcPeriodValue, later = false): void {
    if (!samePeriod(next, this.shown())) {
      this.shown.set(next);
      this.write(next);
    } else if (this.timer === undefined) {
      return;
    }
    this.cancelPending();
    if (later) this.timer = setTimeout(() => this.tell(), FMC_PERIOD_DEBOUNCE_MS);
    else this.tell();
  }

  private tell(): void {
    this.timer = undefined;
    const next = this.shown();
    if (samePeriod(next, this.applied)) return;
    this.applied = next;
    this.periodChange.emit(next);
  }

  private cancelPending(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  // Asked for only here: without `remember` the storage is never touched
  private write(period: FmcPeriodValue): void {
    if (!this.remember()) return;
    const modes = this.modes();
    this.injector
      .get(FmcPeriodMemory)
      .set(period, { keepMode: !(modes.includes('month') && modes.includes('year')) });
  }
}

const identical = (a: FmcPeriodValue, b: FmcPeriodValue) =>
  a.mode === b.mode && a.year === b.year && a.month === b.month;
