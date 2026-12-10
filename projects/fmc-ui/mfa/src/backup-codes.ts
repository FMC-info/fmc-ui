import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FMC_MFA_BASE_STYLES } from './mfa-styles';
import { FmcMfaTexts, fmcMfaTexts } from './mfa-texts';

/**
 * I codici di riserva appena creati, mostrati una volta sola: elenco in carattere fisso, copia
 * negli appunti, file .txt e «Ho salvato i codici», che li toglie dallo schermo (`done`).
 */
@Component({
  selector: 'fmc-mfa-backup-codes',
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
      .fmc-mfa-codes-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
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
      <div class="fmc-mfa-codes-actions">
        <button type="button" class="btn btn-outline btn-sm" (click)="copy()">
          <i class="bi bi-clipboard" aria-hidden="true"></i> {{ t().backupCopy }}
        </button>
        <button type="button" class="btn btn-outline btn-sm" (click)="download()">
          <i class="bi bi-download" aria-hidden="true"></i> {{ t().backupDownload }}
        </button>
        <button type="button" class="btn btn-primary btn-sm" (click)="done.emit()">
          {{ t().backupDone }}
        </button>
      </div>
      <p class="fmc-mfa-live" role="status" aria-live="polite">
        @if (copied()) {
          {{ t().backupCopied }}
        }
      </p>
    </section>
  `,
})
export class FmcMfaBackupCodes {
  readonly codes = input.required<string[]>();
  readonly texts = input<Partial<FmcMfaTexts> | null>(null);
  readonly done = output<void>();

  protected readonly t = computed(() => fmcMfaTexts(this.texts()));
  protected readonly copied = signal(false);
  protected readonly titleId = `fmc-mfa-backup-${nextId++}`;
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');

  constructor() {
    // Il passo di prima è sparito: il focus va sul titolo dei codici, non sul body
    afterNextRender(() => this.title()?.nativeElement.focus());
  }

  /** File .txt con un codice per riga (decisione 25), creato nel browser: niente richieste. */
  protected download(): void {
    const blob = new Blob([this.codes().join('\n') + '\n'], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = this.t().backupFileName;
    link.hidden = true;
    // Nel documento per i browser che non scaricano da un link staccato; l'indirizzo del Blob si
    // libera al giro dopo, quando lo scaricamento è partito
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url));
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.codes().join('\n'));
      this.copied.set(true);
    } catch {
      // Appunti non disponibili (permesso negato): i codici restano a schermo da copiare a mano
      this.copied.set(false);
    }
  }
}

let nextId = 0;
