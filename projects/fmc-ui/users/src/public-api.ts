/*
 * @fmc/ui/users: il pannello degli utenti per lo staff (U25, AU13, UI65). Elenco, creazione,
 * modifica, disattivazione, eliminazione, reimpostazione della password e sblocco della doppia
 * chiave, su `fmc-crud-page` e sulle API di `fmc_django.auth`. La password provvisoria si mostra
 * una volta sola, in una finestra, e non resta da nessuna parte. Non conosce le rotte né chi è
 * collegato: lo dà il progetto con `currentUser`.
 */

export * from './users-types';
export * from './users-logic';
export * from './temporary-password';
export * from './users-page';
// I testi stanno in `@fmc/ui/texts`; qui si riesportano per nome
export { FMC_USERS_TEXTS, FMC_USERS_TEXTS_EN, type FmcUsersTexts } from '@fmc/ui/texts';
