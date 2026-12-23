/*
 * @fmc/ui/crud: la pagina di gestione guidata da una configurazione (U02). Una tabella da gestire è
 * un oggetto `FmcCrudConfig` e un `<fmc-crud-page [config]>`: elenco con filtri, ordinamento e
 * paginazione (`@fmc/ui/table`, `@fmc/ui/paginator`), form in finestra (`@fmc/ui/meta-form` dentro
 * `fmc-form-dialog`), conferme di eliminazione e di azioni di riga, download di file e toast
 * d'esito. Non conosce le rotte (la funzione `crud(CONFIG)` che monta la pagina resta al progetto)
 * né gli endpoint: parla con `FmcCrudApi` di `@fmc/ui/http`. La logica sta in funzioni pure
 * (crud-logic.ts) provate senza DOM. L'aspetto sta in styles/crud.css, che il progetto importa dopo
 * table.css e meta-form.css.
 */

export * from './crud-types';
export {
  FMC_CRUD_TEXTS,
  FMC_CRUD_TEXTS_EN,
  type FmcCrudPaginatorTexts,
  type FmcCrudTexts,
} from '@fmc/ui/texts';
export * from './crud-logic';
export { fmcFiltersFromParams } from './crud-initial';
export * from './crud-page';
