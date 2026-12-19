import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, Injectable, isDevMode, PLATFORM_ID, signal } from '@angular/core';

interface Question {
  readonly answer: Promise<boolean>;
  readonly resolve: (leave: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class FmcUnsavedChanges {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly view = inject(DOCUMENT).defaultView;
  private readonly trackers = new Set<() => boolean>();
  private readonly askingState = signal(false);
  private dialogs = 0;
  private question: Question | null = null;
  // Wanted exits in progress (`leaveWithoutAsking`): nothing is asked while one runs
  private passing = 0;

  readonly asking = this.askingState.asReadonly();

  /** Registers a dirty check and returns the function that removes it. */
  track(dirty: () => boolean): () => void {
    // A new function each time: the same one registered twice must count twice
    const tracker = () => dirty();
    // Listen to `beforeunload` only while needed: a page that listens can lose the back/forward cache
    if (!this.trackers.size) this.listen(true);
    this.trackers.add(tracker);
    return () => {
      if (this.trackers.delete(tracker) && !this.trackers.size) this.listen(false);
    };
  }

  hasChanges(): boolean {
    return [...this.trackers].some((dirty) => dirty());
  }

  /** Whoever asks while the question is open shares its answer: one dialog only. */
  confirmLeave(): boolean | Promise<boolean> {
    if (this.passing || !this.hasChanges()) return true;
    if (this.question) return this.question.answer;
    if (!this.dialogs) {
      if (isDevMode()) {
        console.error(
          'fmcUnsavedChangesGuard: there are unsaved changes but nowhere to ask. ' +
            'Put <fmc-unsaved-changes-dialog /> once in the layout.',
        );
      }
      // No dialog registered: stay, because losing work silently is worse than not leaving
      return false;
    }
    let resolve!: (leave: boolean) => void;
    const answer = new Promise<boolean>((done) => (resolve = done));
    this.question = { answer, resolve };
    this.askingState.set(true);
    return answer;
  }

  stay(): void {
    this.settle(false);
  }

  leave(): void {
    this.settle(true);
  }

  // For a full address (`location.assign`) pass a promise that never ends: the browser asks there too
  async leaveWithoutAsking<T>(navigate: () => Promise<T>): Promise<T> {
    this.passing++;
    this.settle(false);
    try {
      return await navigate();
    } finally {
      this.passing--;
    }
  }

  /** Called by the dialog in the layout; returns the function to call when it goes away. */
  registerDialog(): () => void {
    this.dialogs++;
    return () => {
      this.dialogs--;
      // Nobody can answer any more: the navigation must not wait forever
      if (!this.dialogs) this.settle(false);
    };
  }

  private settle(leave: boolean): void {
    const question = this.question;
    this.question = null;
    this.askingState.set(false);
    question?.resolve(leave);
  }

  private listen(on: boolean): void {
    if (!this.browser || !this.view) return;
    if (on) this.view.addEventListener('beforeunload', this.beforeUnload);
    else this.view.removeEventListener('beforeunload', this.beforeUnload);
  }

  // Tab close or reload: the browser allows only its own warning here
  private readonly beforeUnload = (event: Event): void => {
    if (!this.passing && this.hasChanges()) event.preventDefault();
  };
}

/** Call in an injection context: `dirty` is read only when needed and tracked until the component dies. */
export function fmcTrackUnsavedChanges(dirty: () => boolean): void {
  inject(DestroyRef).onDestroy(inject(FmcUnsavedChanges).track(dirty));
}

// U29: no `@angular/router` import, not even for types: with no arguments it still fits `CanDeactivateFn`
export const fmcUnsavedChangesGuard = (): boolean | Promise<boolean> =>
  inject(FmcUnsavedChanges).confirmLeave();
