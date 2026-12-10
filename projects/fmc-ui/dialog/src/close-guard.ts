import { signal } from '@angular/core';

/**
 * Regole di chiusura delle finestre (U05), senza DOM: si provano con test semplici e valgono
 * uguali per finestre di conferma, finestre con un form e pannelli.
 *
 * - Una finestra occupata (`closable` falso, es. durante un'eliminazione) non si chiude.
 * - Il clic fuori chiude solo le finestre che lo permettono: quelle con un form no, per non
 *   perdere il lavoro con un clic sbagliato.
 * - Con modifiche non salvate (`dirty`) Esc, la X e «Annulla» chiedono prima «Chiudere senza
 *   salvare?»; senza modifiche chiudono subito.
 */

/** Cosa ha chiesto di chiudere la finestra. */
export type CloseTrigger = 'escape' | 'close-button' | 'backdrop' | 'cancel-button';

export interface ClosePolicy {
  closable: boolean;
  closeOnBackdrop: boolean;
  dirty: boolean;
}

export type CloseDecision = 'close' | 'confirm' | 'ignore';

export function decideClose(trigger: CloseTrigger, policy: ClosePolicy): CloseDecision {
  if (!policy.closable) return 'ignore';
  if (trigger === 'backdrop' && !policy.closeOnBackdrop) return 'ignore';
  return policy.dirty ? 'confirm' : 'close';
}

/**
 * Stato della conferma «Chiudere senza salvare?» di una finestra con un form. `request` dice
 * se chiudere subito; mentre la domanda è aperta un'altra richiesta non fa niente (la seconda
 * Esc la gestisce la finestra di conferma, che vuol dire «continua a modificare»).
 */
export class CloseGuard {
  private readonly askingState = signal(false);
  readonly asking = this.askingState.asReadonly();

  /** `true` se la finestra va chiusa subito; altrimenti apre la domanda o ignora. */
  request(trigger: CloseTrigger, policy: ClosePolicy): boolean {
    if (this.askingState()) return false;
    const decision = decideClose(trigger, policy);
    if (decision === 'confirm') this.askingState.set(true);
    return decision === 'close';
  }

  /** «Continua a modificare»: la domanda si chiude, il form resta com'è. */
  keep(): void {
    this.askingState.set(false);
  }

  /** «Chiudi senza salvare»: la domanda si chiude e la finestra va chiusa. */
  discard(): void {
    this.askingState.set(false);
  }
}
