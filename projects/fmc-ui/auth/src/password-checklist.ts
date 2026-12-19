import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FMC_AUTH_TEXTS } from '@fmc/ui/texts';
import { fmcPasswordRules, type FmcPasswordRule } from './password-rules';

/**
 * Elenco dei requisiti della nuova password, spuntati mentre si scrive. Lo stato non sta solo nel
 * colore né nell'icona: ogni voce porta anche «soddisfatto» o «non soddisfatto» a voce, per i
 * lettori di schermo. Ogni voce è una regione `aria-live` letta per intero, così chi scrive sente
 * solo le voci che cambiano. Solo token `--brand-*`.
 */
@Component({
  selector: 'fmc-password-checklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .fmc-checklist {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 0.875rem;
    }
    .fmc-checklist-item {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      min-width: 0;
      color: var(--brand-text-muted);
      overflow-wrap: anywhere;
    }
    .fmc-checklist-met {
      color: var(--brand-success-text);
    }
    .fmc-checklist-icon {
      flex: none;
    }
  `,
  template: `
    <ul class="fmc-checklist" [attr.aria-label]="t.rulesLabel">
      @for (item of items(); track item.key) {
        <li
          class="fmc-checklist-item"
          [class.fmc-checklist-met]="item.met"
          aria-live="polite"
          aria-atomic="true"
        >
          <i
            class="bi fmc-checklist-icon"
            [class.bi-check-circle-fill]="item.met"
            [class.bi-circle]="!item.met"
            aria-hidden="true"
          ></i>
          <span>{{ item.label }}</span>
          <span class="sr-only">{{ item.met ? t.ruleMet : t.ruleUnmet }}</span>
        </li>
      }
    </ul>
  `,
})
export class FmcPasswordChecklist {
  readonly value = input<string | null>('');
  readonly rules = input<readonly FmcPasswordRule[]>(fmcPasswordRules());

  protected readonly t = inject(FMC_AUTH_TEXTS);

  protected readonly items = computed(() => {
    const value = this.value() ?? '';
    return this.rules().map((rule) => ({
      key: rule.key,
      label: this.labelOf(rule),
      met: rule.test(value),
    }));
  });

  /** Il testo proprio della regola vince su quello del token; una chiave sconosciuta si mostra com'è. */
  private labelOf(rule: FmcPasswordRule): string {
    if (rule.label) return rule.label;
    switch (rule.key) {
      case 'minlength':
        return this.t.ruleMinLength.replace('{min}', String(rule.min ?? ''));
      case 'uppercase':
        return this.t.ruleUppercase;
      case 'lowercase':
        return this.t.ruleLowercase;
      case 'digit':
        return this.t.ruleDigit;
      case 'special':
        return this.t.ruleSpecial;
      default:
        return rule.key;
    }
  }
}
