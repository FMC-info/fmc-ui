import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { fmcCopyText } from '@fmc/ui/clipboard';
import { downloadBlob } from '@fmc/ui/files';
import { ɵFMC_CARD_ACTIONS } from '@fmc/ui/form';
import { FMC_MFA_TEXTS_TOKEN, type FmcMfaTexts } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { fmcMfaTexts } from './merge-texts';
import { FMC_MFA_BASE_STYLES } from './mfa-styles';

/**
 * I codici di riserva appena creati, mostrati una volta sola: elenco in carattere fisso, copia
 * negli appunti, file .txt e «Ho salvato i codici», che li toglie dallo schermo (`done`).
 */
@Component({
  selector: 'fmc-mfa-backup-codes',
  imports: [NgTemplateOutlet, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    FMC_MFA_BASE_STYLES,
    `
      .fmc-mfa-codes {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px 24px;
        margin: 12px 0;
        padding: 12px 16px 12px 36px;
        border-radius: 8px;
        background: var(--brand-surface);
        font-family: var(--brand-font-mono, monospace);
        font-size: 15px;
        letter-spacing: 1px;
      }
    `,
  ],
  template: `
    <section class="fmc-mfa-section fmc-mfa-backup" [attr.aria-labelledby]="titleId">
      <h2 #title class="fmc-mfa-title" tabindex="-1" [id]="titleId">{{ t().backupTitle }}</h2>
      <p>{{ t().backupIntro }}</p>
      <ol class="fmc-mfa-codes">
        @for (code of codes(); track code) {
          <li>{{ code }}</li>
        }
      </ol>
      <!-- Above the bar, which stays last: under it the outcome of «Copy» would be hidden -->
      <p class="fmc-mfa-live" role="status" aria-live="polite">{{ copyMessage() }}</p>
      <ng-template #takeActions>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          [fmcTip]="t().backupCopyTip"
          (click)="copy()"
        >
          <i class="bi bi-clipboard" aria-hidden="true"></i> {{ t().backupCopy }}
        </button>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          [fmcTip]="t().backupDownloadTip"
          (click)="download()"
        >
          <i class="bi bi-download" aria-hidden="true"></i> {{ t().backupDownload }}
        </button>
      </ng-template>
      <ng-template #doneAction>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          [fmcTip]="t().backupDoneTip"
          (click)="done.emit()"
        >
          {{ t().backupDone }}
        </button>
      </ng-template>
      <!-- In a card stacked, the primary first; elsewhere the bar, the primary last -->
      <div
        class="fmc-mfa-codes-actions"
        [class.fmc-form-actions]="!inCard"
        [class.fmc-auth-stack]="inCard"
      >
        <ng-container [ngTemplateOutlet]="inCard ? doneAction : takeActions" />
        <ng-container [ngTemplateOutlet]="inCard ? takeActions : doneAction" />
      </div>
    </section>
  `,
})
export class FmcMfaBackupCodes {
  readonly codes = input.required<string[]>();
  /** Partial texts: they win over `FMC_MFA_TEXTS_TOKEN`, key by key. */
  readonly texts = input<Partial<FmcMfaTexts> | null>(null);
  readonly done = output<void>();

  protected readonly inCard = inject(ɵFMC_CARD_ACTIONS);
  private readonly base = inject(FMC_MFA_TEXTS_TOKEN);
  protected readonly t = computed(() => fmcMfaTexts(this.texts(), this.base));
  protected readonly copyMessage = signal('');
  protected readonly titleId = `fmc-mfa-backup-${nextId++}`;
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');

  constructor() {
    // Il passo di prima è sparito: il focus va sul titolo dei codici, non sul body
    afterNextRender(() => this.title()?.nativeElement.focus());
  }

  /** File .txt con un codice per riga (decisione 25), creato nel browser: niente richieste. */
  protected download(): void {
    const blob = new Blob([this.codes().join('\n') + '\n'], { type: 'text/plain' });
    downloadBlob(blob, this.t().backupFileName);
  }

  protected async copy(): Promise<void> {
    // Refused: the codes stay on screen to be copied by hand
    const done = await fmcCopyText(this.codes().join('\n'));
    const text = done ? this.t().backupCopied : '';
    // The same words twice in a row would not be read again
    this.copyMessage.update((old) => (text && old === text ? `${text}\u00a0` : text));
  }
}

let nextId = 0;
