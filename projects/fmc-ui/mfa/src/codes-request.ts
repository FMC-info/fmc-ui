import { DestroyRef, inject, InjectionToken } from '@angular/core';
import { FmcToastService } from '@fmc/ui/feedback';
import type { FmcMfaTexts } from '@fmc/ui/texts';
import { FmcUnsavedChanges } from '@fmc/ui/unsaved-changes';

// Not public API

/** What `fmc-mfa-setup` asks of who hosts it. */
export interface FmcMfaSetupHost {
  /** Reads again what a request changed out of the sight of the set-up. */
  reload(): void;
  /** With codes left the backend makes no new ones for a method more. */
  hasCodes(): boolean;
}

export const FMC_MFA_SETUP_HOST = new InjectionToken<FmcMfaSetupHost>('fmcMfaSetupHost');

/** What the codes are to a request: the `first` ones, a `renewal`, or `kept` as they are. */
export type FmcCodesAtStake = 'first' | 'renewal' | 'kept';

/** No answer, or a failed server: what the request did cannot be told. */
export function fmcOutcomeUnknown(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return status === 0 || (typeof status === 'number' && status >= 500);
}

/**
 * Call in an injection context. Runs a request answered with codes shown once: the page is held
 * while it runs, and if it was left all the same a toast says what happened.
 */
export function fmcCodesRequest(texts: () => FmcMfaTexts) {
  const unsaved = inject(FmcUnsavedChanges);
  const toasts = inject(FmcToastService);
  const destroyRef = inject(DestroyRef);

  return async <T extends { backup_codes: readonly string[] }>(
    request: () => Promise<T>,
    atStake: FmcCodesAtStake = 'first',
  ): Promise<T> => {
    const since = toasts.mark();
    const tell = (key: 'codesNotShown' | 'codesNotMade' | 'genericError'): void => {
      if (!destroyRef.destroyed) return;
      toasts.add({ severity: 'error', summary: texts()[key], life: 0 }, since);
    };
    // The hold is of the page, not of the application: it goes with the component
    const release = destroyRef.destroyed ? undefined : unsaved.holdPage();
    const forget = release && destroyRef.onDestroy(release);
    try {
      const answer = await request();
      if (answer.backup_codes.length) tell('codesNotShown');
      return answer;
    } catch (error) {
      // Codes `kept` are in no doubt: only the outcome of the method is
      if (fmcOutcomeUnknown(error)) tell(atStake === 'kept' ? 'genericError' : 'codesNotShown');
      else if (atStake === 'renewal') tell('codesNotMade');
      throw error;
    } finally {
      forget?.();
      release?.();
    }
  };
}
