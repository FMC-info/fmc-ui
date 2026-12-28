import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { fmcLoginFieldState, FmcPasswordChecklist, ɵFmcAuthConfigStore } from '@fmc/ui/auth';
import {
  FMC_AUTH_PAGES,
  FMC_AUTH_SESSION,
  FMC_PROFILE,
  FmcAuthApi,
  fmcAuthPaths,
} from '@fmc/ui/auth-session';
import {
  FmcMessage,
  FmcMessageState,
  FmcToastService,
  type FmcToastSeverity,
} from '@fmc/ui/feedback';
import { type FmcFieldError, FmcPasswordField } from '@fmc/ui/form';
import { FmcMfaManage } from '@fmc/ui/mfa';
import { FMC_PROFILE_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { fmcTrackUnsavedChanges } from '@fmc/ui/unsaved-changes';

type Field = 'current' | 'next' | 'confirm';

const ERROR_LIFE = 8000;

/**
 * The profile of the signed-in user (AU01): their data read only, the change of password with the
 * requirements of the backend, and the second factor when the site has it on or something of it is
 * still saved. Inside the layout of the site; the fields come from `FMC_PROFILE`, the session from
 * `FMC_AUTH_SESSION`.
 */
@Component({
  selector: 'fmc-profile-page',
  imports: [
    ReactiveFormsModule,
    FmcMessage,
    FmcPasswordField,
    FmcPasswordChecklist,
    FmcMfaManage,
    FmcTip,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="fmc-profile-head">
      <h1 class="fmc-profile-title">{{ t.title }}</h1>
      <p class="fmc-profile-subtitle">{{ twoStep() ? t.subtitleTwoStep : t.subtitle }}</p>
    </header>

    <fmc-message
      class="fmc-profile-message"
      [severity]="outcome.severity()"
      [summary]="outcome.summary()"
      [detail]="outcome.detail()"
      (closed)="outcome.clear()"
    />

    <div class="fmc-profile-cards">
      <section class="fmc-profile-card" aria-labelledby="fmc-profile-data-title">
        <h2 id="fmc-profile-data-title" class="fmc-profile-card-title">{{ t.dataTitle }}</h2>
        <dl class="fmc-profile-data">
          @for (field of fields(); track $index) {
            <dt>{{ field.label }}</dt>
            <dd>{{ field.value || '—' }}</dd>
          }
        </dl>
        @if (dataHelp(); as help) {
          <p class="fmc-profile-help">{{ help }}</p>
        }
      </section>

      <section class="fmc-profile-card" aria-labelledby="fmc-profile-change-title">
        <h2 id="fmc-profile-change-title" class="fmc-profile-card-title">{{ t.changeTitle }}</h2>

        <form [formGroup]="form" (ngSubmit)="changePassword()" novalidate>
          <div class="fmc-profile-fields">
            <fmc-password-field
              formControlName="current"
              fieldId="fmc-profile-current"
              autocomplete="current-password"
              required
              [label]="t.currentPasswordLabel"
              [error]="currentError()"
            />
            <fmc-password-field
              formControlName="next"
              fieldId="fmc-profile-new"
              autocomplete="new-password"
              required
              [label]="t.newPasswordLabel"
              [error]="newError()"
            />
            <fmc-password-checklist [value]="newValue()" />
            <fmc-password-field
              formControlName="confirm"
              fieldId="fmc-profile-confirm"
              autocomplete="new-password"
              required
              [label]="t.confirmPasswordLabel"
              [error]="confirmError()"
            />
            <p class="fmc-profile-hint">{{ t.changeHint }}</p>
          </div>

          <!-- U05, U41: the same bar as every sheet, as wide as the card -->
          <div class="fmc-form-actions">
            <button
              type="submit"
              class="btn btn-primary"
              [fmcTip]="t.changeSubmitTip"
              [disabled]="saving()"
            >
              @if (saving()) {
                <span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
                {{ t.saving }}
              } @else {
                <i class="bi bi-key" aria-hidden="true"></i>
                {{ t.changeSubmit }}
              }
            </button>
          </div>
        </form>
      </section>

      <fmc-mfa-manage class="fmc-profile-card" hideUnavailable />
    </div>
  `,
})
export class FmcProfilePage {
  private readonly session = inject(FMC_AUTH_SESSION);
  private readonly profile = inject(FMC_PROFILE);
  private readonly pages = inject(FMC_AUTH_PAGES);
  private readonly api = inject(FmcAuthApi);
  private readonly router = inject(Router);
  private readonly toasts = inject(FmcToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly t = inject(FMC_PROFILE_TEXTS);

  protected readonly fields = computed(() => {
    const user = this.session.user();
    return user ? this.profile.fields(user) : [];
  });

  // A session is open here: an expired one must still lead to sign-in
  private readonly sessionContext = this.pages.sessionContext ?? this.pages.context;

  // Nothing is said of the login field until it is known: a wrong sentence would mislead
  private readonly login = fmcLoginFieldState(this.sessionContext);
  protected readonly dataHelp = computed(() => {
    const view = this.login.view();
    if (!view) return '';
    return view.field === 'email' ? this.t.dataHelpEmail : this.t.dataHelpUsername;
  });

  private readonly mfa = viewChild(FmcMfaManage);
  protected readonly twoStep = computed(() => this.mfa()?.shown() ?? false);

  protected readonly saving = signal(false);
  /** The message at the head (U10); an error stays until it is closed or the next change. */
  protected readonly outcome = new FmcMessageState();
  private readonly currentErrors = signal<string[]>([]);
  private readonly newErrors = signal<string[]>([]);
  private readonly mismatch = signal(false);
  /** Copy of the new password for the checklist; wiped with the form. */
  protected readonly newValue = signal('');

  protected readonly form = new FormGroup({
    current: new FormControl('', { nonNullable: true, validators: Validators.required }),
    next: new FormControl('', { nonNullable: true, validators: Validators.required }),
    confirm: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  constructor() {
    // Started here to carry the context, also with no read for the field: the checklist joins it
    void inject(ɵFmcAuthConfigStore).read(this.sessionContext?.());
    const { current, next, confirm } = this.form.controls;
    // A message describes the old value: cleared on edit; a mismatch depends on both fields
    current.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.currentErrors.set([]));
    next.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      this.newValue.set(value);
      this.newErrors.set([]);
      this.mismatch.set(false);
    });
    confirm.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.mismatch.set(false));
    // Trap: the form tells after its controls, so the errors above are already cleared here
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.settleHead());
    // U29: a password typed and not sent asks before leaving the page
    fmcTrackUnsavedChanges(() => this.form.dirty);
    this.destroyRef.onDestroy(() => this.wipe());
  }

  // The field writes one message of the server per line
  protected currentError(): FmcFieldError {
    if (this.currentErrors().length) return this.currentErrors();
    return this.missing('current') ? this.t.currentRequired : '';
  }

  protected newError(): FmcFieldError {
    if (this.newErrors().length) return this.newErrors();
    return this.missing('next') ? this.t.newRequired : '';
  }

  protected confirmError(): string {
    if (this.mismatch()) return this.t.mismatch;
    return this.missing('confirm') ? this.t.confirmRequired : '';
  }

  protected changePassword(): void {
    if (this.saving()) return;
    const { current, next, confirm } = this.form.getRawValue();
    // Each field says its own error at once; two values differ only when both are there
    this.mismatch.set(!!next && !!confirm && next !== confirm);
    if (this.form.invalid || this.mismatch()) {
      this.form.markAllAsTouched();
      this.tell('error', this.t.checkFields);
      this.focusFirstError();
      return;
    }

    this.saving.set(true);
    this.outcome.clear();
    this.currentErrors.set([]);
    this.newErrors.set([]);

    const since = this.toasts.mark();
    // A18: a write is not cancelled by leaving the page, and its outcome is still told
    this.api.setPassword(current, next, this.sessionContext?.()).subscribe({
      next: () => this.succeeded(since),
      error: (error: unknown) => this.refused(error, since),
    });
  }

  private succeeded(since: number): void {
    if (this.destroyRef.destroyed) this.tell('success', this.t.changed, undefined, since);
    // U29: the form is done, the way out to the sign-in must not ask about it
    this.wipe();
    // AU13: the server closed the session, so back to sign-in with the new password
    this.session.clear();
    void this.router
      .navigate([`/${fmcAuthPaths(this.pages).login}`], {
        queryParams: { notice: 'password-changed' },
      })
      .then((left) => {
        // Refused (backup codes on screen, «stay»): the change is done all the same, and said here
        if (left !== false) return;
        this.saving.set(false);
        this.tell('success', this.t.changed, undefined, since);
      });
  }

  private refused(error: unknown, since: number): void {
    if (this.destroyRef.destroyed) {
      const reason = this.transportText(error) ?? refusalReason(error);
      this.tell('error', this.t.notChanged, reason || undefined, since);
      return;
    }
    this.saving.set(false);
    if (error instanceof HttpErrorResponse && error.status === 429) {
      this.tell('error', this.t.throttled, undefined, since);
      return;
    }
    const current = fieldMessages(error, 'current_password');
    const next = fieldMessages(error, 'new_password');
    this.currentErrors.set(current);
    this.newErrors.set(next);
    if (current.length || next.length) this.focusFirstError();
    const head =
      current.length || next.length
        ? this.t.checkFields
        : (this.transportText(error) ?? this.t.genericError);
    this.tell('error', head, undefined, since);
  }

  /** U10: at the head and in a toast; once the page is left only the toast speaks. */
  private tell(severity: FmcToastSeverity, summary: string, detail?: string, since?: number): void {
    const left = this.destroyRef.destroyed;
    if (!left) this.outcome.show({ severity, summary, detail });
    // The same refusal twice in a row: the new toast replaces the old one, with its full life
    if (severity === 'error') {
      this.toasts
        .messages()
        .filter((m) => m.summary === summary && m.detail === detail)
        .forEach((m) => this.toasts.remove(m.id));
    }
    const life = severity === 'error' ? ERROR_LIFE : undefined;
    this.toasts.add({ severity, summary, detail, life, announce: left }, since);
  }

  // Only our own notice goes away with the fields right: a general error of the server stays
  private settleHead(): void {
    if (this.outcome.summary() !== this.t.checkFields) return;
    const marked = this.currentErrors().length || this.newErrors().length || this.mismatch();
    if (this.form.valid && !marked) this.outcome.clear();
  }

  // After the render: the fields say by then which one is in error, the first in the page wins
  private focusFirstError(): void {
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }

  private missing(field: Field): boolean {
    const control = this.form.controls[field];
    return control.touched && control.invalid;
  }

  /** Status 0 or 5xx, whose body is never shown; `null` otherwise. */
  private transportText(error: unknown): string | null {
    if (!(error instanceof HttpErrorResponse)) return null;
    if (error.status === 0) return this.t.networkError;
    return error.status >= 500 ? this.t.serverError : null;
  }

  private wipe(): void {
    this.form.reset({ current: '', next: '', confirm: '' }, { emitEvent: false });
    this.newValue.set('');
  }
}

/** DRF field messages of a 400, as a list. */
function fieldMessages(error: unknown, key: string): string[] {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400) return [];
  return messages(error.error, key);
}

/** The first thing a 4xx says of why, empty if nothing. */
function refusalReason(error: unknown): string {
  if (!(error instanceof HttpErrorResponse) || error.status < 400 || error.status >= 500) return '';
  const keys = ['current_password', 'new_password', 'detail'];
  return keys.flatMap((key) => messages(error.error, key))[0] ?? '';
}

function messages(body: unknown, key: string): string[] {
  if (!body || typeof body !== 'object') return [];
  const value = (body as Record<string, unknown>)[key];
  const list: unknown[] = Array.isArray(value) ? value : [value];
  return list.filter((item): item is string => typeof item === 'string' && !!item);
}
