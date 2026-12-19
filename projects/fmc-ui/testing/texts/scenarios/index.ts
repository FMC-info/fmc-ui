import type { Scenario } from '../scenario';
import { authScenarios } from './auth';
import { cropScenarios } from './crop';
import { crudScenarios } from './crud';
import { dashboardScenarios } from './dashboard';
import { dialogScenarios } from './dialog';
import { feedbackScenarios } from './feedback';
import { formCoveredBy, formScenarios } from './form';
import { logScenarios } from './log';
import { metaFormCoveredBy, metaFormScenarios } from './meta-form';
import { mfaScenarios } from './mfa';
import { openingHoursScenarios } from './opening-hours';
import { paginatorScenarios } from './paginator';
import { reorderScenarios } from './reorder';
import { settingsScenarios } from './settings';
import { tableScenarios } from './table';
import { tabsCoveredBy, tabsScenarios } from './tabs';
import { usersScenarios } from './users';

/**
 * Il registro degli scenari. Per un componente nuovo (`@fmc/ui/users`, `@fmc/ui/auth`...):
 *  1. uno scenario in `scenarios/<punto-di-ingresso>.ts`: un `Scenario` con `component` (il nome
 *     della classe), che lo monta con `ctx.mount(...)` e chiama `ctx.check('stato')` in ogni stato
 *     che mostra dei testi (errore, attesa, vuoto, conferma...); poi si aggiunge all'elenco qui
 *     sotto. I testi del componente non si passano: si passano solo i dati, scritti ‹così›;
 *  2. se il componente lo monta già lo scenario di un altro (un campo dentro un form), basta una
 *     riga in `COVERED_BY` con la classe e lo scenario che lo mostra: il test controlla che nel
 *     DOM di quello scenario ci sia davvero;
 *  3. solo il catalogo per chi sviluppa può stare in `EXEMPT`, con il motivo.
 * Senza una di queste tre cose `texts-coverage.spec.ts` fallisce con il nome della classe.
 */
export const SCENARIOS: readonly Scenario[] = [
  ...authScenarios,
  ...cropScenarios,
  ...crudScenarios,
  ...dashboardScenarios,
  ...dialogScenarios,
  ...feedbackScenarios,
  ...formScenarios,
  ...logScenarios,
  ...metaFormScenarios,
  ...mfaScenarios,
  ...openingHoursScenarios,
  ...paginatorScenarios,
  ...reorderScenarios,
  ...settingsScenarios,
  ...tableScenarios,
  ...tabsScenarios,
  ...usersScenarios,
];

/** Componenti che non hanno uno scenario proprio: la classe → lo scenario che li monta davvero. */
export const COVERED_BY: Readonly<Record<string, string>> = {
  ...formCoveredBy,
  ...metaFormCoveredBy,
  ...tabsCoveredBy,
};

/** Le pagine-catalogo per chi sviluppa: in inglese per scelta scritta nel README, mai servite. */
export const EXEMPT: Readonly<Record<string, string>> = {
  FmcCatalog: 'catalogue page for developers, in English by choice (README), never served',
  FmcReorderCatalog: 'catalogue page for developers, in English by choice (README), never served',
  FmcCropCatalog: 'catalogue page for developers, in English by choice (README), never served',
};

/** Le classi senza scenario, senza «coperto da» e senza esenzione. */
export function classesWithoutScenario(
  classNames: readonly string[],
  scenarios: readonly Pick<Scenario, 'component'>[] = SCENARIOS,
  coveredBy: Readonly<Record<string, string>> = COVERED_BY,
  exempt: Readonly<Record<string, string>> = EXEMPT,
): string[] {
  const own = new Set(scenarios.map((scenario) => scenario.component));
  return classNames.filter((name) => !own.has(name) && !(name in coveredBy) && !(name in exempt));
}
