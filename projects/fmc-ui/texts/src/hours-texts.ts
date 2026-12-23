import { InjectionToken } from '@angular/core';

/**
 * Testi di @fmc/ui/opening-hours. Il default è in inglese e senza `$localize`: il progetto li
 * traduce fornendo il token `FMC_OPENING_HOURS_TEXTS` con un oggetto completo (un testo nuovo del
 * pacchetto è un errore di compilazione finché non lo traduce). Segnaposto: `{day}` (nome del
 * giorno, già nella lingua della pagina), `{n}` (numero dell'intervallo, da 1), `{days}`.
 * I nomi dei giorni non sono testi: vengono da `Intl` con `LOCALE_ID`.
 */
export interface FmcOpeningHoursTexts {
  /** Testo visibile dell'interruttore di un giorno aperto e di uno chiuso. */
  open: string;
  closed: string;
  /** Casella «aperto tutto il giorno». */
  open24: string;
  /** Nomi accessibili dei due campi ora: `{day}`, `{n}`. */
  openingLabel: string;
  closingLabel: string;
  /** Accanto alla chiusura che cade il giorno dopo (non per `00:00`). */
  nextDay: string;
  addInterval: string;
  /** Nome accessibile di «Aggiungi intervallo»: deve cominciare con il testo visibile. */
  addIntervalLabel: string;
  /** Nome del pulsante con la sola icona che toglie un intervallo. */
  removeIntervalLabel: string;
  copy: string;
  /** Nome accessibile di «Copia su altri giorni»: deve cominciare con il testo visibile. */
  copyLabel: string;
  /** Titolo del riquadro della copia. */
  copyTitle: string;
  copyAll: string;
  copyWeekdays: string;
  copyConfirm: string;
  copyCancel: string;
  /** Annuncio dopo la copia; `{days}` è l'elenco dei giorni. */
  copied: string;
  /** Annuncio dopo aver tolto un intervallo; `{n}` è il suo numero, `{day}` il giorno. */
  intervalRemoved: string;
  // Errori accanto all'intervallo o al giorno
  errorMissing: string;
  errorEqual: string;
  errorOverlap: string;
  /** `{day}` è il giorno da cui l'intervallo precedente sfora. */
  errorOverlapPrevious: string;
  // Suggestions of the buttons (U41): what each one does, never its name again
  removeIntervalTip: string;
  addIntervalTip: string;
  copyTip: string;
  copyAllTip: string;
  copyWeekdaysTip: string;
  copyConfirmTip: string;
  copyCancelTip: string;
}

export const FMC_OPENING_HOURS_TEXTS_EN: FmcOpeningHoursTexts = {
  open: 'Open',
  closed: 'Closed',
  open24: 'Open 24 hours',
  openingLabel: '{day}, interval {n}, opening time',
  closingLabel: '{day}, interval {n}, closing time',
  nextDay: '(next day)',
  addInterval: 'Add interval',
  addIntervalLabel: 'Add interval: {day}',
  removeIntervalLabel: 'Remove interval {n}: {day}',
  copy: 'Copy to other days',
  copyLabel: 'Copy to other days: {day}',
  copyTitle: 'Copy {day} to:',
  copyAll: 'All days',
  copyWeekdays: 'Monday to Friday',
  copyConfirm: 'Copy',
  copyCancel: 'Cancel',
  copied: '{day} copied to: {days}.',
  intervalRemoved: 'Interval {n} of {day} removed.',
  errorMissing: 'Enter both times.',
  errorEqual: 'Opening and closing times must be different.',
  errorOverlap: 'This interval overlaps another interval of the same day.',
  errorOverlapPrevious: 'This overlaps the interval that continues from {day}.',
  removeIntervalTip: 'Takes this opening time off the day.',
  addIntervalTip: 'Puts one more opening and closing time on this day.',
  copyTip: 'Chooses other days that get the same hours as this one.',
  copyAllTip: 'Ticks every day of the week.',
  copyWeekdaysTip: 'Ticks the five working days.',
  copyConfirmTip: 'Gives the ticked days the hours of this one.',
  copyCancelTip: 'Closes the choice of days without changing them.',
};

export const FMC_OPENING_HOURS_TEXTS = new InjectionToken<FmcOpeningHoursTexts>(
  'FMC_OPENING_HOURS_TEXTS',
  { factory: () => FMC_OPENING_HOURS_TEXTS_EN },
);
