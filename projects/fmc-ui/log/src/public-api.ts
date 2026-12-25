/*
 * @fmc/ui/log: the audit log of fmc-django. `fmc-logs-page` is the page (on `@fmc/ui/crud`),
 * `fmc-log-detail` the detail of one row. An app that uses only the detail does not carry the page.
 */
export {
  FMC_LOG_TEXTS,
  FMC_LOG_TEXTS_EN,
  type FmcLogReasonCode,
  type FmcLogTexts,
} from '@fmc/ui/texts';
export {
  FMC_LOG_SEVERITY,
  FmcLogDetail,
  hasFmcLogDetail,
  type FmcLogChange,
  type FmcLogDetailData,
  type FmcLogReason,
} from './log-detail';
export * from './logs-page';
export type { FmcLogChoices, FmcLogRow, FmcLogsConfig } from './logs-types';
