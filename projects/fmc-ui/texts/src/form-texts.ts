import { InjectionToken } from '@angular/core';

/**
 * Testi propri dei campi, con il default in inglese. Il progetto multilingua fornisce il token
 * con tutti i testi tradotti (tipo completo: un testo nuovo del pacchetto è un errore di
 * compilazione finché il progetto non lo traduce). Un input del campo, se passato, vince sul
 * token. `{max}` lo sostituisce il campo.
 */
export interface FmcFormTexts {
  showPassword: string;
  hidePassword: string;
  noOptions: string;
  selectAll: string;
  deselectAll: string;
  fileTooLarge: string;
  /** `{types}` diventa l'elenco dei formati ammessi (`accept`). */
  fileWrongType: string;
  // Pulsante del campo file: prima della scelta e dopo (o con un file già salvato)
  chooseFile: string;
  chooseImage: string;
  changeFile: string;
  changeImage: string;
  // Campo file `clearable`, con un file salvato: «Rimuovi» e, a rimozione fatta, «Annulla»
  removeFile: string;
  undoRemoveFile: string;
  /** Nome accessibile dei due pulsanti; `{label}` è l'etichetta del campo. */
  removeFileLabel: string;
  undoRemoveFileLabel: string;
  /** Testo sotto il campo (e annuncio) quando il file è segnato da togliere. */
  fileWillBeRemoved: string;
  /** Annuncio ai lettori di schermo quando si annulla la rimozione. */
  fileRemovalCancelled: string;
  /** Il browser non sa disegnare l'immagine scelta; `{name}` è il nome del file. */
  previewUnavailable: string;
  /** Nome del pallino del tooltip per i lettori di schermo; `{label}` è l'etichetta del campo. */
  moreInfo: string;
  /** Voce vuota in cima alla select senza default. */
  selectPlaceholder: string;
  /** Voce in fondo alla select facoltativa con default, per svuotarla. */
  clearOption: string;
  // Errori: `{min}` e `{max}` sono il limite, scritto nella lingua della pagina
  required: string;
  requiredSelect: string;
  requiredCheckbox: string;
  requiredGroup: string;
  requiredFile: string;
  email: string;
  minlength: string;
  maxlength: string;
  min: string;
  max: string;
  incompleteNumber: string;
  // Amount field: `{max}` is the number of decimals allowed
  tooManyDecimals: string;
  tooManyDigits: string;
  incompleteDate: string;
  incompleteTime: string;
  minDate: string;
  maxDate: string;
  // Date field with calendar. The three letters groups make the placeholder («dd/mm/yyyy»), in the
  // order and with the separator of the language of the page
  dayPlaceholder: string;
  monthPlaceholder: string;
  yearPlaceholder: string;
  /** Name of the calendar button; `{label}` is the label of the field. */
  chooseDate: string;
  /** The same with a date in the field; `{date}` is that date in words. */
  changeDate: string;
  /** Name of the calendar panel; `{label}` is the label of the field. */
  calendarLabel: string;
  previousMonth: string;
  nextMonth: string;
  previousYear: string;
  nextYear: string;
  today: string;
  clearDate: string;
  calendarLoadError: string;
  shortYearDate: string;
  noSuchDate: string;
  // Month and year: the same field, with a panel of the twelve months. `{label}` and `{date}` as above
  chooseMonth: string;
  changeMonth: string;
  thisMonth: string;
  // Date and time: the end of the placeholder, the two spinbuttons and the button that closes
  timePlaceholder: string;
  missingTime: string;
  noSuchTime: string;
  hours: string;
  minutes: string;
  increaseHours: string;
  decreaseHours: string;
  increaseMinutes: string;
  decreaseMinutes: string;
  done: string;
  // Range of dates
  rangeFrom: string;
  rangeTo: string;
  dateRange: string;
  requiredRange: string;
  // Suggestions of the buttons (U41): what each one does, never its name again
  showPasswordTip: string;
  hidePasswordTip: string;
  selectAllTip: string;
  deselectAllTip: string;
  chooseFileTip: string;
  removeFileTip: string;
  undoRemoveFileTip: string;
  /** Of the button of the date field, and of the month field. */
  calendarTip: string;
  monthPanelTip: string;
  previousMonthTip: string;
  nextMonthTip: string;
  previousYearTip: string;
  nextYearTip: string;
  todayTip: string;
  thisMonthTip: string;
  clearDateTip: string;
  doneTip: string;
  increaseHoursTip: string;
  decreaseHoursTip: string;
  increaseMinutesTip: string;
  decreaseMinutesTip: string;
}

export const FMC_FORM_TEXTS_EN: FmcFormTexts = {
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  noOptions: 'No options available',
  selectAll: 'Select all',
  deselectAll: 'Deselect all',
  fileTooLarge: 'The file is too large: the limit is {max}.',
  fileWrongType: 'This type of file is not accepted. Choose one of: {types}.',
  chooseFile: 'Choose file',
  chooseImage: 'Choose image',
  changeFile: 'Change file',
  changeImage: 'Change image',
  removeFile: 'Remove',
  undoRemoveFile: 'Cancel',
  removeFileLabel: 'Remove {label}',
  undoRemoveFileLabel: 'Cancel removal of {label}',
  fileWillBeRemoved: 'The file will be removed when you save.',
  fileRemovalCancelled: 'Removal cancelled.',
  previewUnavailable: 'No preview for {name}: the browser cannot show this image.',
  moreInfo: 'More information about {label}',
  selectPlaceholder: 'Select…',
  clearOption: '—',
  required: 'This field is required.',
  requiredSelect: 'Choose an option.',
  requiredCheckbox: 'Check this box to continue.',
  requiredGroup: 'Choose at least one option.',
  requiredFile: 'Choose a file.',
  email: 'Enter a valid email address, like name@example.com.',
  minlength: 'Enter at least {min} characters.',
  maxlength: 'Enter at most {max} characters.',
  min: 'Enter a value of at least {min}.',
  max: 'Enter a value of at most {max}.',
  incompleteNumber: 'Enter a valid number.',
  tooManyDecimals: 'Use at most {max} decimal places.',
  tooManyDigits: 'This number has too many digits.',
  incompleteDate: 'Enter a complete date.',
  incompleteTime: 'Enter a complete time.',
  minDate: 'Enter a date from {min} onwards.',
  maxDate: 'Enter a date up to {max}.',
  dayPlaceholder: 'dd',
  monthPlaceholder: 'mm',
  yearPlaceholder: 'yyyy',
  chooseDate: 'Choose date: {label}',
  changeDate: 'Change date: {label}, {date} selected',
  calendarLabel: 'Calendar: {label}',
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  previousYear: 'Previous year',
  nextYear: 'Next year',
  today: 'Today',
  clearDate: 'Clear',
  calendarLoadError: 'The calendar could not be loaded.',
  shortYearDate: 'Write the year with four digits.',
  noSuchDate: 'This date does not exist.',
  chooseMonth: 'Choose month: {label}',
  changeMonth: 'Change month: {label}, {date} selected',
  thisMonth: 'This month',
  timePlaceholder: 'hh:mm',
  missingTime: 'Add the time, as hh:mm.',
  noSuchTime: 'This time does not exist.',
  hours: 'Hours',
  minutes: 'Minutes',
  increaseHours: 'Increase hours',
  decreaseHours: 'Decrease hours',
  increaseMinutes: 'Increase minutes',
  decreaseMinutes: 'Decrease minutes',
  done: 'Done',
  rangeFrom: 'From',
  rangeTo: 'To',
  dateRange: 'The start is after the end.',
  requiredRange: 'Enter both dates.',
  showPasswordTip: 'Lets you read the characters you have typed.',
  hidePasswordTip: 'Covers the characters again, so nobody can read them.',
  selectAllTip: 'Ticks every choice of this group.',
  deselectAllTip: 'Unticks every choice of this group.',
  chooseFileTip: 'Opens the files of your device to pick one.',
  removeFileTip: 'Marks the saved file to be deleted when you save.',
  undoRemoveFileTip: 'Keeps the saved file, as it was.',
  calendarTip: 'Opens a calendar to pick the day.',
  monthPanelTip: 'Opens a list of months to pick one.',
  previousMonthTip: 'Shows the month before the one on screen.',
  nextMonthTip: 'Shows the month after the one on screen.',
  previousYearTip: 'Goes one year back.',
  nextYearTip: 'Goes one year forward.',
  todayTip: 'Puts the date of today in the field.',
  thisMonthTip: 'Puts the current month in the field.',
  clearDateTip: 'Empties the field.',
  doneTip: 'Keeps the date and time chosen and closes the calendar.',
  increaseHoursTip: 'Moves the time one hour later.',
  decreaseHoursTip: 'Moves the time one hour earlier.',
  increaseMinutesTip: 'Moves the time forward to the next five minutes.',
  decreaseMinutesTip: 'Moves the time back to the five minutes before.',
};

export const FMC_FORM_TEXTS = new InjectionToken<FmcFormTexts>('FMC_FORM_TEXTS', {
  factory: () => FMC_FORM_TEXTS_EN,
});
