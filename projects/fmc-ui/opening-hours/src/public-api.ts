/*
 * @fmc/ui/opening-hours: campo degli orari di apertura settimanali. Il valore è
 * `{ monday: { all_day, intervals: [{ opens, closes }] }, … sunday }` (contratto con il backend);
 * logica e controlli sono funzioni pure in hours-logic.ts. L'aspetto sta in
 * styles/opening-hours.css del pacchetto, che il progetto importa dopo form.css.
 * Si esporta solo ciò che il README dichiara: il resto di hours-logic.ts è interno.
 */

export {
  FMC_WEEKDAYS,
  copyDay,
  copyPreset,
  crossesMidnight,
  emptyWeek,
  intervalSpan,
  normalizeServerErrors,
  normalizeWeek,
  validateWeek,
  weekdayName,
  type FmcDayHours,
  type FmcDayServerErrors,
  type FmcHoursError,
  type FmcHoursErrorCode,
  type FmcHoursInterval,
  type FmcHoursServerErrors,
  type FmcWeekday,
  type FmcWeeklyHours,
} from './hours-logic';
export {
  FMC_OPENING_HOURS_TEXTS,
  FMC_OPENING_HOURS_TEXTS_EN,
  type FmcOpeningHoursTexts,
} from '@fmc/ui/texts';
export { FmcOpeningHoursField } from './opening-hours-field';
