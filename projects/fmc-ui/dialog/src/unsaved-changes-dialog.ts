import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { FMC_DIALOG_TEXTS } from '@fmc/ui/texts';
import { FmcDialog } from './dialog';
import { FmcUnsavedChanges } from './unsaved-changes';

/**
 * «Uscire senza salvare?»: la finestra del guard `fmcUnsavedChangesGuard` (U29). Va messa una volta
 * sola nel layout, accanto al `<router-outlet />`. Il focus parte su «Resta», la scelta che non perde
 * niente; Esc, la X e il clic fuori vogliono dire la stessa cosa. Testi da `FMC_DIALOG_TEXTS`.
 */
@Component({
  selector: 'fmc-unsaved-changes-dialog',
  imports: [FmcDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-dialog
      class="fmc-unsaved-changes"
      [visible]="changes.asking()"
      [header]="texts.leaveTitle"
      width="min(440px, 92vw)"
      [closeLabel]="texts.stay"
      (closed)="changes.stay()"
    >
      <p class="fmc-unsaved-message">{{ texts.leaveMessage }}</p>
      <div fmcDialogActions>
        <button
          type="button"
          class="fmc-unsaved-stay btn btn-sm btn-outline"
          fmcDialogInitialFocus
          (click)="changes.stay()"
        >
          {{ texts.stay }}
        </button>
        <button
          type="button"
          class="fmc-unsaved-leave btn btn-sm btn-error"
          (click)="changes.leave()"
        >
          {{ texts.leave }}
        </button>
      </div>
    </fmc-dialog>
  `,
})
export class FmcUnsavedChangesDialog {
  protected readonly texts = inject(FMC_DIALOG_TEXTS);
  protected readonly changes = inject(FmcUnsavedChanges);

  constructor() {
    inject(DestroyRef).onDestroy(this.changes.registerDialog());
  }
}
