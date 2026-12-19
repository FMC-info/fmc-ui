import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, Injectable, isDevMode, PLATFORM_ID, signal } from '@angular/core';

/*
 * Modifiche non salvate al cambio di pagina (U29): la pagina dice se ne ha
 * (`fmcTrackUnsavedChanges`), la rotta ha il guard (`fmcUnsavedChangesGuard`) e il layout ha la
 * finestra (`<fmc-unsaved-changes-dialog />`, una volta sola). Mai `window.confirm`.
 *
 *   { path: 'customers', component: Customers, canDeactivate: [fmcUnsavedChangesGuard] }
 *
 *   constructor() { fmcTrackUnsavedChanges(() => this.form.dirty); }
 *
 * Il pacchetto non importa `@angular/router`, nemmeno per i tipi: il guard è una funzione senza
 * argomenti, che il router accetta come `CanDeactivateFn`. Così chi usa le finestre senza il router
 * non deve installarlo.
 */

/** Una domanda aperta: chi aspetta la risposta e come dargliela. */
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
  /** Uscite volute in corso (`leaveWithoutAsking`): finché ce n'è una non si chiede niente. */
  private passing = 0;

  /** La domanda è aperta: la legge la finestra. */
  readonly asking = this.askingState.asReadonly();

  /**
   * Registra chi sa se ci sono modifiche e restituisce la funzione che lo toglie. In un componente
   * si usa `fmcTrackUnsavedChanges`, che lo toglie da sola.
   */
  track(dirty: () => boolean): () => void {
    // Una funzione nuova ogni volta: la stessa registrata due volte deve contare due volte
    const tracker = () => dirty();
    // L'ascolto c'è solo mentre serve: una pagina che ascolta `beforeunload` può perdere la cache
    // del browser per «Indietro»
    if (!this.trackers.size) this.listen(true);
    this.trackers.add(tracker);
    return () => {
      if (this.trackers.delete(tracker) && !this.trackers.size) this.listen(false);
    };
  }

  hasChanges(): boolean {
    return [...this.trackers].some((dirty) => dirty());
  }

  /**
   * Si può lasciare la pagina? Subito `true` se non c'è niente da perdere; altrimenti la risposta
   * dell'utente. Con la domanda già aperta chi chiede ancora (un'altra navigazione, il guard della
   * pagina che la contiene) aspetta la stessa risposta: una finestra sola.
   */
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
      // Senza finestra si resta: perdere il lavoro in silenzio è peggio di non uscire
      return false;
    }
    let resolve!: (leave: boolean) => void;
    const answer = new Promise<boolean>((done) => (resolve = done));
    this.question = { answer, resolve };
    this.askingState.set(true);
    return answer;
  }

  /** «Resta sulla pagina». */
  stay(): void {
    this.settle(false);
  }

  /** «Esci senza salvare». */
  leave(): void {
    this.settle(true);
  }

  /**
   * Esce senza chiedere: sessione scaduta che riporta all'accesso, uscita voluta dall'utente. Vale
   * solo finché la promessa di `navigate` non finisce, poi la pagina è di nuovo protetta (anche se
   * la navigazione non riesce). Una domanda già aperta si chiude.
   *
   *   changes.leaveWithoutAsking(() => router.navigate(['/login']));
   *
   * Per un indirizzo intero (`location.assign`), dove anche il browser chiederebbe, si passa una
   * promessa che non finisce: `() => new Promise(() => location.assign(url))`.
   */
  async leaveWithoutAsking<T>(navigate: () => Promise<T>): Promise<T> {
    this.passing++;
    this.settle(false);
    try {
      return await navigate();
    } finally {
      this.passing--;
    }
  }

  /** La finestra del layout dice che c'è; restituisce la funzione da chiamare quando sparisce. */
  registerDialog(): () => void {
    this.dialogs++;
    return () => {
      this.dialogs--;
      // Nessuno può più rispondere: la navigazione non deve restare in attesa per sempre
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

  // Chiusura della scheda o ricarica: qui il browser non permette altro che il suo avviso
  private readonly beforeUnload = (event: Event): void => {
    if (!this.passing && this.hasChanges()) event.preventDefault();
  };
}

/**
 * Nel costruttore di un componente (o in un altro contesto di iniezione): `dirty` dice se ha
 * modifiche non salvate, e si legge solo quando serve (`form.dirty` va bene anche se non è un
 * segnale). Vale finché il componente vive.
 */
export function fmcTrackUnsavedChanges(dirty: () => boolean): void {
  inject(DestroyRef).onDestroy(inject(FmcUnsavedChanges).track(dirty));
}

/** Guard `canDeactivate` delle rotte con modifiche da non perdere. */
export const fmcUnsavedChangesGuard = (): boolean | Promise<boolean> =>
  inject(FmcUnsavedChanges).confirmLeave();
