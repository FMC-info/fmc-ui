import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FMC_AUTH_TEXTS } from '@fmc/ui/texts';
import { AuthConfigStore } from './auth-config';
import { readServerRules } from './password-requirements';
import type { FmcPasswordRule } from './password-rules';

let nextId = 0;

/** UI51 checklist: each item states its state in words, not only in colour or icon. */
@Component({
  selector: 'fmc-password-checklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    /* No requirements to show: no gap left in the form around it */
    :host:empty {
      display: none;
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
    .fmc-checklist-note {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      margin: 0.5rem 0 0;
      font-size: 0.875rem;
      color: var(--brand-text-muted);
      overflow-wrap: anywhere;
    }
  `,
  template: `
    @if (items().length) {
      <ul
        class="fmc-checklist"
        [attr.aria-label]="t.rulesLabel"
        [attr.aria-describedby]="hasUnchecked() ? noteId : null"
      >
        @for (item of items(); track $index) {
          <li
            class="fmc-checklist-item"
            [class.fmc-checklist-met]="item.met"
            aria-live="polite"
            aria-atomic="true"
          >
            <i
              class="bi fmc-checklist-icon"
              [class.bi-check-circle-fill]="item.met === true"
              [class.bi-circle]="item.met === false"
              [class.bi-info-circle]="item.met === null"
              aria-hidden="true"
            ></i>
            <span>{{ item.label }}</span>
            <span class="sr-only">{{
              item.met === null ? t.ruleUnchecked : item.met ? t.ruleMet : t.ruleUnmet
            }}</span>
          </li>
        }
      </ul>
      @if (hasUnchecked()) {
        <p class="fmc-checklist-note" [id]="noteId">
          <i class="bi bi-info-circle fmc-checklist-icon" aria-hidden="true"></i>
          <span>{{ t.uncheckedNote }}</span>
        </p>
      }
    }
  `,
})
export class FmcPasswordChecklist {
  readonly value = input<string | null>('');
  /** Not given: the requirements of the backend; none when it does not say them. */
  readonly rules = input<readonly FmcPasswordRule[] | null | undefined>(null);

  protected readonly t = inject(FMC_AUTH_TEXTS);

  private readonly serverRules = signal<readonly FmcPasswordRule[]>([]);

  protected readonly noteId = `fmc-checklist-note-${nextId++}`;
  protected readonly hasUnchecked = computed(() => this.items().some((item) => item.met === null));
  protected readonly items = computed(() => {
    const value = this.value() ?? '';
    return (this.rules() ?? this.serverRules()).map((rule) => ({
      label: this.labelOf(rule),
      met: rule.unchecked ? null : rule.test(value),
    }));
  });

  constructor() {
    const store = inject(AuthConfigStore);
    let asked = false;
    effect(() => {
      // Rules given by the project: no request
      if (asked || this.rules()) return;
      asked = true;
      untracked(() => void readServerRules(store).then((rules) => this.serverRules.set(rules)));
    });
  }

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
