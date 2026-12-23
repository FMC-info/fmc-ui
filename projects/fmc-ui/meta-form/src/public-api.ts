/*
 * @fmc/ui/meta-form: il form generato dai metadati `OPTIONS` di DRF (U04). Un componente di
 * `@fmc/ui/form` per ogni tipo di campo, sezioni da `form_groups` (U23), errori del server sul campo,
 * conferma del `409`, segreti in sola scrittura, file in `FormData` (D13). La logica sta in funzioni
 * pure (meta-logic.ts) provate senza DOM. Le righe annidate (U33) sono in meta-rows.ts, interno, e
 * gli errori per percorso (`FmcServerErrors`) in `@fmc/ui/form`, riesportati da qui.
 * L'aspetto sta in styles/meta-form.css del pacchetto, che il
 * progetto importa dopo form.css. Il campo degli orari si carica con `@defer`, dal punto di ingresso
 * `@fmc/ui/opening-hours`, solo se un campo lo chiede.
 */

export * from './meta-types';
export { FMC_META_FORM_TEXTS, FMC_META_FORM_TEXTS_EN, type FmcMetaFormTexts } from '@fmc/ui/texts';
export * from './meta-logic';
export * from './meta-templates';
// FmcMetaHoursField non si esporta: così il campo orari resta in un file a parte, caricato con `@defer`
export { FMC_META_DEPENDENCY_DEBOUNCE_MS, FmcMetaForm } from './meta-form';
