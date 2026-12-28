import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse, type HttpContext } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { FmcAuthApi } from '@fmc/ui/auth-session';
import { FmcToastService } from '@fmc/ui/feedback';
import { FmcPasswordField, ɵFMC_CARD_ACTIONS } from '@fmc/ui/form';
import { FMC_AUTH_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcPasswordChecklist } from './password-checklist';
import type { FmcPasswordRule } from './password-rules';

// Forced password change page (AU08); passwords live only in the form, wiped on success and on destroy

type Field = 'current' | 'next' | 'confirm';
type Messages = Partial<Record<Field, string>>;

const FIELDS: readonly Field[] = ['current', 'next', 'confirm'];
// As the toast of a refusal of the metadata form
const TOAST_LIFE = 4000;
// Fixed ids: projects and their tests look the fields up by them
const IDS: Record<Field, string> = {
  current: 'fmc-forced-current',
  next: 'fmc-forced-new',
  confirm: 'fmc-forced-confirm',
};
const SERVER_FIELDS: readonly (readonly [string, Field])[] = [
  ['current_password', 'current'],
  ['new_password', 'next'],
];

@Component({
  selector: 'fmc-forced-password-change',
  imports: [ReactiveFormsModule, NgTemplateOutlet, FmcPasswordField, FmcPasswordChecklist, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .fmc-auth-page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      box-sizing: border-box;
      width: 100%;
      max-width: 28rem;
      min-width: 0;
      margin-inline: auto;
      padding: 1.5rem 1rem;
      color: var(--brand-text);
      overflow-wrap: anywhere;
    }
    .fmc-auth-page p {
      margin: 0;
    }
    .fmc-auth-title {
      margin: 0;
      font-family: var(--brand-font-heading);
      font-size: 1.5rem;
      font-weight: 700;
      line-height: 1.25;
      color: var(--brand-dark);
    }
    .fmc-auth-title:focus {
      outline: none;
    }
    .fmc-auth-form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      min-width: 0;
    }
  `,
  template: `
    <section class="fmc-auth-page" aria-labelledby="fmc-forced-title">
      <h1 id="fmc-forced-title" class="fmc-auth-title" tabindex="-1">{{ t.changeTitle }}</h1>

      @if (done()) {
        <div class="alert alert-success alert-soft" role="status">
          <i class="bi bi-check-circle" aria-hidden="true"></i>
          <span>{{ t.changed }}</span>
        </div>
      } @else {
        <p>{{ t.changeIntro }}</p>

        @if (alert(); as message) {
          <div class="alert alert-error alert-soft" role="alert">
            <i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
            <span>{{ message }}</span>
          </div>
        }

        <form
          class="fmc-auth-form"
          [formGroup]="form"
          [attr.aria-busy]="busy() || null"
          (ngSubmit)="submit()"
          novalidate
        >
          <fmc-password-field
            formControlName="current"
            fieldId="fmc-forced-current"
            autocomplete="current-password"
            required
            [label]="t.currentPasswordLabel"
            [error]="messages().current"
          />
          <fmc-password-field
            formControlName="next"
            fieldId="fmc-forced-new"
            autocomplete="new-password"
            required
            [label]="t.newPasswordLabel"
            [error]="messages().next"
          />
          <fmc-password-checklist [value]="newValue()" [rules]="rules()" />
          <fmc-password-field
            formControlName="confirm"
            fieldId="fmc-forced-confirm"
            autocomplete="new-password"
            required
            [label]="t.confirmPasswordLabel"
            [error]="messages().confirm"
          />

          <ng-template #signOutAction>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              [disabled]="signingOut()"
              [fmcTip]="t.signOutTip"
              (click)="signOut.emit()"
            >
              {{ t.signOut }}
            </button>
          </ng-template>
          <ng-template #submitAction>
            <button
              type="submit"
              class="btn btn-primary btn-sm"
              [disabled]="busy()"
              [fmcTip]="t.changeSubmitTip"
            >
              @if (busy()) {
                <span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
              }
              {{ t.changeSubmit }}
            </button>
          </ng-template>
          <!-- In a card stacked, the primary first; elsewhere the bar, the primary last -->
          <div
            class="fmc-auth-actions"
            [class.fmc-form-actions]="!inCard"
            [class.fmc-auth-stack]="inCard"
          >
            <ng-container [ngTemplateOutlet]="inCard ? submitAction : signOutAction" />
            <ng-container [ngTemplateOutlet]="inCard ? signOutAction : submitAction" />
          </div>
        </form>
      }
    </section>
  `,
})
export class FmcForcedPasswordChange {
  /** Requirements shown under the new password (UI51); not given, the ones of the backend. */
  readonly rules = input<readonly FmcPasswordRule[] | null | undefined>(null);
  /** Context of the requests, so the project's interceptors recognise them. */
  readonly context = input<HttpContext | null>(null);
  /** The project is closing the session: sign-out is disabled. */
  readonly signingOut = input(false);

  /** Password changed: the server closed the session, the project goes to sign-in. */
  readonly changed = output<void>();
  /** Sign-out request, run by the project. */
  readonly signOut = output<void>();

  private readonly api = inject(FmcAuthApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly t = inject(FMC_AUTH_TEXTS);
  protected readonly inCard = inject(ɵFMC_CARD_ACTIONS);
  private readonly toasts = inject(FmcToastService);
  // The head message is about the fields, and goes when they are all right
  private refusedFields = false;
  // The last toast there was at submit: what comes later may have told its outcome
  private toastsBefore = -1;
  protected readonly form = new FormGroup({
    current: new FormControl('', { nonNullable: true }),
    next: new FormControl('', { nonNullable: true }),
    confirm: new FormControl('', { nonNullable: true }),
  });
  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly alert = signal<string | null>(null);
  /** Copy of the new password for the checklist; wiped with the form. */
  protected readonly newValue = signal('');

  // Nothing is flagged before the first submit
  private readonly attempted = signal(false);
  private readonly clientErrors = signal<Messages>({});
  private readonly serverErrors = signal<Messages>({});
  // The server error wins over the local one for the same field
  protected readonly messages = computed<Messages>(() => ({
    ...this.clientErrors(),
    ...this.serverErrors(),
  }));

  constructor() {
    for (const field of FIELDS) {
      this.form.controls[field].valueChanges
        .pipe(takeUntilDestroyed())
        .subscribe(() => this.edited(field));
    }
    this.destroyRef.onDestroy(() => this.wipe());
  }

  protected submit(): void {
    // One submit at a time: Enter and click together must not send two requests
    if (this.busy() || this.done()) return;
    this.attempted.set(true);
    this.alert.set(null);
    this.refusedFields = false;
    this.toastsBefore = this.lastToast();
    this.serverErrors.set({});
    const errors = this.check();
    this.clientErrors.set(errors);
    const first = FIELDS.find((field) => errors[field]);
    if (first) {
      this.refuseFields(first);
      return;
    }
    this.send();
  }

  /** U10: an error on a field comes with the message at the head and a toast. */
  private refuseFields(first: Field): void {
    this.refusedFields = true;
    this.say(this.t.checkFields);
    this.focus(first);
  }

  /** The message at the head announces the words: the toast with them is only visual. */
  private say(message: string): void {
    this.alert.set(message);
    // An interceptor of the project may have told the failure of this request already
    const told = this.toasts
      .messages()
      .some((m) => m.severity === 'error' && m.id > this.toastsBefore);
    if (told) return;
    this.toasts.add({ severity: 'error', summary: message, life: TOAST_LIFE, announce: false });
  }

  private lastToast(): number {
    return this.toasts.messages().at(-1)?.id ?? -1;
  }

  private send(): void {
    const { current, next } = this.form.getRawValue();
    this.busy.set(true);
    this.api
      .setPassword(current, next, this.context() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // `next`, not `complete`: takeUntilDestroyed completes the stream and that is not a success
        next: () => this.succeed(),
        error: (error: unknown) => this.refused(error),
      });
  }

  private succeed(): void {
    this.wipe();
    this.busy.set(false);
    this.done.set(true);
    // The form disappears with the focus inside: the title takes it
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('h1')?.focus(), {
      injector: this.injector,
    });
    this.changed.emit();
  }

  private refused(error: unknown): void {
    this.busy.set(false);
    // -1: not an HTTP response, neither network (0) nor a body to show
    const status = error instanceof HttpErrorResponse ? error.status : -1;
    const body: unknown = error instanceof HttpErrorResponse ? error.error : null;

    if (status === 400) {
      const fields: Messages = {};
      for (const [key, field] of SERVER_FIELDS) {
        const text = fieldMessages(body, key);
        if (text) fields[field] = text;
      }
      const first = FIELDS.find((field) => fields[field]);
      if (first) {
        this.serverErrors.set(fields);
        this.refuseFields(first);
        return;
      }
    }
    // The body of a 5xx or a proxy is never shown: it can name tables or paths
    const detail = status === 400 || status === 429 ? detailOf(body) : null;
    this.say(detail ?? (status === 0 ? this.t.networkError : this.t.genericError));
    // The disabled button lost the focus: give it back unless the user went elsewhere
    afterNextRender(
      () => {
        const active = document.activeElement;
        if (active && active !== document.body) return;
        this.host.nativeElement.querySelector<HTMLElement>('button[type="submit"]')?.focus();
      },
      { injector: this.injector },
    );
  }

  private check(): Messages {
    const { current, next, confirm } = this.form.getRawValue();
    const errors: Messages = {};
    // UI51: the requirements are only a hint in the checklist; the backend decides
    if (!current) errors.current = this.t.currentRequired;
    if (!next) errors.next = this.t.newRequired;
    else if (next === current) errors.next = this.t.sameAsCurrent;
    if (!confirm) errors.confirm = this.t.confirmRequired;
    else if (confirm !== next) errors.confirm = this.t.mismatch;
    return errors;
  }

  private edited(field: Field): void {
    if (field === 'next') this.newValue.set(this.form.controls.next.value);
    if (this.serverErrors()[field]) {
      this.serverErrors.update((errors) => ({ ...errors, [field]: undefined }));
    }
    if (this.attempted()) this.clientErrors.set(this.check());
    if (this.refusedFields && !FIELDS.some((name) => this.messages()[name])) {
      this.refusedFields = false;
      this.alert.set(null);
    }
  }

  private focus(field: Field): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#${IDS[field]}`)?.focus();
  }

  private wipe(): void {
    this.form.reset({ current: '', next: '', confirm: '' }, { emitEvent: false });
    this.newValue.set('');
  }
}

/** DRF field messages (a list or one text) joined into one. */
function fieldMessages(body: unknown, key: string): string | null {
  if (!body || typeof body !== 'object') return null;
  const value = (body as Record<string, unknown>)[key];
  const list = Array.isArray(value) ? value : [value];
  const texts = list.filter((item): item is string => typeof item === 'string' && !!item.trim());
  return texts.length ? texts.join(' ') : null;
}

function detailOf(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const detail = (body as { detail?: unknown }).detail;
  return typeof detail === 'string' && detail.trim() ? detail : null;
}
