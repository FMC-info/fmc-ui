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
import { RouterLink } from '@angular/router';
import { fmcLoginFieldState } from '@fmc/ui/auth';
import { FMC_AUTH_PAGES, FmcAuthApi, fmcAuthPaths } from '@fmc/ui/auth-session';
import { FmcTextField } from '@fmc/ui/form';
import { FMC_AUTH_PAGES_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcAuthCard } from './auth-card';
import { isThrottled, transportText } from './page-logic';

/** Request of the reset link: the answer is the same for every account (AU13, U26). */
@Component({
  selector: 'fmc-recovery-page',
  imports: [ReactiveFormsModule, RouterLink, FmcAuthCard, FmcTextField, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-auth-card [heading]="t.recoveryTitle" [subtitle]="subtitle()">
      <div role="status">
        @if (sent()) {
          <div class="alert alert-success alert-soft fmc-auth-outcome">
            <p>{{ field()?.recoverySent }}</p>
          </div>
        }
      </div>

      @if (!sent()) {
        @if (field()) {
          <form class="fmc-auth-fields" [formGroup]="form" (ngSubmit)="submit()">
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

            <button
              type="submit"
              class="btn btn-primary btn-lg fmc-auth-submit"
              [fmcTip]="t.recoverySubmitTip"
              [disabled]="loading()"
            >
              @if (loading()) {
                <span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
                {{ t.recoverySubmitting }}
              } @else {
                {{ t.recoverySubmit }}
              }
            </button>
          </form>
        } @else if (fieldState.failed()) {
          <div class="fmc-auth-step fmc-auth-fields">
            <div class="alert alert-error alert-soft fmc-auth-alert" role="alert">
              {{ t.loginFieldFailed }}
            </div>
            <button
              type="button"
              id="fmc-recovery-retry"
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
      }

      <p class="fmc-auth-back">
        <a class="link link-primary fmc-auth-link" [routerLink]="loginLink">{{ t.backToLogin }}</a>
      </p>
    </fmc-auth-card>
  `,
})
export class FmcRecoveryPage {
  private readonly api = inject(FmcAuthApi);
  private readonly config = inject(FMC_AUTH_PAGES);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly t = inject(FMC_AUTH_PAGES_TEXTS);
  protected readonly loginLink = `/${fmcAuthPaths(this.config).login}`;

  protected readonly fieldState = fmcLoginFieldState(this.config.context);
  protected readonly field = this.fieldState.view;
  protected readonly loginId = computed(() => `fmc-recovery-${this.field()?.field}`);
  protected readonly loading = signal(false);
  protected readonly sent = signal(false);
  protected readonly subtitle = computed(() =>
    this.sent() ? '' : (this.field()?.recoveryIntro ?? ''),
  );

  protected readonly form = new FormGroup({
    login: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  private readonly errorMessage = signal('');
  // «Try again» was pressed: its button goes away, so the focus goes to what comes in its place
  private retried = false;
  // «Send» found the field empty; gone as soon as the form is valid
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
      untracked(() => this.focus(found ? this.loginId() : 'fmc-recovery-retry'));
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

  protected submit(): void {
    const field = this.field();
    if (!field || this.loading()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.invalid.set(true);
      this.focus(this.loginId());
      return;
    }
    this.loading.set(true);
    this.errorMessage.set('');

    const { login } = this.form.getRawValue();
    this.api.requestReset({ [field.field]: login }, this.config.context?.()).subscribe({
      next: () => {
        this.loading.set(false);
        this.sent.set(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(
          isThrottled(error)
            ? this.t.throttled
            : (transportText(error, this.t) ?? this.t.genericError),
        );
      },
    });
  }

  private focus(id: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus(), {
      injector: this.injector,
    });
  }
}
