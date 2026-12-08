import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';

/**
 * Cornice comune dei campi: etichetta sopra (o accanto, per la casella), asterisco, aiuto ed
 * errore. Il controllo arriva con ng-content e porta da sé aria-required e aria-describedby:
 * l'asterisco è nascosto ai lettori di schermo, che leggono aria-required.
 */
@Component({
  selector: 'fmc-field-frame',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fmc-field' },
  template: `
    <ng-template #labelTpl>
      <label class="fmc-field-label" [attr.for]="fieldId()">
        {{ label() }}
        @if (required()) {
          <span class="fmc-field-required" aria-hidden="true">*</span>
        }
      </label>
    </ng-template>
    <!-- ng-content una volta sola: dentro un @if il contenuto non si proietta due volte -->
    <div [class]="inline() ? 'fmc-field-check' : 'fmc-field-stack'">
      @if (!inline()) {
        <ng-container [ngTemplateOutlet]="labelTpl" />
      }
      <ng-content />
      @if (inline()) {
        <ng-container [ngTemplateOutlet]="labelTpl" />
      }
    </div>
    @if (help()) {
      <p class="fmc-field-help" [id]="helpId()">{{ help() }}</p>
    }
    @if (error()) {
      <p class="fmc-field-error" [id]="errorId()">
        <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
        <span>{{ error() }}</span>
      </p>
    }
  `,
})
export class FmcFieldFrame {
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly inline = input(false, { transform: booleanAttribute });
  readonly help = input<string | null | undefined>(null);
  readonly error = input<string | null | undefined>(null);
  readonly helpId = input.required<string>();
  readonly errorId = input.required<string>();
}
