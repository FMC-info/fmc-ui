import type { HttpContext } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map, of, switchMap } from 'rxjs';
import { fmcLoginFieldState } from '@fmc/ui/auth';
import {
  FMC_AUTH_PAGES,
  FMC_AUTH_SESSION,
  FmcAuthApi,
  fmcAuthPaths,
  fmcMustChangePassword,
  type FmcAuthSessionUser,
} from '@fmc/ui/auth-session';
import { FmcPasswordField, FmcTextField } from '@fmc/ui/form';
import { type FmcMfaLoginStep, FmcMfaSetup, FmcMfaVerify } from '@fmc/ui/mfa';
import { FMC_AUTH_PAGES_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcUnsavedChanges } from '@fmc/ui/unsaved-changes';
import { FmcAuthCard } from './auth-card';
import { safeReturnUrl, signInErrorText, transportText } from './page-logic';

const PASSWORD_ID = 'fmc-login-password';

/** Sign-in, with the second step and the mandatory setup of the second factor (AU01, AU02). */
@Component({
  selector: 'fmc-login-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    FmcAuthCard,
    FmcTextField,
    FmcPasswordField,
    FmcMfaVerify,
    FmcMfaSetup,
    FmcTip,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-auth-card [heading]="t.loginTitle">
      @if (mfaStep(); as step) {
        <div class="fmc-auth-step">
          @if (step.setup_required) {
            <fmc-mfa-setup
              [ticket]="step.ticket"
              [methods]="step.methods"
              [context]="stepContext"
              (done)="finishMfa()"
              (backToLogin)="backToLogin()"
            />
          } @else {
            <fmc-mfa-verify
              [ticket]="step.ticket"
              [methods]="step.methods"
              [context]="stepContext"
              (done)="finishMfa()"
              (backToLogin)="backToLogin()"
            />
          }
        </div>
      } @else if (field()) {
        <form class="fmc-auth-fields" [formGroup]="form" (ngSubmit)="submit()">
          @if (notice) {
            <div class="alert alert-success alert-soft fmc-auth-alert" role="status">
              {{ notice }}
            </div>
          }
          @if (head()) {
            <div class="alert alert-error alert-soft fmc-auth-alert" role="alert">
              {{ head() }}
            </div>
          }

          <fmc-text-field
            formControlName="login"
            required
            [fieldId]="loginId()"
            [type]="field()!.type"
            [label]="field()!.label"
            [autocomplete]="field()!.autocomplete"
            [error]="loginError()"
          />

          <fmc-password-field
            fieldId="fmc-login-password"
            formControlName="password"
            autocomplete="current-password"
            required
            [label]="t.passwordLabel"
            [placeholder]="t.passwordLabel"
            [error]="passwordError()"
          />

          <button
            type="submit"
            class="btn btn-primary btn-lg fmc-auth-submit"
            [fmcTip]="t.loginSubmitTip"
            [disabled]="loading()"
          >
            @if (loading()) {
              <span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
              {{ t.loginSubmitting }}
            } @else {
              {{ t.loginSubmit }}
            }
          </button>

          @if (legal) {
            <p class="fmc-auth-legal">
              {{ t.legalIntro }}
              @if (legal.cookies) {
                <a class="link" target="_blank" rel="noopener" [href]="legal.privacy">{{
                  t.privacyPolicy
                }}</a>
                {{ t.legalAnd }}
                <a class="link" target="_blank" rel="noopener" [href]="legal.cookies">{{
                  t.cookiePolicy
                }}</a>.
              } @else {
                <a class="link" target="_blank" rel="noopener" [href]="legal.privacy">{{
                  t.privacyPolicy
                }}</a>.
              }
            </p>
          }

          @if (recoveryLink) {
            <p class="fmc-auth-forgot">
              {{ t.forgotPassword }}
              <a class="link link-primary fmc-auth-link" [routerLink]="recoveryLink">{{
                t.recoverPassword
              }}</a>
            </p>
          }
        </form>
      } @else if (fieldState.failed()) {
        <div class="fmc-auth-step fmc-auth-fields">
          <div class="alert alert-error alert-soft fmc-auth-alert" role="alert">
            {{ t.loginFieldFailed }}
          </div>
          <button
            type="button"
            id="fmc-login-retry"
            class="btn btn-primary btn-lg fmc-auth-submit"
            [fmcTip]="t.retryTip"
            (click)="retry()"
          >
            {{ t.retry }}
          </button>
        </div>
      } @else {
        <div class="fmc-auth-step fmc-auth-wait" role="status">
          <span class="loading loading-spinner" aria-hidden="true"></span>
          <span class="sr-only">{{ t.loading }}</span>
        </div>
      }
    </fmc-auth-card>
  `,
})
export class FmcLoginPage {
  private readonly api = inject(FmcAuthApi);
  private readonly session = inject(FMC_AUTH_SESSION);
  private readonly config = inject(FMC_AUTH_PAGES);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly unsaved = inject(FmcUnsavedChanges);

  protected readonly t = inject(FMC_AUTH_PAGES_TEXTS);
  private readonly paths = fmcAuthPaths(this.config);

  protected readonly fieldState = fmcLoginFieldState(this.config.context);
  protected readonly field = this.fieldState.view;
  protected readonly loginId = computed(() => `fmc-login-${this.field()?.field}`);
  protected readonly loading = signal(false);
  protected readonly mfaStep = signal<FmcMfaLoginStep | null>(null);
  // Of the requests of the second step; written before the step that reads it is shown
  protected stepContext: HttpContext | undefined;
  protected readonly legal = this.config.legal?.privacy ? this.config.legal : null;
  protected readonly recoveryLink =
    this.config.recovery === false ? null : `/${this.paths.recovery}`;
  protected readonly notice =
    this.route.snapshot.queryParamMap.get('notice') === 'password-changed'
      ? this.t.passwordChanged
      : '';

  protected readonly form = new FormGroup({
    login: new FormControl('', { nonNullable: true, validators: Validators.required }),
    // AU09: only required, an old shorter password must still sign in
    password: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  private readonly errorMessage = signal('');
  // «Try again» was pressed: its button goes away, so the focus goes to what comes in its place
  private retried = false;
  // «Log in» found a field to fill; gone as soon as the form is valid
  private readonly invalid = signal(false);
  protected readonly head = computed(() =>
    this.invalid() ? this.t.checkFields : this.errorMessage(),
  );

  constructor() {
    this.form.statusChanges.pipe(takeUntilDestroyed()).subscribe((status) => {
      if (status === 'VALID') this.invalid.set(false);
    });
    // AU12: a username has no format, an email has
    effect(() => {
      if (this.field()?.field !== 'email') return;
      untracked(() => {
        this.form.controls.login.addValidators(Validators.email);
        this.form.controls.login.updateValueAndValidity();
      });
    });
    effect(() => {
      // Both read before the flag: a second failure must run this again
      const found = !!this.field();
      const failed = this.fieldState.failed();
      if (!this.retried || (!found && !failed)) return;
      this.retried = false;
      untracked(() => this.focus(found ? this.loginId() : 'fmc-login-retry'));
    });
  }

  protected retry(): void {
    this.retried = true;
    this.fieldState.retry();
  }

  protected loginError(): string {
    const control = this.form.controls.login;
    if (!control.touched || !control.hasError('required')) return '';
    return this.field()?.field === 'email' ? this.t.emailRequired : this.t.usernameRequired;
  }

  protected passwordError(): string {
    const control = this.form.controls.password;
    return control.touched && control.invalid ? this.t.passwordRequired : '';
  }

  protected submit(): void {
    const field = this.field();
    if (!field || this.loading()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.invalid.set(true);
      this.focus(this.form.controls.login.invalid ? this.loginId() : PASSWORD_ID);
      return;
    }
    this.loading.set(true);
    this.errorMessage.set('');

    const { login, password } = this.form.getRawValue();
    const context = this.config.context?.();
    this.api
      .login({ [field.field]: login, password }, context)
      .pipe(
        switchMap((step) =>
          step
            ? of({ step, user: null })
            : this.session.load(context).pipe(map((user) => ({ step: null, user }))),
        ),
      )
      .subscribe({
        next: ({ step, user }) => {
          if (step) {
            // AU02: right password, session still closed; the password leaves the form
            this.loading.set(false);
            this.form.controls.password.reset('');
            this.stepContext = context;
            this.mfaStep.set(step);
            return;
          }
          this.enter(user);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.errorMessage.set(signInErrorText(error, this.t));
        },
      });
  }

  /** U29: asked by the route of `fmcAuthRoutes`, so that codes shown once are not lost. */
  canLeave(): boolean | Promise<boolean> {
    return this.unsaved.confirmLeave();
  }

  /** Second step done: the session is open, as after a plain sign-in. */
  protected finishMfa(): void {
    this.session.load(this.config.context?.()).subscribe({
      next: (user) => this.enter(user),
      error: (error: unknown) => {
        this.errorMessage.set(transportText(error, this.t) ?? this.t.genericError);
        this.backToLogin();
      },
    });
  }

  protected backToLogin(): void {
    this.mfaStep.set(null);
  }

  private enter(user: FmcAuthSessionUser | null): void {
    // AU13: with a temporary password straight to the change page, the returnUrl is useless
    if (fmcMustChangePassword(user)) {
      void this.router.navigateByUrl(`/${this.paths.forcedChange}`);
      return;
    }
    const excluded = [this.paths.login, this.paths.recovery, this.paths.reset];
    const asked = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'), excluded);
    void this.router.navigateByUrl(asked ?? this.config.home ?? '/');
  }

  // After the render, so the message is already tied to the field when it is read
  private focus(id: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus(), {
      injector: this.injector,
    });
  }
}
