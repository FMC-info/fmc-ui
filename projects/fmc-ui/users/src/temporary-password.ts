import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FmcDialog } from '@fmc/ui/dialog';
import { fmcTableFormat } from '@fmc/ui/table';
import { FMC_USERS_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';

// U25/AU13: the password is shown once and no signal copies it; the click outside does not close

type CopyOutcome = 'copied' | 'failed' | null;

/** Resets when the input changes (`n` grows): the copy outcome belongs to the password copied. */
interface View {
  n: number;
  dismissed: boolean;
  copy: CopyOutcome;
}

/** Temporary password dialog; on `closed` the host must clear the `password` input. */
@Component({
  selector: 'fmc-temporary-password',
  imports: [FmcDialog, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .fmc-password-body {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
      color: var(--brand-text);
      overflow-wrap: anywhere;
    }
    .fmc-password-body p {
      margin: 0;
    }
    .fmc-password-value {
      display: block;
      padding: 12px 16px;
      border: 1px solid var(--brand-border);
      border-radius: 8px;
      background: var(--brand-surface);
      font-family: var(--brand-font-mono, monospace);
      font-size: 1.5rem;
      line-height: 1.4;
      letter-spacing: 0.05em;
      word-break: break-all;
      user-select: all;
    }
    .fmc-password-status {
      min-height: 1.5em;
      font-size: 0.875rem;
      color: var(--brand-text-muted);
    }
    /* X03: buttons grow to 44 px on touch screens */
    @media (pointer: coarse) {
      .fmc-password-actions .btn {
        --size: 2.75rem;
      }
    }
  `,
  template: `
    <fmc-dialog
      [visible]="open()"
      [header]="t.passwordTitle"
      [closeLabel]="t.close"
      [closeTip]="t.closeTip"
      [closeOnBackdrop]="false"
      (closed)="requestClose()"
      (hidden)="hidden.emit()"
    >
      @if (shown(); as secret) {
        <div class="fmc-password-body">
          <p>{{ intro() }}</p>
          <code class="fmc-password-value font-mono" translate="no">{{ secret }}</code>
          <div class="alert alert-warning alert-soft">
            <i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
            <span>{{ t.passwordWarning }}</span>
          </div>
          <p class="fmc-password-status" role="status">{{ copyMessage() }}</p>
        </div>
        <div fmcDialogActions class="fmc-password-actions">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            fmcDialogInitialFocus
            [fmcTip]="t.copyTip"
            fmcTipPlacement="below"
            (click)="copy()"
          >
            <i class="bi bi-clipboard" aria-hidden="true"></i>
            {{ t.copy }}
          </button>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            [fmcTip]="t.closeTip"
            fmcTipPlacement="below"
            (click)="requestClose()"
          >
            {{ t.close }}
          </button>
        </div>
      }
    </fmc-dialog>
  `,
})
export class FmcTemporaryPassword {
  /** The password to show; `null` = dialog closed. */
  readonly password = input<string | null>(null);
  /** Name of the user the password is for. */
  readonly user = input('');
  /** The user asked to close (Esc, X, Close). */
  readonly closed = output<void>();
  /** The dialog is closed. */
  readonly hidden = output<void>();

  protected readonly t = inject(FMC_USERS_TEXTS);

  private readonly state = linkedSignal<string | null, View>({
    source: this.password,
    computation: (_source, previous) => ({
      n: (previous?.value.n ?? 0) + 1,
      dismissed: false,
      copy: null,
    }),
  });
  private readonly gone = signal(false);

  // The only place the password is read: nothing once the dialog is dismissed or destroyed
  protected readonly shown = computed(() =>
    this.gone() || this.state().dismissed ? null : this.password() || null,
  );
  protected readonly open = computed(() => this.shown() !== null);
  protected readonly intro = computed(() => {
    const name = this.user();
    return name ? fmcTableFormat(this.t.passwordIntro, { name }) : this.t.passwordIntroNoName;
  });
  protected readonly copyMessage = computed(() => {
    const outcome = this.state().copy;
    return outcome === 'copied' ? this.t.copied : outcome === 'failed' ? this.t.copyFailed : '';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.gone.set(true));
  }

  // One close request per password: clicks before the redraw do not count
  protected requestClose(): void {
    if (!this.shown()) return;
    this.state.update((view) => ({ ...view, dismissed: true }));
    this.closed.emit();
  }

  protected copy(): void {
    const secret = this.shown();
    if (!secret) return;
    const generation = this.state().n;
    const finish = (outcome: CopyOutcome): void => {
      if (this.gone() || this.state().n !== generation) return;
      this.state.update((view) => ({ ...view, copy: outcome }));
    };
    try {
      navigator.clipboard.writeText(secret).then(
        () => finish('copied'),
        () => finish('failed'),
      );
    } catch {
      // No clipboard (insecure context): the password stays to be copied by hand
      finish('failed');
    }
  }
}
