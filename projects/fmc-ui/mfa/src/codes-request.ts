import { DestroyRef, inject } from '@angular/core';
import { FmcToastService } from '@fmc/ui/feedback';
import type { FmcMfaTexts } from '@fmc/ui/texts';
import { FmcUnsavedChanges } from '@fmc/ui/unsaved-changes';

/**
 * Call in an injection context. Runs a request answered with codes shown once: the page is held
 * while it runs, and if it was left all the same a toast says what happened. Not public API.
 */
export function fmcCodesRequest(texts: () => FmcMfaTexts) {
  const unsaved = inject(FmcUnsavedChanges);
  const toasts = inject(FmcToastService);
  const destroyRef = inject(DestroyRef);

  // `renewal`: there were codes already, so a failure is news too
  return async <T extends { backup_codes: readonly string[] }>(
    request: () => Promise<T>,
    renewal = false,
  ): Promise<T> => {
    const since = toasts.mark();
    const tell = (key: 'codesNotShown' | 'codesNotMade'): void => {
      if (!destroyRef.destroyed) return;
      toasts.add({ severity: 'error', summary: texts()[key], life: 0 }, since);
    };
    const release = unsaved.holdPage();
    try {
      const answer = await request();
      if (answer.backup_codes.length) tell('codesNotShown');
      return answer;
    } catch (error) {
      // A refusal (4xx) changed nothing; with no answer or a failed server the old codes may be gone
      if (renewal) tell(isRefusal(error) ? 'codesNotMade' : 'codesNotShown');
      throw error;
    } finally {
      release();
    }
  };
}

function isRefusal(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500;
}
