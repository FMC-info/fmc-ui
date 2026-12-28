/*
 * @fmc/ui/form: un componente per ogni tipo di campo (S10), tutti con etichetta sopra, segno di
 * obbligatorio (asterisco visibile e aria-required), aiuto ed errore collegati al controllo con
 * aria-describedby, stati disabilitato e sola lettura.
 * L'aspetto sta in styles/form.css del pacchetto, che il progetto importa nel suo foglio globale:
 * i componenti scrivono solo classi fmc-, i colori vengono dai token --brand-field-* del sito.
 * Si usano con i form reattivi (formControlName / formControl). L'errore lo sceglie il campo dai
 * validatori del controllo (field-errors.ts); quello passato da chi compone il form (es. errore
 * del server sul campo) vince sempre.
 */

export {
  FMC_FORM_TEXTS,
  FMC_FORM_TEXTS_EN,
  FMC_SEARCH_FIELD_TEXTS,
  FMC_SEARCH_FIELD_TEXTS_EN,
  type FmcFormTexts,
  type FmcSearchFieldTexts,
} from '@fmc/ui/texts';
export * from './field-errors';
export * from './server-errors';
export * from './field-base';
export * from './field-tip';
export * from './field-frame';
export * from './field-messages';
export * from './field-group';
export * from './text-field';
export * from './textarea-field';
export * from './number-field';
export * from './amount-field';
export * from './date-parts';
// The format of the date fields, for what writes dates next to them (@fmc/ui/record)
export { fmcDatePattern, fmcWriteDate, fmcWriteDateTime, type FmcDatePattern } from './date-text';
export { FMC_TODAY } from '@fmc/ui/texts';
export * from './date-field';
export * from './date-range-field';
// Private, for @fmc/ui/period. The grids stay out: a static export would undo the `@defer` of them
export { FmcPeriodPanel as ɵFmcPeriodPanel } from './period-panel';
export { FMC_CARD_ACTIONS as ɵFMC_CARD_ACTIONS } from './card-actions';
export { fmcPickerPopup as ɵfmcPickerPopup } from './picker-popup';
export * from './select-field';
export * from './autocomplete-field';
export { fmcFold } from './combobox-base';
export * from './address-field';
export * from './checkbox-field';
export * from './checkbox-group-field';
export * from './password-field';
export * from './time-field';
export * from './image-cropper';
export * from './file-field';
