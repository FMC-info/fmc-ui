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

/*
 * La finestra della password provvisoria: si mostra una volta sola e non resta da nessuna parte.
 * La password arriva solo dall'input `password` di chi ospita la finestra; qui dentro nessun
 * segnale la ricopia. Alla richiesta di chiusura (Esc, X, «Chiudi») la finestra la toglie subito
 * dalla vista, anche se chi ospita tarda a toglierla dall'input, e a distruzione avvenuta non la
 * mostra più. Il clic fuori non chiude: un clic sbagliato farebbe perdere una password che non si
 * rivede. Niente console, archivi del browser, indirizzo né toast.
 */

type CopyOutcome = 'copied' | 'failed' | null;

/**
 * Lo stato di una password mostrata. Si azzera da solo quando l'input cambia (`n` sale): una
 * copia ancora in corso di una password che non c'è più non deve parlare della nuova.
 */
interface View {
  n: number;
  dismissed: boolean;
  copy: CopyOutcome;
}

/**
 * Finestra della password provvisoria. Aperta quando `password` c'è; `closed` una volta per
 * chiusura; `hidden` a finestra chiusa. Chi ospita, a `closed`, toglie la password dall'input.
 */
@Component({
  selector: 'fmc-temporary-password',
  imports: [FmcDialog],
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
    /* Carattere fisso (l'uno e la elle si distinguono), grande, selezionabile con un clic e che
       va a capo anche a 390 px */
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
    /* X03: sul telefono i pulsanti salgono a 44 px, con la variabile che DaisyUI legge */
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
            (click)="copy()"
          >
            <i class="bi bi-clipboard" aria-hidden="true"></i>
            {{ t.copy }}
          </button>
          <button type="button" class="btn btn-outline btn-sm" (click)="requestClose()">
            {{ t.close }}
          </button>
        </div>
      }
    </fmc-dialog>
  `,
})
export class FmcTemporaryPassword {
  /** La password da mostrare; `null` = finestra chiusa. */
  readonly password = input<string | null>(null);
  /** Il nome dell'utente a cui si dà la password. */
  readonly user = input('');
  /** L'utente chiede di chiudere (Esc, la X, «Chiudi»). */
  readonly closed = output<void>();
  /** La finestra è chiusa. */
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

  /**
   * L'unico punto dove la password si legge: nulla se la finestra è stata chiusa o distrutta.
   * Vuota o `null` vale come nessuna password.
   */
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
    // Distrutta mentre è aperta: la vista smette di leggere l'input, che resta di chi l'ha dato
    inject(DestroyRef).onDestroy(() => this.gone.set(true));
  }

  /** Una sola richiesta di chiusura per password: i clic che seguono prima del ridisegno non contano. */
  protected requestClose(): void {
    if (!this.shown()) return;
    this.state.update((view) => ({ ...view, dismissed: true }));
    this.closed.emit();
  }

  protected copy(): void {
    const secret = this.shown();
    if (!secret) return;
    const generation = this.state().n;
    // L'esito vale solo per la password che si è copiata, e solo se la finestra c'è ancora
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
      // Niente appunti (contesto non sicuro, permesso negato): la password resta da copiare a mano
      finish('failed');
    }
  }
}
