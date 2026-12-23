import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import type { ValidationErrors, Validator } from '@angular/forms';
import {
  FmcFieldBase,
  FmcFieldTip,
  provideFieldAccessor,
  provideFieldValidator,
} from '@fmc/ui/form';
import { FMC_OPENING_HOURS_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { fmcHoursFormat } from './hours-format';
import {
  FMC_DEFAULT_INTERVAL,
  FMC_WEEKDAYS,
  copyDay,
  copyPreset,
  crossesMidnight,
  isDayOpen,
  normalizeServerErrors,
  normalizeWeek,
  validateWeek,
  weekdayName,
  type FmcDayHours,
  type FmcDayServerErrors,
  type FmcHoursError,
  type FmcHoursInterval,
  type FmcHoursServerErrors,
  type FmcWeekday,
  type FmcWeeklyHours,
} from './hours-logic';

interface IntervalView {
  index: number;
  opens: string;
  closes: string;
  nextDay: boolean;
  errors: string[];
  errorId: string | null;
  opensId: string;
  closesId: string;
  opensLabel: string;
  closesLabel: string;
  removeLabel: string;
}

interface DayView {
  key: FmcWeekday;
  name: string;
  open: boolean;
  allDay: boolean;
  intervals: IntervalView[];
  errors: string[];
  errorId: string | null;
  legendId: string;
  switchId: string;
  copyButtonId: string;
  addLabel: string;
  copyLabel: string;
  copyOpen: boolean;
  copyTitle: string;
  summary: string[];
}

/**
 * Orari di apertura settimanali (come nelle schede di Google Business): per ogni giorno un
 * interruttore aperto/chiuso, «Aperto 24 ore» e uno o più intervalli con due campi ora, più
 * «Copia su altri giorni». Il valore è `{ monday: { all_day, intervals: [{ opens, closes }] }, … }`
 * con sempre i sette giorni (logica e controlli in `hours-logic.ts`). Il campo emette il valore a
 * ogni modifica, anche incompleto, e il controllo resta non valido (`openingHours`) finché c'è un
 * errore locale, o un errore del server (`openingHoursServer`) sul giorno non ancora toccato.
 *
 * `serverErrors`: per giorno una lista di testi o un oggetto indice → lista (indice da 0); si
 * mostrano sul giorno e sull'intervallo giusto e spariscono quando l'utente modifica quel giorno.
 * In sola lettura il campo è un elenco dei giorni con i loro orari. Nomi dei giorni da `Intl` con
 * `LOCALE_ID`; testi propri da `FMC_OPENING_HOURS_TEXTS`. Richiede anche `form.css` (errori, casella).
 * Il focus segue le azioni (nuovo intervallo → il suo campo apertura; intervallo tolto → il vicino;
 * copia → pulsante «Copia»), ogni esito è annunciato in una sola regione `aria-live`.
 */
@Component({
  selector: 'fmc-opening-hours-field',
  imports: [FmcFieldTip, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideFieldAccessor(() => FmcOpeningHoursField),
    provideFieldValidator(() => FmcOpeningHoursField),
  ],
  host: { class: 'fmc-field fmc-hours-host', '[class.fmc-field-invalid]': 'inError()' },
  template: `
    <fieldset
      class="fmc-hours"
      [attr.aria-labelledby]="labelId()"
      [attr.aria-describedby]="describedBy()"
      (focusout)="leaveGroup($event)"
    >
      <legend class="fmc-field-label fmc-field-label-row">
        <!-- Il nome del gruppo è solo questo testo: il pallino «?» accanto non ne fa parte -->
        <span [id]="labelId()"
          >{{ label() }}
          @if (required()) {
            <span class="fmc-field-required">*</span>
          }
        </span>
        @if (tipText(); as text) {
          <fmc-field-tip [tipId]="tipId()" [text]="text" [buttonLabel]="tipLabel()" />
        }
      </legend>

      @if (readonly()) {
        <dl class="fmc-hours-list">
          @for (day of view(); track day.key) {
            <div class="fmc-hours-list-row">
              <dt>{{ day.name }}</dt>
              <dd>{{ day.summary.join(', ') }}</dd>
            </div>
          }
        </dl>
      } @else {
        @for (day of view(); track day.key) {
          <fieldset class="fmc-hours-day" [attr.aria-describedby]="day.errorId">
            <legend class="fmc-hours-day-name" [id]="day.legendId">{{ day.name }}</legend>
            <div class="fmc-hours-day-body">
              <div class="fmc-hours-day-head">
                <button
                  type="button"
                  role="switch"
                  class="fmc-hours-switch"
                  [id]="day.switchId"
                  [attr.aria-checked]="day.open"
                  [attr.aria-labelledby]="day.legendId"
                  [disabled]="isDisabled()"
                  (click)="toggleOpen(day.key)"
                >
                  <span class="fmc-hours-switch-track" aria-hidden="true">
                    <span class="fmc-hours-switch-thumb"></span>
                  </span>
                  <!-- Il nome è il giorno e non cambia; lo stato lo dice aria-checked, il testo
                       visibile (stessa fonte, day.open) è solo per chi vede -->
                  <span aria-hidden="true">{{
                    day.open ? hoursTexts.open : hoursTexts.closed
                  }}</span>
                </button>
                @if (day.open) {
                  <label class="fmc-hours-all-day">
                    <input
                      type="checkbox"
                      class="fmc-checkbox"
                      [checked]="day.allDay"
                      [disabled]="isDisabled()"
                      (change)="toggleAllDay(day.key)"
                    />
                    <span>{{ hoursTexts.open24 }}</span>
                  </label>
                }
              </div>

              @if (day.open && !day.allDay) {
                <ul class="fmc-hours-intervals">
                  @for (iv of day.intervals; track iv.index) {
                    <li class="fmc-hours-interval">
                      <div class="fmc-hours-times">
                        <input
                          type="time"
                          step="300"
                          class="fmc-input fmc-hours-time"
                          [id]="iv.opensId"
                          [value]="iv.opens"
                          [disabled]="isDisabled()"
                          [attr.aria-label]="iv.opensLabel"
                          [attr.aria-invalid]="iv.errors.length ? true : null"
                          [attr.aria-describedby]="iv.errorId"
                          (input)="onTime($event, day.key, iv.index, 'opens')"
                          (change)="onTime($event, day.key, iv.index, 'opens')"
                          (blur)="onTimeBlur($event, day.key, iv.index, 'opens')"
                        />
                        <span class="fmc-hours-dash" aria-hidden="true">–</span>
                        <input
                          type="time"
                          step="300"
                          class="fmc-input fmc-hours-time"
                          [id]="iv.closesId"
                          [value]="iv.closes"
                          [disabled]="isDisabled()"
                          [attr.aria-label]="iv.closesLabel"
                          [attr.aria-invalid]="iv.errors.length ? true : null"
                          [attr.aria-describedby]="iv.errorId"
                          (input)="onTime($event, day.key, iv.index, 'closes')"
                          (change)="onTime($event, day.key, iv.index, 'closes')"
                          (blur)="onTimeBlur($event, day.key, iv.index, 'closes')"
                        />
                        @if (iv.nextDay) {
                          <span class="fmc-hours-note">{{ hoursTexts.nextDay }}</span>
                        }
                        <button
                          type="button"
                          class="fmc-hours-remove"
                          [attr.aria-label]="iv.removeLabel"
                          [fmcTip]="hoursTexts.removeIntervalTip"
                          [disabled]="isDisabled()"
                          (click)="removeInterval(day.key, iv.index)"
                        >
                          <i class="bi bi-x-lg" aria-hidden="true"></i>
                        </button>
                      </div>
                      @if (iv.errors.length) {
                        <div class="fmc-hours-errors" [id]="iv.errorId">
                          @for (message of iv.errors; track $index) {
                            <p class="fmc-field-error">
                              <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
                              <span>{{ message }}</span>
                            </p>
                          }
                        </div>
                      }
                    </li>
                  }
                </ul>
              }

              @if (day.errors.length) {
                <div class="fmc-hours-errors" [id]="day.errorId">
                  @for (message of day.errors; track $index) {
                    <p class="fmc-field-error">
                      <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
                      <span>{{ message }}</span>
                    </p>
                  }
                </div>
              }

              @if (day.open) {
                <div class="fmc-hours-actions">
                  @if (!day.allDay) {
                    <button
                      type="button"
                      class="fmc-hours-action"
                      [attr.aria-label]="day.addLabel"
                      [fmcTip]="hoursTexts.addIntervalTip"
                      [disabled]="isDisabled()"
                      (click)="addInterval(day.key)"
                    >
                      <i class="bi bi-plus-lg" aria-hidden="true"></i>
                      <span>{{ hoursTexts.addInterval }}</span>
                    </button>
                  }
                  @if (allowCopy()) {
                    <button
                      type="button"
                      class="fmc-hours-action fmc-hours-copy-trigger"
                      [id]="day.copyButtonId"
                      [attr.aria-label]="day.copyLabel"
                      [attr.aria-expanded]="day.copyOpen"
                      [fmcTip]="hoursTexts.copyTip"
                      [disabled]="isDisabled()"
                      (click)="openCopy(day.key)"
                    >
                      <i class="bi bi-files" aria-hidden="true"></i>
                      <span>{{ hoursTexts.copy }}</span>
                    </button>
                  }
                </div>
              }

              @if (day.copyOpen) {
                <fieldset class="fmc-hours-copy" (keydown.escape)="closeCopy($event)">
                  <legend class="fmc-hours-copy-title">{{ day.copyTitle }}</legend>
                  <div class="fmc-hours-copy-presets">
                    <button
                      type="button"
                      class="fmc-hours-link"
                      [fmcTip]="hoursTexts.copyAllTip"
                      (click)="pickPreset('all')"
                    >
                      {{ hoursTexts.copyAll }}
                    </button>
                    <button
                      type="button"
                      class="fmc-hours-link"
                      [fmcTip]="hoursTexts.copyWeekdaysTip"
                      (click)="pickPreset('weekdays')"
                    >
                      {{ hoursTexts.copyWeekdays }}
                    </button>
                  </div>
                  <div class="fmc-hours-copy-days">
                    @for (target of copyChoices(); track target.key) {
                      <label class="fmc-hours-copy-day">
                        <input
                          type="checkbox"
                          class="fmc-checkbox"
                          [checked]="target.checked"
                          (change)="toggleTarget(target.key)"
                        />
                        <span>{{ target.name }}</span>
                      </label>
                    }
                  </div>
                  <div class="fmc-hours-copy-actions">
                    <button
                      type="button"
                      class="fmc-hours-action fmc-hours-action-primary"
                      [disabled]="!copyTargets().size"
                      [fmcTip]="hoursTexts.copyConfirmTip"
                      (click)="confirmCopy()"
                    >
                      {{ hoursTexts.copyConfirm }}
                    </button>
                    <button
                      type="button"
                      class="fmc-hours-action"
                      [fmcTip]="hoursTexts.copyCancelTip"
                      (click)="closeCopy()"
                    >
                      {{ hoursTexts.copyCancel }}
                    </button>
                  </div>
                </fieldset>
              }
            </div>
          </fieldset>
        }
      }
    </fieldset>
    @if (helpBelow(); as text) {
      <p class="fmc-field-help" [id]="helpId()">{{ text }}</p>
    }
    @if (fieldError(); as message) {
      <p class="fmc-field-error" [id]="errorId()">
        <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
        <span>{{ message }}</span>
      </p>
    }
    <!-- Una sola regione per gli annunci (copia, intervallo tolto): l'elemento c'è sempre -->
    <div class="fmc-hours-live" role="status" aria-live="polite">{{ announcement() }}</div>
  `,
})
export class FmcOpeningHoursField extends FmcFieldBase<FmcWeeklyHours> implements Validator {
  /** Errori del server per giorno: lista di testi, oppure oggetto indice (da 0) → lista. */
  readonly serverErrors = input<FmcHoursServerErrors | null | undefined>(null);
  /**
   * «Copia su altri giorni» (pulsante e riquadro). Spento, non c'è né l'uno né l'altro; se si
   * spegne a riquadro aperto, il riquadro si chiude e il focus passa all'interruttore del giorno.
   */
  readonly allowCopy = input(true, { transform: booleanAttribute });

  protected readonly hoursTexts = inject(FMC_OPENING_HOURS_TEXTS);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly selfInjector = inject(Injector);

  protected readonly announcement = signal('');
  /** Giorni che l'utente ha modificato dopo l'ultimo `serverErrors`: i loro errori non si mostrano. */
  private readonly dismissed = signal<ReadonlySet<FmcWeekday>>(new Set());
  protected readonly copyFrom = signal<FmcWeekday | null>(null);
  protected readonly copyTargets = signal<ReadonlySet<FmcWeekday>>(new Set());
  /** Cosa c'era in un giorno prima di chiuderlo o di farlo 24 ore: riaprendolo si ritrova. */
  private readonly memory = new Map<
    FmcWeekday,
    { allDay: boolean; intervals: FmcHoursInterval[] }
  >();

  /** Il valore come settimana completa: null o giorni mancanti sono giorni chiusi. */
  private readonly week = computed(() => normalizeWeek(this.value()));
  private readonly names = computed(
    () =>
      Object.fromEntries(FMC_WEEKDAYS.map((d) => [d, weekdayName(d, this.locale)])) as Record<
        FmcWeekday,
        string
      >,
  );
  /** Campi ora che la vista mostra a metà (`badInput`): «giorno:indice:apertura|chiusura». */
  private readonly partial = signal<ReadonlySet<string>>(new Set());
  private readonly localErrors = computed(() => {
    const week = this.week();
    const errors = validateWeek(week);
    for (const key of this.partial()) {
      const [day, position] = key.split(':');
      const index = Number(position);
      const known = errors.some((e) => e.day === day && e.index === index && e.code === 'missing');
      if (!known && index < week[day as FmcWeekday].intervals.length) {
        errors.push({ day: day as FmcWeekday, index, code: 'missing' });
      }
    }
    return errors;
  });
  private readonly serverByDay = computed(() => {
    const all = normalizeServerErrors(this.serverErrors(), this.week());
    const dismissed = this.dismissed();
    return Object.fromEntries(
      Object.entries(all).filter(([day]) => !dismissed.has(day as FmcWeekday)),
    ) as Partial<Record<FmcWeekday, FmcDayServerErrors>>;
  });

  protected readonly copyChoices = computed(() =>
    FMC_WEEKDAYS.filter((day) => day !== this.copyFrom()).map((key) => ({
      key,
      name: this.names()[key],
      checked: this.copyTargets().has(key),
    })),
  );

  protected readonly view = computed<DayView[]>(() => {
    const week = this.week();
    const names = this.names();
    const t = this.hoursTexts;
    const id = this.fieldId();
    const local = this.localErrors();
    const server = this.serverByDay();
    const message = (error: FmcHoursError): string => {
      switch (error.code) {
        case 'missing':
          return t.errorMissing;
        case 'equal':
          return t.errorEqual;
        case 'overlap':
          return t.errorOverlap;
        default:
          return fmcHoursFormat(t.errorOverlapPrevious, { day: names[error.other!] });
      }
    };
    return FMC_WEEKDAYS.map((key) => {
      const hours = week[key];
      const name = names[key];
      const serverDay = server[key];
      const intervals = hours.intervals.map((interval, index): IntervalView => {
        const errors = [
          ...local.filter((e) => e.day === key && e.index === index).map(message),
          ...(serverDay?.items[index] ?? []),
        ];
        const n = index + 1;
        return {
          index,
          opens: interval.opens,
          closes: interval.closes,
          nextDay: crossesMidnight(interval),
          errors,
          errorId: errors.length ? `${id}-${key}-${index}-error` : null,
          opensId: `${id}-${key}-${index}-opens`,
          closesId: `${id}-${key}-${index}-closes`,
          opensLabel: fmcHoursFormat(t.openingLabel, { day: name, n }),
          closesLabel: fmcHoursFormat(t.closingLabel, { day: name, n }),
          removeLabel: fmcHoursFormat(t.removeIntervalLabel, { day: name, n }),
        };
      });
      const errors = [
        ...local.filter((e) => e.day === key && e.index === null).map(message),
        ...(serverDay?.day ?? []),
      ];
      const summary = hours.all_day
        ? [t.open24]
        : hours.intervals.length
          ? hours.intervals.map(
              (i) => `${i.opens}–${i.closes}${crossesMidnight(i) ? ` ${t.nextDay}` : ''}`,
            )
          : [t.closed];
      return {
        key,
        name,
        open: isDayOpen(hours),
        allDay: hours.all_day,
        intervals,
        errors,
        errorId: errors.length ? `${id}-${key}-error` : null,
        legendId: `${id}-${key}-legend`,
        switchId: `${id}-${key}-switch`,
        copyButtonId: `${id}-${key}-copy`,
        addLabel: fmcHoursFormat(t.addIntervalLabel, { day: name }),
        copyLabel: fmcHoursFormat(t.copyLabel, { day: name }),
        copyOpen: this.allowCopy() && this.copyFrom() === key,
        copyTitle: fmcHoursFormat(t.copyTitle, { day: name }),
        summary,
      };
    });
  });

  /** The field shows an error: its own, or one of a day (not shown in read-only mode). */
  protected readonly inError = computed(
    () =>
      !!this.fieldError() ||
      (!this.readonly() &&
        this.view().some((day) => !!day.errorId || day.intervals.some((i) => !!i.errorId))),
  );

  constructor() {
    super();
    // Errori nuovi del server: tutti i giorni tornano a mostrarli e il controllo si ricontrolla.
    // Alla prima esecuzione no: aprire il campo non deve emettere né segnare il form come toccato
    let firstRun = true;
    effect(() => {
      this.serverErrors();
      untracked(() => {
        this.dismissed.set(new Set());
        if (!firstRun) this.revalidate();
        firstRun = false;
      });
    });
    // Un campo che si spegne (disabilitato o in sola lettura) chiude il riquadro della copia
    effect(() => {
      if (this.isDisabled() || this.readonly()) {
        untracked(() => {
          this.copyFrom.set(null);
          this.copyTargets.set(new Set());
        });
      }
    });
    // Copia spenta: via riquadro e scelte. Se il focus era nel riquadro o su un pulsante «Copia»
    // (che spariscono), passa all'interruttore di quel giorno invece di perdersi sul body.
    // L'effetto gira prima del disegno: il focus è ancora dov'era
    effect(() => {
      if (this.allowCopy()) return;
      untracked(() => {
        const active = this.host.nativeElement.ownerDocument.activeElement;
        const lost = active?.closest('.fmc-hours-copy, .fmc-hours-copy-trigger');
        const from = this.copyFrom();
        if (lost && this.host.nativeElement.contains(lost)) {
          const switchId = lost.matches('.fmc-hours-copy-trigger')
            ? lost.id.replace(/-copy$/, '-switch')
            : `${this.fieldId()}-${from}-switch`;
          this.focusLater(switchId);
        }
        if (from) {
          this.copyFrom.set(null);
          this.copyTargets.set(new Set());
        }
      });
    });
  }

  /**
   * Il form scrive un valore (reset, `setValue`): quello che il campo ricordava (intervalli di un
   * giorno chiuso, riquadro della copia, annuncio) non vale più, e gli errori del server, che
   * riguardavano il valore di prima, spariscono finché il progetto non ne manda di nuovi. La
   * prima scrittura, quella del valore iniziale, non li toglie.
   */
  override writeValue(value: FmcWeeklyHours | null): void {
    super.writeValue(value);
    this.memory.clear();
    this.copyFrom.set(null);
    this.copyTargets.set(new Set());
    this.announcement.set('');
    this.partial.set(new Set());
    if (this.written) this.dismissed.set(new Set(FMC_WEEKDAYS));
    this.written = true;
  }

  private written = false;

  /** Annuncio nella regione live: si svuota e si riscrive, così anche lo stesso testo si rilegge. */
  private announce(text: string): void {
    this.announcement.set('');
    afterNextRender(() => this.announcement.set(text), { injector: this.selfInjector });
  }

  validate(): ValidationErrors | null {
    const errors: ValidationErrors = {};
    const local = this.localErrors();
    if (local.length) errors['openingHours'] = local;
    if (Object.keys(this.serverByDay()).length) errors['openingHoursServer'] = true;
    return Object.keys(errors).length ? errors : null;
  }

  // ---- Modifiche: ognuna scrive una settimana nuova e la emette ----

  private commit(next: FmcWeeklyHours, touched: readonly FmcWeekday[]): void {
    if (touched.length) {
      this.dismissed.update((set) => new Set([...set, ...touched]));
      // Le ore a metà di un giorno modificato non valgono più (gli indici possono spostarsi)
      this.partial.update(
        (set) =>
          new Set([...set].filter((key) => !touched.includes(key.split(':')[0] as FmcWeekday))),
      );
    }
    // Una sola emissione: `onChange` aggiorna il controllo e i validatori girano lì
    this.updateValue(next);
  }

  private withDay(day: FmcWeekday, hours: FmcDayHours): FmcWeeklyHours {
    return { ...this.week(), [day]: hours };
  }

  /** Ricorda ciò che sta per sparire (chiusura o 24 ore), per ritrovarlo riaprendo. */
  private remember(day: FmcWeekday): void {
    const hours = this.week()[day];
    const previous = this.memory.get(day);
    this.memory.set(day, {
      allDay: hours.all_day,
      intervals: hours.intervals.length
        ? hours.intervals.map((i) => ({ ...i }))
        : (previous?.intervals ?? []),
    });
  }

  private defaultIntervals(day: FmcWeekday): FmcHoursInterval[] {
    const saved = this.memory.get(day)?.intervals;
    return saved?.length ? saved.map((i) => ({ ...i })) : [{ ...FMC_DEFAULT_INTERVAL }];
  }

  protected toggleOpen(day: FmcWeekday): void {
    const hours = this.week()[day];
    if (isDayOpen(hours)) {
      this.remember(day);
      this.commit(this.withDay(day, { all_day: false, intervals: [] }), [day]);
    } else {
      const saved = this.memory.get(day);
      this.commit(
        this.withDay(
          day,
          saved?.allDay
            ? { all_day: true, intervals: [] }
            : { all_day: false, intervals: this.defaultIntervals(day) },
        ),
        [day],
      );
    }
    this.onTouched();
  }

  protected toggleAllDay(day: FmcWeekday): void {
    const hours = this.week()[day];
    if (hours.all_day) {
      this.commit(this.withDay(day, { all_day: false, intervals: this.defaultIntervals(day) }), [
        day,
      ]);
    } else {
      this.remember(day);
      this.commit(this.withDay(day, { all_day: true, intervals: [] }), [day]);
    }
  }

  /**
   * Ora scritta o scelta. Come `fmc-time-field`, il valore si prende a ogni `input` (su iOS la
   * ruota dell'orario non sempre manda `change`: il valore mostrato è quello che si salva) e a
   * `change`. Un'ora scritta a metà ha valore vuoto ma `badInput`: non si azzera mentre l'utente
   * scrive; se esce dal campo così, vale «ora mancante» (`onTimeBlur`).
   */
  protected onTime(event: Event, day: FmcWeekday, index: number, which: 'opens' | 'closes'): void {
    const element = event.target as HTMLInputElement;
    const key = `${day}:${index}:${which}`;
    const had = this.partial().has(key);
    if (!element.value && element.validity.badInput) {
      // Come FmcTimeField: il modello non cambia, ma il controllo non è valido finché l'ora è a
      // metà (anche se il form parte con Invio, senza blur). Si ricontrolla solo se lo stato cambia
      if (!had) {
        this.setPartial(key, true);
        this.revalidate();
      }
      return;
    }
    if (had) this.setPartial(key, false);
    const emitted = this.setTime(day, index, which, element.value);
    if (had && !emitted) this.revalidate();
  }

  protected onTimeBlur(
    event: Event,
    day: FmcWeekday,
    index: number,
    which: 'opens' | 'closes',
  ): void {
    if (!(event.target as HTMLInputElement).validity.badInput) return;
    this.setPartial(`${day}:${index}:${which}`, false);
    this.setTime(day, index, which, '');
  }

  private setPartial(key: string, on: boolean): void {
    this.partial.update((set) => {
      const next = new Set(set);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  /** Scrive l'ora; falso se è già quella e non c'è niente da emettere. */
  protected setTime(
    day: FmcWeekday,
    index: number,
    which: 'opens' | 'closes',
    time: string,
  ): boolean {
    const hours = this.week()[day];
    if (hours.intervals[index]?.[which] === time) return false;
    const intervals = hours.intervals.map((i, k) => (k === index ? { ...i, [which]: time } : i));
    this.commit(this.withDay(day, { all_day: false, intervals }), [day]);
    return true;
  }

  protected addInterval(day: FmcWeekday): void {
    const hours = this.week()[day];
    const last = hours.intervals.at(-1);
    // Dopo l'ultimo intervallo: da quando chiude, per un'ora, se c'è posto; altrimenti il default
    const proposal = last && /^\d\d:\d\d$/.test(last.closes) ? this.after(last.closes) : null;
    const intervals = [...hours.intervals, proposal ?? { ...FMC_DEFAULT_INTERVAL }];
    this.commit(this.withDay(day, { all_day: false, intervals }), [day]);
    this.focusLater(`${this.fieldId()}-${day}-${intervals.length - 1}-opens`);
  }

  /** Un'ora dopo la chiusura precedente, solo se resta nello stesso giorno. */
  private after(closes: string): FmcHoursInterval | null {
    const minutes = Number(closes.slice(0, 2)) * 60 + Number(closes.slice(3));
    if (minutes === 0 || minutes + 120 >= 24 * 60) return null;
    const format = (m: number) =>
      `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    return { opens: format(minutes + 60), closes: format(minutes + 120) };
  }

  protected removeInterval(day: FmcWeekday, index: number): void {
    const hours = this.week()[day];
    const intervals = hours.intervals.filter((_, k) => k !== index);
    if (!intervals.length) {
      // L'ultimo intervallo tolto: il giorno è chiuso, e ritrova il suo intervallo se si riapre
      this.remember(day);
      this.commit(this.withDay(day, { all_day: false, intervals: [] }), [day]);
      this.focusLater(`${this.fieldId()}-${day}-switch`);
    } else {
      this.commit(this.withDay(day, { all_day: false, intervals }), [day]);
      this.focusLater(`${this.fieldId()}-${day}-${Math.min(index, intervals.length - 1)}-opens`);
    }
    this.announce(
      fmcHoursFormat(this.hoursTexts.intervalRemoved, {
        n: index + 1,
        day: this.names()[day],
      }),
    );
  }

  // ---- Copia su altri giorni ----

  protected openCopy(day: FmcWeekday): void {
    if (!this.allowCopy()) return;
    if (this.copyFrom() === day) {
      this.closeCopy();
      return;
    }
    this.copyFrom.set(day);
    this.copyTargets.set(new Set());
    this.focusLater('.fmc-hours-copy input');
  }

  /**
   * Esc nel riquadro lo chiude e basta: `preventDefault` evita il `cancel` del browser, che dentro
   * un `<dialog>` chiuderebbe la finestra intera; `stopPropagation` evita che la finestra lo veda.
   */
  protected closeCopy(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    const from = this.copyFrom();
    this.copyFrom.set(null);
    if (from) this.focusLater(`${this.fieldId()}-${from}-copy`);
  }

  protected toggleTarget(day: FmcWeekday): void {
    this.copyTargets.update((set) => {
      const next = new Set(set);
      if (!next.delete(day)) next.add(day);
      return next;
    });
  }

  protected pickPreset(preset: 'all' | 'weekdays'): void {
    const from = this.copyFrom();
    if (from) this.copyTargets.set(new Set(copyPreset(from, preset)));
  }

  protected confirmCopy(): void {
    const from = this.copyFrom();
    const targets = FMC_WEEKDAYS.filter((day) => this.copyTargets().has(day));
    if (!from || !targets.length) return;
    this.commit(copyDay(this.week(), from, targets), targets);
    const names = this.names();
    this.announce(
      fmcHoursFormat(this.hoursTexts.copied, {
        day: names[from],
        days: targets.map((day) => names[day]).join(', '),
      }),
    );
    this.closeCopy();
  }

  /** Dopo il prossimo disegno: l'elemento nuovo c'è solo allora. Solo nel browser. */
  private focusLater(target: string): void {
    afterNextRender(
      () => {
        const root = this.host.nativeElement;
        const element = target.startsWith('.')
          ? root.querySelector<HTMLElement>(target)
          : root.querySelector<HTMLElement>(`[id="${target}"]`);
        element?.focus();
      },
      { injector: this.selfInjector },
    );
  }
}
