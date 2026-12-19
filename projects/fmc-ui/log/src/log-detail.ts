import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FMC_LOG_TEXTS } from '@fmc/ui/texts';

/** Una modifica di campo; `label` manca nelle righe vecchie copiate. */
export interface FmcLogChange {
  field: string;
  label?: string;
  old: unknown;
  new: unknown;
}

/** Forma di `Log.detail` scritta da `log_event` di fmc-django. */
export interface FmcLogDetailData {
  action?: string;
  info?: string;
  changes?: FmcLogChange[];
  data?: Record<string, unknown>;
}

/** Colore del badge di DaisyUI per la gravità del log (L05); `C` solo nelle righe vecchie copiate. */
export const FMC_LOG_SEVERITY: Readonly<Record<string, 'info' | 'warning' | 'error' | 'neutral'>> =
  {
    I: 'info',
    W: 'warning',
    E: 'error',
    C: 'error',
    S: 'neutral',
    F: 'neutral',
  };

// Classi scritte per intero: Tailwind genera solo quelle che trova nei sorgenti
const BADGE = {
  info: 'badge-info',
  warning: 'badge-warning',
  error: 'badge-error',
  neutral: 'badge-neutral',
} as const;

/** Il dettaglio ha qualcosa da aprire (modifiche o istantanea): serve a chi decide se espandere la riga. */
export function hasFmcLogDetail(detail: FmcLogDetailData | null | undefined): boolean {
  return !!(detail && (detail.changes?.length || (detail.data && Object.keys(detail.data).length)));
}

/**
 * Dettaglio di una riga del log di audit (fmc-django): azione, descrizione, tabella delle
 * modifiche (prima e dopo) e istantanea dei dati. Solo presentazione: la pagina della lista resta
 * del progetto. I titoli della tabella vengono da `FMC_LOG_TEXTS` (default in inglese, tradotto
 * dal progetto con il token); gli input `changesLabel`, `fieldLabel`, `oldLabel` e `newLabel` li
 * cambiano per un componente solo. I valori arrivano già oscurati dal backend (`[REDACTED]`): qui
 * non si filtra niente.
 */
@Component({
  selector: 'fmc-log-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fmc-log-detail">
      @if (message()) {
        <p class="fmc-log-message">{{ message() }}</p>
      }
      @if (detail().action || detail().info) {
        <div class="fmc-log-head">
          @if (detail().action) {
            <span class="badge badge-soft fmc-log-action" [class]="badgeClass()">{{
              detail().action
            }}</span>
          }
          @if (detail().info) {
            <span class="fmc-log-info">{{ detail().info }}</span>
          }
        </div>
      }

      @if (changes().length) {
        <table class="fmc-log-changes" [attr.aria-label]="changesLabel()">
          <thead>
            <tr>
              <th scope="col">{{ fieldLabel() }}</th>
              <th scope="col">{{ oldLabel() }}</th>
              <th scope="col">{{ newLabel() }}</th>
            </tr>
          </thead>
          <tbody>
            @for (c of changes(); track c.field) {
              <tr>
                <th scope="row" class="fmc-log-field">{{ c.label || c.field }}</th>
                <td class="fmc-log-old">{{ format(c.old) }}</td>
                <td class="fmc-log-new">{{ format(c.new) }}</td>
              </tr>
            }
          </tbody>
        </table>
      }

      @if (dataRows().length) {
        <dl class="fmc-log-data">
          @for (r of dataRows(); track r.key) {
            <div class="fmc-log-data-row">
              <dt>{{ r.key }}</dt>
              <dd>{{ r.value }}</dd>
            </div>
          }
        </dl>
      }
    </div>
  `,
})
export class FmcLogDetail {
  // Dichiarato prima degli input: i suoi valori sono i default dei titoli
  private readonly texts = inject(FMC_LOG_TEXTS);

  readonly detail = input.required<FmcLogDetailData>();
  /** Gravità della riga (I, W, E, S, F; C nelle righe vecchie): colore dell'azione. */
  readonly type = input('');
  /**
   * Il testo della riga (`message` del log di fmc-django 0.4.0 e dopo), in cima come testo.
   * Facoltativo: senza, o vuoto, non compare niente e il resto è come prima.
   */
  readonly message = input<string | null | undefined>(null);
  /** Nome della tabella delle modifiche per i lettori di schermo. */
  readonly changesLabel = input(this.texts.changes);
  readonly fieldLabel = input(this.texts.field);
  readonly oldLabel = input(this.texts.before);
  readonly newLabel = input(this.texts.after);

  protected readonly badgeClass = computed(() => BADGE[FMC_LOG_SEVERITY[this.type()] ?? 'info']);
  protected readonly changes = computed(() => this.detail().changes ?? []);
  protected readonly dataRows = computed(() =>
    Object.entries(this.detail().data ?? {}).map(([key, value]) => ({
      key,
      value: this.format(value),
    })),
  );

  // Vuoto e null diventano un trattino: una cella vuota sembrerebbe un dato mancante per errore
  protected format(value: unknown): string {
    if (value === null || value === undefined || value === '') return '—';
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }
}
