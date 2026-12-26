import type { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  type Signal,
} from '@angular/core';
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
  fmcUserEmailChanges,
  fmcUserRestrictions,
  fmcUsersColumns,
  fmcUsersFilters,
} from './users-logic';
import { FmcTemporaryPassword } from './temporary-password';
import type { FmcCurrentUser, FmcUserRow, FmcUsersConfig } from './users-types';

// U25/AU13/UI65 users panel on `fmc-crud-page`; one confirm dialog driven by the `pending` signal

const DISABLE = 'fmc-users-disable';
const ENABLE = 'fmc-users-enable';
const RESET = 'fmc-users-reset-password';
const MFA = 'fmc-users-mfa-reset';

type Kind = 'disable' | 'enable' | 'delete' | 'reset' | 'mfa';
/** `traces`: delete refused because of traces; `lastResort`: reset of a user who can recover alone. */
type Step = 'ask' | 'traces' | 'lastResort';

interface Pending<T> {
  kind: Kind;
  step: Step;
  row: T;
  /** Reason written by the server, for the steps that show it. */
  detail: string;
}

interface ConfirmView {
  header: string;
  message: string;
  confirmLabel: string;
  confirmTip: string;
  danger: boolean;
}

let nextId = 0;

const ACTION_KINDS = new Map<string, Kind>([
  [DISABLE, 'disable'],
  [ENABLE, 'enable'],
  [RESET, 'reset'],
  [MFA, 'mfa'],
]);

/** First message of a DRF field error (a list of strings, or a string). */
function fieldMessage(value: unknown): string {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' ? first : '';
}

/** The actions that fmc-django (0.7.2) confirms with `current_password`, the password of who acts. */
const OWN_PASSWORD_KINDS = new Set<Kind>(['delete', 'reset']);

/** Users panel: `<fmc-users-page [currentUser]="me()" [config]="USERS" (saved)="…" />`. */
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
        [initialFilters]="initialFilters()"
        (saved)="onSaved($event)"
        (removeRequested)="ask('delete', $event)"
        (rowAction)="onRowAction($event)"
      />
    } @else {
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
      [confirmTip]="view().confirmTip"
      [cancelTip]="texts.cancelTip"
      [closeTip]="texts.closeTip"
      [danger]="view().danger"
      [busy]="busy()"
      [error]="error()"
      (confirmed)="confirm()"
      (cancelled)="cancel()"
      (hidden)="restoreFocus()"
    >
      @if (asksOwnPassword()) {
        <div
          class="fmc-users-own-password fmc-field"
          [class.fmc-field-invalid]="!!ownPasswordError()"
        >
          <label class="fmc-field-label" [for]="ownPasswordId">{{ texts.ownPasswordLabel }}</label>
          <input
            [id]="ownPasswordId"
            type="password"
            class="fmc-input"
            autocomplete="current-password"
            fmcDialogInitialFocus
            [value]="ownPassword()"
            [disabled]="busy()"
            [attr.aria-invalid]="ownPasswordError() ? 'true' : null"
            [attr.aria-describedby]="ownPasswordError() ? ownPasswordErrorId : null"
            (input)="typed($event)"
            (keydown.enter)="enter($event)"
          />
          @if (ownPasswordError()) {
            <p
              [id]="ownPasswordErrorId"
              class="fmc-users-own-password-error fmc-field-error"
              aria-live="assertive"
            >
              <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
              <span>{{ ownPasswordError() }}</span>
            </p>
          }
        </div>
      }
    </fmc-confirm-dialog>

    <fmc-temporary-password
      [password]="password()"
      [user]="passwordUser()"
      (closed)="closePassword()"
      (hidden)="restoreFocus()"
    />
  `,
})
export class FmcUsersPage<T extends FmcUserRow = FmcUserRow> {
  /** The signed-in user, for the hierarchy rules. */
  readonly currentUser = input.required<FmcCurrentUser | null>();
  readonly config = input<FmcUsersConfig<T>>({});
  /** Context of every request, for projects that show errors themselves. */
  readonly context = input<HttpContext | null>(null);
  /** U42: the filters the list opens with, from the address (as in `fmc-crud-page`). */
  readonly initialFilters = input<Readonly<Record<string, unknown>> | null | undefined>(null);

  /** After a form save: the row, never with `temporary_password`. */
  readonly saved = output<T>();
  /** A project row action without `action`: the host runs it. */
  readonly rowAction = output<FmcRowActionEvent<T>>();

  private readonly api = inject(FmcCrudApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toasts = inject(FmcToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly texts = inject(FMC_USERS_TEXTS);
  private readonly login = fmcLoginField();
  private readonly crud = viewChild<FmcCrudPage<T>>(FmcCrudPage);

  /** The open form has unsaved changes. */
  readonly unsavedChanges: Signal<boolean> = computed(() => this.crud()?.unsavedChanges() ?? false);

  private readonly path = computed(() => this.config().path ?? 'users/');

  // Does not read currentUser directly, or a session change would rebuild the form and reset the filters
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
        tip: t.actionDisableTip,
        icon: 'person-dash',
        variant: 'warning',
        visible: (row) => row.is_active,
        disabledReason: (row) => restrictions(row).toggleActive,
      },
      {
        key: ENABLE,
        label: t.actionEnable,
        tip: t.actionEnableTip,
        icon: 'person-check',
        variant: 'success',
        visible: (row) => !row.is_active,
        disabledReason: (row) => restrictions(row).toggleActive,
      },
      {
        key: RESET,
        label: t.actionResetPassword,
        tip: t.actionResetPasswordTip,
        icon: 'key',
        disabledReason: (row) => restrictions(row).resetPassword,
      },
      ...(config.mfaReset === false
        ? []
        : [
            {
              key: MFA,
              label: t.actionMfaReset,
              tip: t.actionMfaResetTip,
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
      newTip: t.newTip,
      columns: fmcUsersColumns(login, t, config.columns),
      filters: fmcUsersFilters(login, t, config),
      canCreate: config.canCreate !== false,
      // Delete has its own confirmations (traces): the crud page only emits
      externalDelete: true,
      paginated: true,
      pageSize: config.pageSize,
      defaultOrdering: config.defaultOrdering,
      form: {
        ...config.form,
        // A user created after the page was left has a password that nobody will see
        savedAway: (response) => {
          const { temporary_password: temporary, ...row } = (response ?? {}) as Record<
            string,
            unknown
          >;
          // The project is told as with `(saved)`: never with the password
          let own: string | null | undefined | void;
          try {
            own = config.form?.savedAway?.(row);
          } catch {
            // That the password is lost is said all the same. Nothing is logged: these sources never
            // write to the console (users-sources.spec.ts)
          }
          if (typeof temporary !== 'string' || !temporary) return own;
          return own ? `${t.passwordLost} ${own}` : t.passwordLost;
        },
        lockedFieldsFor: (record) => [
          ...fmcLockedUserFields(this.currentUser(), record, login.field),
          ...(config.form?.lockedFieldsFor?.(record) ?? []),
        ],
        // AU13: the email receives the recovery link; on oneself it is locked, so it never changes here
        ownPassword: {
          name: 'current_password',
          label: t.ownPasswordLabel,
          requiredText: t.ownPasswordRequired,
          when: fmcUserEmailChanges,
        },
      },
      table: {
        editDisabledReason: (row) => restrictions(row).edit,
        deleteDisabledReason: (row) => restrictions(row).remove,
      },
      rowActions,
    };
  });

  protected readonly pending = signal<Pending<T> | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly view = computed<ConfirmView>(() => this.confirmView(this.pending()));

  // U25/AU13: the temp password lives only here, cleared on close and destroy; never logged or emitted
  protected readonly password = signal<string | null>(null);
  protected readonly passwordUser = signal('');

  // AU13: delete and reset ask the password of who acts; it lives only while the window is open
  protected readonly ownPassword = signal('');
  protected readonly ownPasswordError = signal('');
  protected readonly ownPasswordId = `fmc-users-own-password-${++nextId}`;
  protected readonly ownPasswordErrorId = `${this.ownPasswordId}-error`;
  protected readonly asksOwnPassword = computed(() => {
    const pending = this.pending();
    return pending !== null && pending.step !== 'traces' && OWN_PASSWORD_KINDS.has(pending.kind);
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.forgetOwnPassword();
      this.closePassword();
    });
  }

  protected typed(event: Event): void {
    this.ownPassword.set((event.target as HTMLInputElement).value);
    this.ownPasswordError.set('');
  }

  protected enter(event: Event): void {
    event.preventDefault();
    // An Enter that closes an IME composition is not a confirmation of a destructive action
    if (!(event as KeyboardEvent).isComposing) this.confirm();
  }

  private forgetOwnPassword(): void {
    this.ownPassword.set('');
    this.ownPasswordError.set('');
  }

  protected onSaved(response: unknown): void {
    const { temporary_password: temporary, ...row } = (response ?? {}) as Record<string, unknown>;
    if (typeof temporary === 'string' && temporary) this.showPassword(temporary, row);
    this.saved.emit(row as unknown as T);
  }

  protected onRowAction(event: FmcRowActionEvent<T>): void {
    const kind = ACTION_KINDS.get(event.action.key);
    if (kind) this.ask(kind, event.row);
    else this.rowAction.emit(event);
  }

  protected ask(kind: Kind, row: T): void {
    if (this.busy()) return;
    this.error.set('');
    this.forgetOwnPassword();
    const step: Step = kind === 'reset' && row.email ? 'lastResort' : 'ask';
    this.pending.set({ kind, step, row, detail: '' });
  }

  protected cancel(): void {
    if (this.busy()) return;
    this.pending.set(null);
    this.error.set('');
    this.forgetOwnPassword();
  }

  protected confirm(): void {
    const pending = this.pending();
    if (!pending || this.busy()) return;
    if (this.isTracesOfDisabled(pending)) {
      this.cancel();
      return;
    }
    if (this.asksOwnPassword() && !this.ownPassword()) {
      this.ownPasswordError.set(this.texts.ownPasswordRequired);
      this.focusOwnPassword();
      return;
    }
    this.busy.set(true);
    this.error.set('');
    const name = this.nameOf(pending.row);
    // A write is not cancelled with the page: once left, a toast says where it ended
    this.send(pending).subscribe({
      next: (response) => {
        if (this.destroyRef.destroyed) this.doneElsewhere(pending, name, response);
        else this.succeeded(pending, response);
      },
      error: (err: unknown) => {
        if (this.destroyRef.destroyed) {
          this.toasts.addForRecord(name, { severity: 'error', summary: this.reasonOf(err) });
        } else this.failed(pending, err);
      },
    });
  }

  private doneElsewhere(pending: Pending<T>, name: string, response: unknown): void {
    if (pending.kind !== 'reset') {
      this.toasts.addForRecord(name, { severity: 'success', summary: this.doneText(pending) });
      return;
    }
    // The password is shown in its window or nowhere: here only that it has to be reset again
    const temporary = (response as { temporary_password?: unknown } | null)?.temporary_password;
    const lost = typeof temporary === 'string' && !!temporary;
    this.toasts.addForRecord(name, {
      severity: lost ? 'warn' : 'error',
      summary: lost ? this.texts.passwordLost : this.texts.genericError,
    });
  }

  /** What the server says of a refusal, or the generic text. */
  private reasonOf(err: unknown): string {
    const { status, error } = (err ?? {}) as { status?: number; error?: unknown };
    const body = (error && typeof error === 'object' ? error : {}) as Record<string, unknown>;
    const detail = typeof body['detail'] === 'string' ? body['detail'].trim() : '';
    // 429 of the limit of the password (D22): the server says how long to wait
    const throttled = status === 429 ? detail : '';
    return (
      fieldMessage(body['current_password']) ||
      throttled ||
      (fmcErrorDetail(err) ?? this.texts.genericError)
    );
  }

  private send(pending: Pending<T>): Observable<unknown> {
    const path = this.path();
    const id = pending.row.id;
    const context = this.context() ?? undefined;
    const own = { current_password: this.ownPassword() };
    switch (pending.kind) {
      case 'enable':
        return this.api.update(path, id, { is_active: true }, context);
      case 'disable':
        return this.api.update(path, id, { is_active: false }, context);
      case 'delete':
        // With traces the delete is not repeated: the user is disabled
        return pending.step === 'traces'
          ? this.api.update(path, id, { is_active: false }, context)
          : this.api.remove(path, id, context, own);
      case 'reset':
        // The last resort in one request with the password: one attempt of the limit, not two
        return this.api.action(
          path,
          id,
          'reset-password',
          pending.step === 'lastResort' ? { confirm: true, ...own } : own,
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
        // A reset answered without a password must say so: the old one may already be invalid
        this.error.set(this.texts.genericError);
        return;
      }
      this.pending.set(null);
      this.forgetOwnPassword();
      this.showPassword(temporary, pending.row);
      return;
    }
    this.pending.set(null);
    this.forgetOwnPassword();
    // U10: in the one message of the list, which clears it at the next action
    this.crud()?.showOutcome({ severity: 'success', summary: this.doneText(pending) });
    this.crud()?.reload({ restoreFocus: true });
  }

  private failed(pending: Pending<T>, err: unknown): void {
    this.busy.set(false);
    const { status, error } = (err ?? {}) as { status?: number; error?: unknown };
    const body = (error && typeof error === 'object' ? error : {}) as Record<string, unknown>;
    const detail = typeof body['detail'] === 'string' ? body['detail'] : '';
    const wrongPassword = fieldMessage(body['current_password']);
    if (status === 400 && wrongPassword && this.asksOwnPassword()) {
      // A wrong password: under the field, which empties; the window stays for another try
      this.ownPassword.set('');
      this.ownPasswordError.set(wrongPassword);
      this.focusOwnPassword();
      return;
    }
    if (pending.kind === 'delete' && status === 409 && body['code'] === 'user_has_traces') {
      // Disabling does not ask the password: it is not kept for a request that does not need it
      this.forgetOwnPassword();
    }
    if (
      pending.step === 'ask' &&
      ((pending.kind === 'delete' && status === 409 && body['code'] === 'user_has_traces') ||
        // AU13: the 409 of the reset has no `code`; here only if the email was added after the list was read
        (pending.kind === 'reset' && status === 409))
    ) {
      this.pending.set({
        ...pending,
        step: pending.kind === 'delete' ? 'traces' : 'lastResort',
        detail,
      });
      return;
    }
    // 429 of the limit of the password (D22): the server says how long to wait
    const throttled = status === 429 && detail.trim() ? detail : null;
    this.error.set(throttled ?? fmcErrorDetail(err) ?? this.texts.genericError);
  }

  private focusOwnPassword(): void {
    // A task, not afterNextRender: the same error twice renders nothing, and the field must be enabled
    setTimeout(() =>
      this.host.nativeElement.querySelector<HTMLElement>(`#${this.ownPasswordId}`)?.focus(),
    );
  }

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
    if (!pending) {
      return {
        header: '',
        message: '',
        confirmLabel: t.close,
        confirmTip: t.closeTip,
        danger: false,
      };
    }
    const values = { name: this.nameOf(pending.row), detail: pending.detail };
    const say = (template: string): string => fmcTableFormat(template, values);
    switch (pending.kind) {
      case 'disable':
        return {
          header: say(t.disableTitle),
          message: say(t.disableMessage),
          confirmLabel: t.disableConfirm,
          confirmTip: t.disableConfirmTip,
          danger: true,
        };
      case 'enable':
        return {
          header: say(t.enableTitle),
          message: say(t.enableMessage),
          confirmLabel: t.enableConfirm,
          confirmTip: t.enableConfirmTip,
          danger: false,
        };
      case 'delete':
        if (this.isTracesOfDisabled(pending)) {
          return {
            header: say(t.tracesTitle),
            message: say(t.tracesDisabledMessage),
            confirmLabel: t.close,
            confirmTip: t.closeTip,
            danger: false,
          };
        }
        if (pending.step === 'traces') {
          return {
            header: say(t.tracesTitle),
            message: say(t.tracesMessage),
            confirmLabel: t.disableConfirm,
            confirmTip: t.disableConfirmTip,
            danger: true,
          };
        }
        return {
          header: say(t.deleteTitle),
          message: say(t.deleteMessage),
          confirmLabel: t.deleteConfirm,
          confirmTip: t.deleteConfirmTip,
          danger: true,
        };
      case 'reset':
        if (pending.step === 'lastResort') {
          return {
            header: say(t.resetLastResortTitle),
            message: say(t.resetLastResortMessage),
            confirmLabel: t.resetLastResortConfirm,
            confirmTip: t.resetConfirmTip,
            danger: true,
          };
        }
        return {
          header: say(t.resetTitle),
          message: say(t.resetMessage),
          confirmLabel: t.resetConfirm,
          confirmTip: t.resetConfirmTip,
          danger: true,
        };
      case 'mfa':
        return {
          header: say(t.mfaResetTitle),
          message: say(t.mfaResetMessage),
          confirmLabel: t.mfaResetConfirm,
          confirmTip: t.mfaResetConfirmTip,
          danger: false,
        };
    }
  }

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

  private showPassword(temporary: string, row: object): void {
    this.passwordUser.set(this.nameOf(row));
    this.password.set(temporary);
  }

  protected closePassword(): void {
    this.password.set(null);
    this.passwordUser.set('');
  }

  protected restoreFocus(): void {
    this.crud()?.restoreFocus();
  }
}
