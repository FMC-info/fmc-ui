/*
 * @fmc/ui/texts: i testi di tutti i componenti, con il default in inglese. Qui stanno solo i token
 * (`FMC_*_TEXTS`), i loro tipi e i default (`FMC_*_TEXTS_EN`): niente componenti, niente logica,
 * niente altro che `@angular/core`. Così un progetto che traduce i testi li importa da un punto
 * solo e un progetto multilingua non carica nessun componente per tradurli. Ogni punto di
 * ingresso dei componenti riesporta i suoi token con lo stesso nome e lo stesso oggetto: chi
 * li importava da lì continua a farlo.
 */

export * from './auth-texts';
export * from './crud-texts';
export * from './crop-texts';
export * from './dialog-texts';
export * from './form-texts';
export * from './hours-texts';
export * from './log-texts';
export * from './meta-texts';
export * from './mfa-texts';
export * from './paginator-texts';
export * from './reorder-texts';
export * from './search-field-texts';
export * from './settings-texts';
export * from './table-texts';
export * from './toast-texts';
export * from './users-texts';
