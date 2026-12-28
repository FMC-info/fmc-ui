import * as auth from '@fmc/ui/auth';
import * as authPages from '@fmc/ui/auth-pages';
import * as authSession from '@fmc/ui/auth-session';
import * as catalog from '@fmc/ui/catalog';
import * as clipboard from '@fmc/ui/clipboard';
import * as crop from '@fmc/ui/crop';
import * as crud from '@fmc/ui/crud';
import * as dashboard from '@fmc/ui/dashboard';
import * as dialog from '@fmc/ui/dialog';
import * as feedback from '@fmc/ui/feedback';
import * as files from '@fmc/ui/files';
import * as form from '@fmc/ui/form';
import * as format from '@fmc/ui/format';
import * as http from '@fmc/ui/http';
import * as log from '@fmc/ui/log';
import * as metaForm from '@fmc/ui/meta-form';
import * as mfa from '@fmc/ui/mfa';
import * as openingHours from '@fmc/ui/opening-hours';
import * as paginator from '@fmc/ui/paginator';
import * as period from '@fmc/ui/period';
import * as periodMemory from '@fmc/ui/period-memory';
import * as profile from '@fmc/ui/profile';
import * as record from '@fmc/ui/record';
import * as reorder from '@fmc/ui/reorder';
import * as segmented from '@fmc/ui/segmented';
import * as settings from '@fmc/ui/settings';
import * as table from '@fmc/ui/table';
import * as tabs from '@fmc/ui/tabs';
import * as testing from '@fmc/ui/testing';
import * as texts from '@fmc/ui/texts';
import * as tooltip from '@fmc/ui/tooltip';
import * as unsavedChanges from '@fmc/ui/unsaved-changes';
import * as users from '@fmc/ui/users';
import type { EntryPointModule } from './marked-texts';

/** A new entry point must be added here, or texts-coverage.spec.ts fails naming it. */
export const ENTRY_POINT_MODULES: Readonly<Record<string, EntryPointModule>> = {
  auth,
  'auth-pages': authPages,
  'auth-session': authSession,
  catalog,
  clipboard,
  crop,
  crud,
  dashboard,
  dialog,
  feedback,
  files,
  form,
  format,
  http,
  log,
  'meta-form': metaForm,
  mfa,
  'opening-hours': openingHours,
  paginator,
  period,
  'period-memory': periodMemory,
  profile,
  record,
  reorder,
  segmented,
  settings,
  table,
  tabs,
  testing,
  texts,
  tooltip,
  'unsaved-changes': unsavedChanges,
  users,
};
