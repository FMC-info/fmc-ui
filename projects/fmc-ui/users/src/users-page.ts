import type { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  type Signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fmcLoginField } from '@fmc/ui/auth';
import {
  fmcErrorDetail,
  FmcCrudPage,
  type FmcCrudConfig,
  type FmcCrudRowAction,
} from '@fmc/ui/crud';
import { FmcConfirmDialog } from '@fmc/ui/dialog';
import { FmcToastService } from '@fmc/ui/feedback';
import { FmcCrudApi } from '@fmc/ui/http';
import { fmcTableFormat, type FmcRowActionEvent } from '@fmc/ui/table';
import { FMC_USERS_TEXTS } from '@fmc/ui/texts';
import type { Observable } from 'rxjs';
import {
  fmcLockedUserFields,
  fmcUserRestrictions,
  fmcUsersColumns,
  fmcUsersFilters,
} from './users-logic';
import { FmcTemporaryPassword } from './temporary-password';
import type { FmcCurrentUser, FmcUserRow, FmcUsersConfig } from './users-types';

/*
 * Il pannello degli utenti per lo staff (U25, AU13, UI65), sopra `fmc-crud-page`: la pagina di
 * gestione dà elenco, filtri, form e ordinamento; qui si aggiungono le regole degli utenti
 * (gerarchia, sé stessi, campo di accesso) e le azioni con conferma. Le conferme sono una macchina
 * sola, il segnale `pending` con l'azione e il passo; una sola finestra di conferma, che cambia
 * testo quando il server risponde con qualcosa da proporre (le tracce di un utente da eliminare,
 * l'ultima risorsa per il reset).
 *
 * La password provvisoria (creazione e reset) sta in un solo segnale, `password`: si azzera alla
 * chiusura della finestra e alla distruzione della pagina, e non passa da toast, log, console,
 * archivi del browser né dall'output `saved`. La risposta del server si legge nel gestore e non
 * si conserva.
 */

const TOAST_LIFE = 4000;
const DISABLE = 'fmc-users-disable';
const ENABLE = 'fmc-users-enable';
const RESET = 'fmc-users-reset-password';
const MFA = 'fmc-users-mfa-reset';

type Kind = 'disable' | 'enable' | 'delete' | 'reset' | 'mfa';
/** `traces`: l'eliminazione rifiutata perché l'utente ha lasciato tracce; `lastResort`: reset di chi può recuperare da sé. */
type Step = 'ask' | 'traces' | 'lastResort';

interface Pending<T> {
  kind: Kind;
  step: Step;
  row: T;
  /** Il motivo scritto dal server, per i passi che lo mostrano. */
  detail: string;
}

interface ConfirmView {
  header: string;
  message: string;
  confirmLabel: string;
  danger: boolean;
}

const ACTION_KINDS = new Map<string, Kind>([
  [DISABLE, 'disable'],
  [ENABLE, 'enable'],
  [RESET, 'reset'],
  [MFA, 'mfa'],
]);

/**
 * Il pannello degli utenti. Il progetto lo monta in una rotta e gli dà `currentUser` (la sua
 * sessione); la pagina non conosce le rotte.
 *
 *   <fmc-users-page [currentUser]="me()" [config]="USERS" (saved)="…" />
 */
@Component({
  selector: 'fmc-users-page',
  imports: [FmcConfirmDialog, FmcCrudPage, FmcTemporaryPassword],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .fmc-users-waiting {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 1.5rem 1rem;
      color: var(--brand-text-muted);
    }
  `,
  template: `
    @if (crudConfig(); as crudConfig) {
      <fmc-crud-page
        [config]="crudConfig"
        [context]="context()"
        (saved)="onSaved($event)"
        (removeRequested)="ask('delete', $event)"
        (rowAction)="onRowAction($event)"
      />
    } @else {
      <!-- Il campo di accesso lo dice il server: finché non arriva l'elenco non si chiede -->
      <div class="fmc-users-waiting" role="status">
        <span class="loading loading-spinner" aria-hidden="true"></span>
        <span class="sr-only">{{ texts.waiting }}</span>
      </div>
    }

    <fmc-confirm-dialog
      [visible]="pending() !== null"
      [header]="view().header"
      [message]="view().message"
      [confirmLabel]="view().confirmLabel"
      [cancelLabel]="texts.cancel"
      [closeLabel]="texts.close"
      [danger]="view().danger"
      [busy]="busy()"
      [error]="error()"
      (confirmed)="confirm()"
      (cancelled)="cancel()"
      (hidden)="restoreFocus()"
    />

    <fmc-temporary-password
      [password]="password()"
      [user]="passwordUser()"
      (closed)="closePassword()"
      (hidden)="restoreFocus()"
    />
  `,
})
export class FmcUsersPage<T extends FmcUserRow = FmcUserRow> {
  /** Chi è collegato: serve alla gerarchia (superuser, sé stessi). */
  readonly currentUser = input.required<FmcCurrentUser | null>();
  readonly config = input<FmcUsersConfig<T>>({});
  /** Contesto di ogni richiesta, per chi mostra da sé gli errori. */
  readonly context = input<HttpContext | null>(null);

  /** Dopo un salvataggio del form: la riga, senza `temporary_password`. */
  readonly saved = output<T>();
  /** Un'azione di riga del progetto (`config.rowActions`) senza `action`: la esegue chi ospita la pagina. */
  readonly rowAction = output<FmcRowActionEvent<T>>();

  private readonly api = inject(FmcCrudApi);
  private readonly toasts = inject(FmcToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly texts = inject(FMC_USERS_TEXTS);
  private readonly login = fmcLoginField();
  private readonly crud = viewChild<FmcCrudPage<T>>(FmcCrudPage);

  /** Il form aperto ha modifiche non salvate (per il guard delle modifiche). */
  readonly unsavedChanges: Signal<boolean> = computed(() => this.crud()?.unsavedChanges() ?? false);

  private readonly path = computed(() => this.config().path ?? 'users/');

  /**
   * La configurazione della pagina di gestione. Dipende solo dal campo di accesso e dalla
   * configurazione del progetto: chi è collegato lo leggono le funzioni dentro, al bisogno, così
   * un cambio di sessione non ricostruisce il form né azzera i filtri.
   */
  protected readonly crudConfig = computed<FmcCrudConfig<T> | null>(() => {
    const login = this.login();
    if (!login) return null;
    const config = this.config();
    const t = this.texts;
    const restrictions = (row: T) => fmcUserRestrictions(row, this.currentUser(), t);

    const rowActions: FmcCrudRowAction<T>[] = [
      {
        key: DISABLE,
        label: t.actionDisable,
        icon: 'person-dash',
        variant: 'warning',
        visible: (row) => row.is_active,
        disabledReason: (row) => restrictions(row).toggleActive,
      },
      {
        key: ENABLE,
        label: t.actionEnable,
        icon: 'person-check',
        variant: 'success',
        visible: (row) => !row.is_active,
        disabledReason: (row) => restrictions(row).toggleActive,
      },
      {
        key: RESET,
        label: t.actionResetPassword,
        icon: 'key',
        disabledReason: (row) => restrictions(row).resetPassword,
      },
      ...(config.mfaReset === false
        ? []
        : [
            {
              key: MFA,
              label: t.actionMfaReset,
              icon: 'shield-lock',
              disabledReason: (row: T) => restrictions(row).mfaReset,
            },
          ]),
      ...(config.rowActions ?? []),
    ];

    return {
      title: config.title ?? t.title,
      subtitle: config.subtitle,
      path: this.path(),
      singular: t.singular,
      newLabel: t.newLabel,
      columns: fmcUsersColumns(login, t, config.columns),
      filters: fmcUsersFilters(login, t, config),
      canCreate: config.canCreate !== false,
      // L'eliminazione ha le sue conferme (le tracce): la pagina di gestione emette e basta
      externalDelete: true,
      paginated: true,
      pageSize: config.pageSize,
      defaultOrdering: config.defaultOrdering,
      form: {
        ...config.form,
        lockedFieldsFor: (record) => [
          ...fmcLockedUserFields(this.currentUser(), record, login.field),
          ...(config.form?.lockedFieldsFor?.(record) ?? []),
        ],
      },
      table: {
        editDisabledReason: (row) => restrictions(row).edit,
        deleteDisabledReason: (row) => restrictions(row).remove,
      },
      rowActions,
    };
  });

  // --- Conferme: una macchina a stati sola ---------------------------------------------------

  protected readonly pending = signal<Pending<T> | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly view = computed<ConfirmView>(() => this.confirmView(this.pending()));

  // --- Password provvisoria: l'unico posto dove vive ------------------------------------------

  protected readonly password = signal<string | null>(null);
  protected readonly passwordUser = signal('');

  constructor() {
    this.destroyRef.onDestroy(() => this.closePassword());
  }

  // --- Form ------------------------------------------------------------------------------------

  /** Dopo il salvataggio la risposta si apre qui: la password va nella finestra, la riga a chi ascolta. */
  protected onSaved(response: unknown): void {
    const { temporary_password: temporary, ...row } = (response ?? {}) as Record<string, unknown>;
    if (typeof temporary === 'string' && temporary) this.showPassword(temporary, row);
    // La risposta del server è la riga di un utente: il tipo lo promette chi configura la pagina
    this.saved.emit(row as unknown as T);
  }

  // --- Azioni di riga --------------------------------------------------------------------------

  protected onRowAction(event: FmcRowActionEvent<T>): void {
    const kind = ACTION_KINDS.get(event.action.key);
    if (kind) this.ask(kind, event.row);
    else this.rowAction.emit(event);
  }

  protected ask(kind: Kind, row: T): void {
    if (this.busy()) return;
    this.error.set('');
    this.pending.set({ kind, step: 'ask', row, detail: '' });
  }

  protected cancel(): void {
    if (this.busy()) return;
    this.pending.set(null);
    this.error.set('');
  }

  protected confirm(): void {
    const pending = this.pending();
    if (!pending || this.busy()) return;
    // Le tracce di un utente già disattivato: non c'è altro da proporre, resta da chiudere
    if (this.isTracesOfDisabled(pending)) {
      this.cancel();
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.send(pending)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.succeeded(pending, response),
        error: (err: unknown) => this.failed(pending, err),
      });
  }

  private send(pending: Pending<T>): Observable<unknown> {
    const path = this.path();
    const id = pending.row.id;
    const context = this.context() ?? undefined;
    switch (pending.kind) {
      case 'enable':
        return this.api.update(path, id, { is_active: true }, context);
      case 'disable':
        return this.api.update(path, id, { is_active: false }, context);
      case 'delete':
        // Con le tracce l'eliminazione non si ripete: si disattiva
        return pending.step === 'traces'
          ? this.api.update(path, id, { is_active: false }, context)
          : this.api.remove(path, id, context);
      case 'reset':
        return this.api.action(
          path,
          id,
          'reset-password',
          pending.step === 'lastResort' ? { confirm: true } : {},
          context,
        );
      case 'mfa':
        return this.api.action(path, id, 'mfa-reset', {}, context);
    }
  }

  private succeeded(pending: Pending<T>, response: unknown): void {
    this.busy.set(false);
    if (pending.kind === 'reset') {
      const temporary = (response as { temporary_password?: unknown } | null)?.temporary_password;
      if (typeof temporary !== 'string' || !temporary) {
        // La password vecchia potrebbe già non valere più e quella nuova non c'è: la finestra resta
        // aperta e lo dice, così lo staff riprova invece di lasciare l'utente fuori
        this.error.set(this.texts.genericError);
        return;
      }
      this.pending.set(null);
      this.showPassword(temporary, pending.row);
      return;
    }
    this.pending.set(null);
    this.toasts.add({ severity: 'success', summary: this.doneText(pending), life: TOAST_LIFE });
    this.crud()?.reload({ restoreFocus: true });
  }

  private failed(pending: Pending<T>, err: unknown): void {
    this.busy.set(false);
    const { status, error } = (err ?? {}) as { status?: number; error?: unknown };
    const body = (error && typeof error === 'object' ? error : {}) as Record<string, unknown>;
    const detail = typeof body['detail'] === 'string' ? body['detail'] : '';
    if (
      pending.step === 'ask' &&
      ((pending.kind === 'delete' && status === 409 && body['code'] === 'user_has_traces') ||
        // Il 409 del reset ha solo `detail`: l'utente ha l'email e può recuperare la password da solo
        (pending.kind === 'reset' && status === 409))
    ) {
      this.pending.set({
        ...pending,
        step: pending.kind === 'delete' ? 'traces' : 'lastResort',
        detail,
      });
      return;
    }
    this.error.set(fmcErrorDetail(err) ?? this.texts.genericError);
  }

  // --- Testi delle finestre --------------------------------------------------------------------

  private isTracesOfDisabled(pending: Pending<T>): boolean {
    return pending.kind === 'delete' && pending.step === 'traces' && !pending.row.is_active;
  }

  private doneText(pending: Pending<T>): string {
    const t = this.texts;
    switch (pending.kind) {
      case 'enable':
        return t.enableDone;
      case 'disable':
        return t.disableDone;
      case 'delete':
        return pending.step === 'traces' ? t.disableDone : t.deleteDone;
      default:
        return t.mfaResetDone;
    }
  }

  private confirmView(pending: Pending<T> | null): ConfirmView {
    const t = this.texts;
    if (!pending) return { header: '', message: '', confirmLabel: t.close, danger: false };
    const values = { name: this.nameOf(pending.row), detail: pending.detail };
    const say = (template: string): string => fmcTableFormat(template, values);
    switch (pending.kind) {
      case 'disable':
        return {
          header: say(t.disableTitle),
          message: say(t.disableMessage),
          confirmLabel: t.disableConfirm,
          danger: true,
        };
      case 'enable':
        return {
          header: say(t.enableTitle),
          message: say(t.enableMessage),
          confirmLabel: t.enableConfirm,
          danger: false,
        };
      case 'delete':
        if (this.isTracesOfDisabled(pending)) {
          return {
            header: say(t.tracesTitle),
            message: say(t.tracesDisabledMessage),
            confirmLabel: t.close,
            danger: false,
          };
        }
        if (pending.step === 'traces') {
          return {
            header: say(t.tracesTitle),
            message: say(t.tracesMessage),
            confirmLabel: t.disableConfirm,
            danger: true,
          };
        }
        return {
          header: say(t.deleteTitle),
          message: say(t.deleteMessage),
          confirmLabel: t.deleteConfirm,
          danger: true,
        };
      case 'reset':
        if (pending.step === 'lastResort') {
          return {
            header: say(t.resetLastResortTitle),
            message: say(t.resetLastResortMessage),
            confirmLabel: t.resetLastResortConfirm,
            danger: true,
          };
        }
        return {
          header: say(t.resetTitle),
          message: say(t.resetMessage),
          confirmLabel: t.resetConfirm,
          danger: true,
        };
      case 'mfa':
        return {
          header: say(t.mfaResetTitle),
          message: say(t.mfaResetMessage),
          confirmLabel: t.mfaResetConfirm,
          danger: false,
        };
    }
  }

  /** Il nome dell'utente nelle finestre: `userName` del progetto, o il campo di accesso. */
  private nameOf(row: object): string {
    const given = this.config().userName?.(row as T);
    if (given) return given;
    const fields = row as Record<string, unknown>;
    for (const key of [this.login()?.field ?? 'email', 'username', 'email']) {
      const value = fields[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return '';
  }

  // --- Password provvisoria --------------------------------------------------------------------

  private showPassword(temporary: string, row: object): void {
    this.passwordUser.set(this.nameOf(row));
    this.password.set(temporary);
  }

  /** La finestra chiede di chiudere (o la pagina muore): la password sparisce da qui. */
  protected closePassword(): void {
    this.password.set(null);
    this.passwordUser.set('');
  }

  /** A finestra chiusa il focus non resta sul corpo della pagina: la pagina di gestione lo riporta. */
  protected restoreFocus(): void {
    this.crud()?.restoreFocus();
  }
}
