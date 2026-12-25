import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
  type TemplateRef,
} from '@angular/core';
import { fmcFieldError, type FmcFieldError } from './field-errors';
import { FmcFieldMessages } from './field-messages';
import { FmcFieldTip } from './field-tip';

/**
 * Cornice comune dei campi: etichetta sopra (o accanto, per la casella), asterisco, aiuto ed
 * errore. Il controllo arriva con ng-content e porta da sé aria-required e aria-describedby:
 * l'asterisco è nascosto ai lettori di schermo, che leggono aria-required.
 * In errore la cornice ha `fmc-field-invalid` (etichetta nel colore dell'errore, form.css).
 */
@Component({
  selector: 'fmc-field-frame',
  imports: [NgTemplateOutlet, FmcFieldTip, FmcFieldMessages],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fmc-field', '[class.fmc-field-invalid]': 'invalid()' },
  template: `
    <ng-template #labelTpl>
      <label
        class="fmc-field-label"
        [class.fmc-field-label-hidden]="labelHidden()"
        [attr.for]="fieldId()"
        [attr.id]="labelId()"
      >
        @if (labelTemplate(); as custom) {
          <ng-container [ngTemplateOutlet]="custom" />
        } @else {
          {{ label() }}
        }
        @if (required()) {
          <span class="fmc-field-required" aria-hidden="true">*</span>
        }
      </label>
    </ng-template>
    <!-- Pallino del tooltip fuori dal label: un clic non deve portare il focus nel campo -->
    <ng-template #tipTpl>
      @if (tooltip(); as text) {
        <fmc-field-tip [tipId]="tipId()" [text]="text" [buttonLabel]="tipLabel()" />
      }
    </ng-template>
    <!-- ng-content una volta sola: dentro un @if il contenuto non si proietta due volte -->
    <div [class]="inline() ? 'fmc-field-check' : 'fmc-field-stack'">
      @if (!inline()) {
        <div class="fmc-field-label-row">
          <ng-container [ngTemplateOutlet]="labelTpl" />
          <ng-container [ngTemplateOutlet]="tipTpl" />
        </div>
      }
      <ng-content />
      @if (inline()) {
        <ng-container [ngTemplateOutlet]="labelTpl" />
        <ng-container [ngTemplateOutlet]="tipTpl" />
      }
    </div>
    @if (help()) {
      <p class="fmc-field-help" [id]="helpId()">{{ help() }}</p>
    }
    <fmc-field-messages [error]="error()" [errorId]="errorId()" [announce]="announce()" />
  `,
})
export class FmcFieldFrame {
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  /** Id of the label, for a control named with `aria-labelledby`; without it the label has none. */
  readonly labelId = input<string | null>(null);
  /** Etichetta con markup (es. un link), al posto del testo di `label`. */
  readonly labelTemplate = input<TemplateRef<unknown> | null>(null);
  readonly required = input(false, { transform: booleanAttribute });
  readonly inline = input(false, { transform: booleanAttribute });
  /** Etichetta solo per i lettori di schermo (campi in una tabella, col titolo in colonna). */
  readonly labelHidden = input(false, { transform: booleanAttribute });
  readonly help = input<string | null | undefined>(null);
  readonly error = input<FmcFieldError>(null);
  /** `role="alert"` on the error: for one given by the page. */
  readonly announce = input(false, { transform: booleanAttribute });
  protected readonly invalid = computed(() => fmcFieldError(this.error()) !== null);
  readonly helpId = input.required<string>();
  readonly errorId = input.required<string>();
  /** Testo del pallino «?»; senza, niente pallino. */
  readonly tooltip = input<string | null | undefined>(null);
  readonly tipId = input('');
  /** Nome del pallino per i lettori di schermo. */
  readonly tipLabel = input('');
}
