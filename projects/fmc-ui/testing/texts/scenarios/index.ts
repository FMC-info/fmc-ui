import type { Scenario } from '../scenario';
import { authScenarios } from './auth';
import { authPagesScenarios } from './auth-pages';
import { clipboardScenarios } from './clipboard';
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
import { periodCoveredBy, periodScenarios } from './period';
import { profileScenarios } from './profile';
import { recordScenarios } from './record';
import { reorderScenarios } from './reorder';
import { segmentedScenarios } from './segmented';
import { settingsScenarios } from './settings';
import { tableScenarios } from './table';
import { tabsCoveredBy, tabsScenarios } from './tabs';
import { usersScenarios } from './users';

/** A new component needs a scenario here, a `COVERED_BY` row or an `EXEMPT` reason (texts-coverage.spec.ts). */
export const SCENARIOS: readonly Scenario[] = [
  ...authScenarios,
  ...authPagesScenarios,
  ...clipboardScenarios,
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
  ...periodScenarios,
  ...profileScenarios,
  ...recordScenarios,
  ...reorderScenarios,
  ...segmentedScenarios,
  ...settingsScenarios,
  ...tableScenarios,
  ...tabsScenarios,
  ...usersScenarios,
];

/** Class name to the scenario that really mounts it; the test checks it is in that DOM. */
export const COVERED_BY: Readonly<Record<string, string>> = {
  FmcOwnPasswordField: 'FmcUsersPage',
  FmcMfaPasswordWindow: 'FmcMfaManage',
  ...formCoveredBy,
  ...metaFormCoveredBy,
  ...periodCoveredBy,
  ...tabsCoveredBy,
};

export const EXEMPT: Readonly<Record<string, string>> = {
  FmcAuthPagesCatalog: 'catalogue page for developers, in English by choice (README), never served',
  FmcCatalog: 'catalogue page for developers, in English by choice (README), never served',
  FmcReorderCatalog: 'catalogue page for developers, in English by choice (README), never served',
  FmcCropCatalog: 'catalogue page for developers, in English by choice (README), never served',
  FmcProfileCatalog: 'catalogue page for developers, in English by choice (README), never served',
};

export function classesWithoutScenario(
  classNames: readonly string[],
  scenarios: readonly Pick<Scenario, 'component'>[] = SCENARIOS,
  coveredBy: Readonly<Record<string, string>> = COVERED_BY,
  exempt: Readonly<Record<string, string>> = EXEMPT,
): string[] {
  const own = new Set(scenarios.map((scenario) => scenario.component));
  return classNames.filter((name) => !own.has(name) && !(name in coveredBy) && !(name in exempt));
}
