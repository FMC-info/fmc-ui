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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type { Subscription } from 'rxjs';
import { FmcPasswordChecklist, ɵFmcAuthConfigStore } from '@fmc/ui/auth';
import { FMC_AUTH_PAGES, FmcAuthApi, fmcAuthPaths } from '@fmc/ui/auth-session';
import { FmcPasswordField } from '@fmc/ui/form';
import { FMC_AUTH_PAGES_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcAuthCard } from './auth-card';
import {
  CATALOG_LINK,
  fieldErrors,
  isThrottled,
  OPENED_LINK_FRAGMENT,
  parseResetLink,
  type ResetLink,
  transportText,
} from './page-logic';

const NEXT_ID = 'fmc-reset-new';
const CONFIRM_ID = 'fmc-reset-confirm';

/** The page of the link of the reset email: the new password, twice (AU05, AU13). */
@Component({
  selector: 'fmc-reset-password-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    FmcAuthCard,
    FmcPasswordField,
    FmcPasswordChecklist,
    FmcTip,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-auth-card [heading]="t.resetTitle" [subtitle]="link() ? t.resetIntro : ''">
      @if (!link()) {
        <div class="alert alert-error alert-soft fmc-auth-outcome" role="alert">
          <div>
            <strong>{{ t.resetInvalidLink }}</strong>
            <p>{{ t.resetInvalidHint }}</p>
          </div>
        </div>
        @if (recoveryLink) {
          <p class="fmc-auth-back">
            <a
              id="fmc-reset-again"
              class="link link-primary fmc-auth-link"
              [routerLink]="recoveryLink"
              >{{ t.resetAskAgain }}</a
            >
          </p>
        }
      } @else {
        <form class="fmc-auth-fields" [formGroup]="form" (ngSubmit)="submit()">
          @if (head()) {
            <div class="alert alert-error alert-soft fmc-auth-alert" role="alert">
              {{ head() }}
            </div>
          }

          <fmc-password-field
            fieldId="fmc-reset-new"
            formControlName="next"
            autocomplete="new-password"
            required
            [label]="t.resetNewLabel"
            [error]="nextError()"
          />
          <fmc-password-checklist [value]="newValue()" />
          <fmc-password-field
            fieldId="fmc-reset-confirm"
            formControlName="confirm"
            autocomplete="new-password"
            required
            [label]="t.resetConfirmLabel"
            [error]="confirmError()"
          />

          <button
            type="submit"
            class="btn btn-primary btn-lg fmc-auth-submit"
            [fmcTip]="t.resetSubmitTip"
            [disabled]="loading()"
          >
            @if (loading()) {
              <span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
              {{ t.resetSubmitting }}
            } @else {
              {{ t.resetSubmit }}
            }
          </button>
        </form>
      }

      <p class="fmc-auth-back">
        <a id="fmc-reset-back" class="link link-primary fmc-auth-link" [routerLink]="loginLink">{{
          t.backToLogin
        }}</a>
      </p>
    </fmc-auth-card>
  `,
})
export class FmcResetPasswordPage {
  private readonly api = inject(FmcAuthApi);
  private readonly configStore = inject(ɵFmcAuthConfigStore);
  private readonly config = inject(FMC_AUTH_PAGES);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly t = inject(FMC_AUTH_PAGES_TEXTS);
  private readonly paths = fmcAuthPaths(this.config);
  protected readonly loginLink = `/${this.paths.login}`;
  protected readonly recoveryLink =
    this.config.recovery === false ? null : `/${this.paths.recovery}`;

  // AU05: the link lives in memory only; null when missing, refused or after a reload
  protected readonly link = signal<ResetLink | null>(inject(CATALOG_LINK, { optional: true }));
  protected readonly loading = signal(false);
  /** Copy of the new password for the checklist. */
  protected readonly newValue = signal('');

  protected readonly form = new FormGroup({
    next: new FormControl('', { nonNullable: true, validators: Validators.required }),
    confirm: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  private readonly errorMessage = signal('');
  private readonly serverErrors = signal<readonly string[]>([]);
  private readonly mismatch = signal(false);
  // «Set the new password» found a field to fill; gone as soon as the form is valid
  private readonly invalid = signal(false);
  private sending: Subscription | null = null;
  // U10: an error under a field wins the head; the general one of the server comes back after
  protected readonly head = computed(() =>
    this.invalid() || this.mismatch() || this.serverErrors().length
      ? this.t.checkFields
      : this.errorMessage(),
  );

  constructor() {
    this.form.statusChanges.pipe(takeUntilDestroyed()).subscribe((status) => {
      if (status === 'VALID') this.invalid.set(false);
    });
    // A message describes the old value: cleared on edit; a mismatch depends on both fields
    const { next, confirm } = this.form.controls;
    next.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      this.newValue.set(value);
      this.serverErrors.set([]);
      this.mismatch.set(false);
    });
    confirm.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.mismatch.set(false));
    // Read on every navigation: the cleaned `#link` is not a link and keeps the one in memory
    this.route.fragment.pipe(takeUntilDestroyed()).subscribe((fragment) => {
      if (!fragment || fragment === OPENED_LINK_FRAGMENT) return;
      const link = parseResetLink(fragment);
      if (link) this.open(link);
      // AU05: a broken link leaves the address too, whatever secret it carries
      this.hideLink();
    });
  }

  protected nextError(): string | readonly string[] {
    if (this.serverErrors().length) return this.serverErrors();
    const control = this.form.controls.next;
    return control.touched && control.invalid ? this.t.resetNewRequired : '';
  }

  protected confirmError(): string {
    if (this.mismatch()) return this.t.resetMismatch;
    const control = this.form.controls.confirm;
    return control.touched && control.invalid ? this.t.resetConfirmRequired : '';
  }

  protected submit(): void {
    const link = this.link();
    if (!link || this.loading()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.invalid.set(true);
      this.focus(this.form.controls.next.invalid ? NEXT_ID : CONFIRM_ID);
      return;
    }
    const { next, confirm } = this.form.getRawValue();
    if (next !== confirm) {
      this.mismatch.set(true);
      this.focus(CONFIRM_ID);
      return;
    }
    this.loading.set(true);
    this.errorMessage.set('');
    this.serverErrors.set([]);
    this.sending = this.api
      .confirmReset(link.uid, link.token, next, this.config.context?.())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.backToSignIn(),
        error: (error: unknown) => this.refused(error),
      });
  }

  private open(link: ResetLink): void {
    // A18: the answer about the link before must not reach this one
    this.sending?.unsubscribe();
    this.loading.set(false);
    this.wipe();
    this.link.set(link);
    // Started here to carry the context of the pages; the checklist joins the same read
    void this.configStore.read(this.config.context?.());
  }

  // AU05: after the render, the router refuses a second navigation during the first one
  private hideLink(): void {
    afterNextRender(
      () =>
        void this.router.navigate([], {
          relativeTo: this.route,
          fragment: OPENED_LINK_FRAGMENT,
          queryParamsHandling: 'preserve',
          replaceUrl: true,
          scroll: 'manual',
        }),
      { injector: this.injector },
    );
  }

  private backToSignIn(): void {
    this.wipe();
    // The link is used: «back» must not return to its page
    void this.router.navigate([this.loginLink], {
      queryParams: { notice: 'password-changed' },
      replaceUrl: true,
    });
  }

  private refused(error: unknown): void {
    this.loading.set(false);
    // A refusal of uid or token is an expired or used link
    if (fieldErrors(error, 'token').length || fieldErrors(error, 'uid').length) {
      this.wipe();
      this.link.set(null);
      this.focus(this.recoveryLink ? 'fmc-reset-again' : 'fmc-reset-back');
      return;
    }
    const rules = fieldErrors(error, 'new_password');
    if (rules.length) {
      this.serverErrors.set(rules);
      this.focus(NEXT_ID);
      return;
    }
    this.errorMessage.set(
      isThrottled(error) ? this.t.throttled : (transportText(error, this.t) ?? this.t.genericError),
    );
    this.focusSubmit();
  }

  private wipe(): void {
    this.form.reset();
    this.serverErrors.set([]);
    this.mismatch.set(false);
    this.invalid.set(false);
    this.errorMessage.set('');
  }

  // After the render, so the message is already tied to the field when it is read
  private focus(id: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus(), {
      injector: this.injector,
    });
  }

  // The disabled button lost the focus: give it back unless the user went elsewhere
  private focusSubmit(): void {
    afterNextRender(
      () => {
        const active = document.activeElement;
        if (active && active !== document.body) return;
        this.host.nativeElement.querySelector<HTMLElement>('button[type="submit"]')?.focus();
      },
      { injector: this.injector },
    );
  }
}
