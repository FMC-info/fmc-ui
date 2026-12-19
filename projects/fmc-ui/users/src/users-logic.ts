import type { FmcLoginFieldView } from '@fmc/ui/auth';
import type { FmcCrudFilter } from '@fmc/ui/crud';
import type { FmcColumn } from '@fmc/ui/table';
import type { FmcUsersTexts } from '@fmc/ui/texts';
import type { FmcCurrentUser, FmcUserRow, FmcUsersConfig } from './users-types';

/*
 * Le regole della pagina degli utenti come funzioni pure, provate senza DOM (users-logic.spec.ts):
 * chi può fare che cosa, quali campi del form si bloccano, quali colonne e quali filtri. Il server
 * applica comunque la stessa gerarchia: qui si anticipa solo per spegnere il pulsante e dire il
 * motivo (UI65), mai per proteggere.
 */

/** Per ogni azione di riga, il motivo per cui la riga non la può fare; `null` = si può (UI65). */
export interface FmcUserRestrictions {
  edit: string | null;
  toggleActive: string | null;
  remove: string | null;
  resetPassword: string | null;
  mfaReset: string | null;
}

/** Lo stesso utente: `1` e `'1'` sono lo stesso id; un id mancante non è nessuno. */
export function fmcSameUser(
  a: number | string | null | undefined,
  b: number | string | null | undefined,
): boolean {
  if (a === null || a === undefined || b === null || b === undefined) return false;
  const left = String(a);
  return left !== '' && left === String(b);
}

/**
 * Le regole della gerarchia di fmc-django, anticipate in pagina: un superuser lo tocca solo un
 * superuser; su sé stessi niente disattivazione, eliminazione, reset né sblocco (la modifica sì).
 * Se la riga è sé stessi, il motivo è quello di sé stessi, anche quando è anche un superuser.
 * `currentUser` nullo vale come un utente non superuser, che non è nessuna riga.
 */
export function fmcUserRestrictions(
  row: FmcUserRow,
  currentUser: FmcCurrentUser | null,
  texts: FmcUsersTexts,
): FmcUserRestrictions {
  if (currentUser && fmcSameUser(row.id, currentUser.id)) {
    return {
      edit: null,
      toggleActive: texts.reasonSelfDisable,
      remove: texts.reasonSelfDelete,
      resetPassword: texts.reasonSelfReset,
      mfaReset: texts.reasonSelfMfa,
    };
  }
  if (row.is_superuser && !currentUser?.is_superuser) {
    const reason = texts.reasonSuperuser;
    return {
      edit: reason,
      toggleActive: reason,
      remove: reason,
      resetPassword: reason,
      mfaReset: reason,
    };
  }
  return { edit: null, toggleActive: null, remove: null, resetPassword: null, mfaReset: null };
}

/**
 * I campi del form da bloccare per il record aperto (`null` = creazione): `is_staff` e
 * `is_superuser` se chi è collegato non è superuser (anche in creazione); su sé stessi anche il
 * campo di accesso, `email`, `is_active` e `is_superuser`. Senza doppioni.
 */
export function fmcLockedUserFields(
  currentUser: FmcCurrentUser | null,
  record: Readonly<Record<string, unknown>> | null,
  loginField: string,
): string[] {
  const locked = new Set<string>();
  if (!currentUser?.is_superuser) {
    locked.add('is_staff');
    locked.add('is_superuser');
  }
  const id = record?.['id'];
  const isSelf =
    currentUser !== null &&
    (typeof id === 'number' || typeof id === 'string') &&
    fmcSameUser(id, currentUser.id);
  if (isSelf) {
    for (const field of [loginField, 'email', 'is_active', 'is_superuser']) locked.add(field);
  }
  return [...locked];
}

/**
 * Le colonne: il campo di accesso (ordinabile), l'email solo se il campo di accesso è un altro,
 * quelle del progetto, stato, staff, superuser e ultimo accesso.
 */
export function fmcUsersColumns<T extends FmcUserRow>(
  login: FmcLoginFieldView,
  texts: FmcUsersTexts,
  extra: readonly FmcColumn<T>[] = [],
): FmcColumn<T>[] {
  const columns: FmcColumn<T>[] = [{ key: login.field, label: login.label, sortable: true }];
  if (login.field !== 'email') {
    columns.push({ key: 'email', label: texts.emailColumn, emptyLabel: texts.noEmail });
  }
  columns.push(
    ...extra,
    {
      key: 'is_active',
      label: texts.statusColumn,
      type: 'badge',
      trueLabel: texts.active,
      falseLabel: texts.disabled,
      falseVariant: 'warning',
    },
    { key: 'is_staff', label: texts.staffColumn, type: 'badge' },
    { key: 'is_superuser', label: texts.superuserColumn, type: 'badge' },
    { key: 'last_login', label: texts.lastLoginColumn, type: 'datetime', emptyLabel: texts.never },
  );
  return columns;
}

/** Il nome del parametro di query di un filtro: `false` lo toglie, vuoto vale il default. */
function queryKey(given: string | false | undefined, fallback: string): string | null {
  if (given === false) return null;
  return given || fallback;
}

/**
 * I filtri: ricerca, stato, email (solo se il campo di accesso non è l'email), poi quelli del
 * progetto. Una chiave `false` della configurazione toglie il suo filtro.
 */
export function fmcUsersFilters(
  login: FmcLoginFieldView,
  texts: FmcUsersTexts,
  config: Pick<FmcUsersConfig, 'filters' | 'searchKey' | 'activeKey' | 'withoutEmailKey'> = {},
): FmcCrudFilter[] {
  const filters: FmcCrudFilter[] = [];

  const search = queryKey(config.searchKey, 'search');
  if (search) {
    // Ricerca libera (U27): nessuna etichetta visibile, il segnaposto dà anche il nome al campo
    filters.push({
      key: search,
      label: texts.searchPlaceholder,
      type: 'search',
      placeholder: texts.searchPlaceholder,
    });
  }

  const active = queryKey(config.activeKey, 'is_active');
  if (active) {
    filters.push({
      key: active,
      label: texts.statusColumn,
      type: 'select',
      emptyLabel: texts.statusAny,
      options: [
        { value: '1', label: texts.active },
        { value: '0', label: texts.disabled },
      ],
    });
  }

  // Con l'email come campo di accesso ogni utente ce l'ha: il filtro non avrebbe senso
  const withoutEmail = queryKey(config.withoutEmailKey, 'without_email');
  if (withoutEmail && login.field !== 'email') {
    filters.push({
      key: withoutEmail,
      label: texts.emailColumn,
      type: 'select',
      emptyLabel: texts.emailAny,
      options: [
        { value: '1', label: texts.emailWithout },
        { value: '0', label: texts.emailWith },
      ],
    });
  }

  filters.push(...(config.filters ?? []));
  return filters;
}
