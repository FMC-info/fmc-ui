import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { FMC_DIALOG_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcUnsavedChanges } from '@fmc/ui/unsaved-changes';
import { FmcDialog } from './dialog';

/** Dialog of `fmcUnsavedChangesGuard` (U29): once in the layout; Esc, X and backdrop all mean "stay". */
@Component({
  selector: 'fmc-unsaved-changes-dialog',
  imports: [FmcDialog, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-dialog
      class="fmc-unsaved-changes"
      [visible]="changes.asking()"
      [header]="texts.leaveTitle"
      width="min(440px, 92vw)"
      [closeLabel]="texts.stay"
      [closeTip]="texts.stayTip"
      (closed)="changes.stay()"
    >
      <p class="fmc-unsaved-message">{{ texts.leaveMessage }}</p>
      <div fmcDialogActions>
        <button
          type="button"
          class="fmc-unsaved-stay btn btn-sm btn-outline"
          fmcDialogInitialFocus
          [fmcTip]="texts.stayTip"
          fmcTipPlacement="below"
          (click)="changes.stay()"
        >
          {{ texts.stay }}
        </button>
        <button
          type="button"
          class="fmc-unsaved-leave btn btn-sm btn-error"
          [fmcTip]="texts.leaveTip"
          fmcTipPlacement="below"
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
