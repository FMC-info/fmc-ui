import * as auth from '@fmc/ui/auth';
import * as catalog from '@fmc/ui/catalog';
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
import * as reorder from '@fmc/ui/reorder';
import * as settings from '@fmc/ui/settings';
import * as table from '@fmc/ui/table';
import * as tabs from '@fmc/ui/tabs';
import * as testing from '@fmc/ui/testing';
import * as texts from '@fmc/ui/texts';
import * as users from '@fmc/ui/users';
import type { EntryPointModule } from './marked-texts';

/**
 * Tutti i punti di ingresso del pacchetto, per nome della cartella: da qui il test legge gli
 * export (i token dei testi). Un punto di ingresso nuovo (una cartella con `ng-package.json`) si
 * aggiunge qui con un import e una riga: se manca, `texts-coverage.spec.ts` fallisce dicendo quale.
 */
export const ENTRY_POINT_MODULES: Readonly<Record<string, EntryPointModule>> = {
  auth,
  catalog,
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
  reorder,
  settings,
  table,
  tabs,
  testing,
  texts,
  users,
};
