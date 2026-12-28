import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FmcForcedPasswordChange, ɵFmcAuthConfigStore } from '@fmc/ui/auth';
import { FMC_AUTH_PAGES, FMC_AUTH_SESSION, fmcAuthPaths } from '@fmc/ui/auth-session';
import { FmcToastService } from '@fmc/ui/feedback';
import { FMC_AUTH_PAGES_TEXTS } from '@fmc/ui/texts';
import { FmcAuthCard } from './auth-card';

const TOAST_LIFE = 8000;

/** Forced change of the temporary password, outside the layout of the site (AU13, U26). */
@Component({
  selector: 'fmc-forced-change-page',
  imports: [FmcAuthCard, FmcForcedPasswordChange],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-auth-card>
      <fmc-forced-password-change
        [context]="context"
        [signingOut]="signingOut()"
        (changed)="finishChange()"
        (signOut)="signOut()"
      />
    </fmc-auth-card>
  `,
})
export class FmcForcedChangePage {
  private readonly session = inject(FMC_AUTH_SESSION);
  private readonly config = inject(FMC_AUTH_PAGES);
  private readonly router = inject(Router);
  private readonly toasts = inject(FmcToastService);
  private readonly t = inject(FMC_AUTH_PAGES_TEXTS);

  // A session is open here: an expired one must still lead to sign-in
  private readonly sessionContext = this.config.sessionContext ?? this.config.context;
  protected readonly context = this.sessionContext?.() ?? null;
  protected readonly signingOut = signal(false);

  constructor() {
    // Started here to carry the context; the checklist joins the same read
    void inject(ɵFmcAuthConfigStore).read(this.context ?? undefined);
  }

  protected finishChange(): void {
    // U26: the server closed the session, so back to sign-in with the new password
    this.session.clear();
    void this.router.navigate([`/${fmcAuthPaths(this.config).login}`], {
      queryParams: { notice: 'password-changed' },
    });
  }

  protected signOut(): void {
    this.signingOut.set(true);
    this.session.signOut(this.sessionContext?.()).subscribe({
      error: () => {
        this.signingOut.set(false);
        this.toasts.add({ severity: 'error', summary: this.t.signOutFailed, life: TOAST_LIFE });
      },
    });
  }
}
