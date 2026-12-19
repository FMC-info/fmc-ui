import type { FmcCrudFilter, FmcCrudFormOptions, FmcCrudRowAction } from '@fmc/ui/crud';
import type { FmcColumn } from '@fmc/ui/table';

/**
 * Tipi di @fmc/ui/users: il pannello degli utenti per lo staff (U25, AU13). Niente dominio del
 * progetto (K06): le colonne e i filtri in più, le azioni e i campi del form li scrive chi usa la
 * pagina; i campi di un utente sono quelli di `fmc_django.auth`.
 */

/** Un utente come lo dà l'elenco: i campi che la pagina legge, il resto passa com'è. */
export interface FmcUserRow {
  id: number | string;
  is_active: boolean;
  is_staff?: boolean;
  is_superuser?: boolean;
  /** Il campo di accesso quando non è l'email (`fmcLoginField()`). */
  username?: string;
  email?: string | null;
  last_login?: string | null;
}

/** Chi è collegato: la pagina non lo chiede da sé, lo dà il progetto (la sua sessione). */
export interface FmcCurrentUser {
  id: number | string;
  is_superuser?: boolean;
}

/** La configurazione della pagina; tutto è facoltativo. */
export interface FmcUsersConfig<T extends FmcUserRow = FmcUserRow> {
  /** Risorsa come in `FmcCrudApi`; default `users/`. */
  path?: string;
  /** Titolo e sottotitolo; senza titolo quello di `FMC_USERS_TEXTS`. */
  title?: string;
  subtitle?: string;
  /** Colonne in più, dopo il nome e l'email e prima dello stato. */
  columns?: readonly FmcColumn<T>[];
  /** Filtri in più, dopo quelli di serie. */
  filters?: readonly FmcCrudFilter[];
  /** Parametro di query della ricerca libera; default `search`, `false` = niente ricerca. */
  searchKey?: string | false;
  /** Parametro del filtro per stato (attivi `1`, disattivati `0`); default `is_active`, `false` = niente. */
  activeKey?: string | false;
  /** Parametro del filtro per email (senza `1`, con `0`); default `without_email`, `false` = niente. */
  withoutEmailKey?: string | false;
  /** Il form di creazione e modifica; i campi bloccati si sommano a quelli della pagina. */
  form?: FmcCrudFormOptions;
  /** Azioni di riga in più, dopo quelle di serie. */
  rowActions?: readonly FmcCrudRowAction<T>[];
  /** «Sblocca doppia chiave»; default `true`. */
  mfaReset?: boolean;
  /** Default `true`. */
  canCreate?: boolean;
  pageSize?: number;
  defaultOrdering?: string;
  /** Il nome dell'utente nelle conferme; senza, il valore del campo di accesso. */
  userName?: (row: T) => string;
}
