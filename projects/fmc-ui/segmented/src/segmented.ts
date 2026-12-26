import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  model,
} from '@angular/core';
import { FmcTip } from '@fmc/ui/tooltip';

export interface FmcSegmentedOption<V = string> {
  value: V;
  label: string;
  /** Name of a Bootstrap Icon, without `bi-`. */
  icon?: string;
  /** Suggestion of the button (U41): what it does, not its name. */
  tip: string;
  /** With a text the option is disabled, and the text says why (UI65). */
  disabledReason?: string | null;
}

let nextId = 0;

/**
 * Joined buttons, one of them pressed: `role="group"` with `aria-pressed`. Every button stays in the
 * Tab order; the left and right arrows move the focus among them.
 *
 *   <fmc-segmented label="View" [options]="views" [(value)]="view" />
 */
@Component({
  selector: 'fmc-segmented',
  imports: [FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'fmc-segmented',
    role: 'group',
    '[attr.aria-label]': 'label()',
    '(keydown)': 'move($event)',
  },
  template: `
    @for (option of options(); track option.value; let i = $index) {
      <!-- UI65: a disabled button gets no pointer nor Tab, the box around it does, with the reason -->
      @if (option.disabledReason; as reason) {
        <span
          class="fmc-segmented-item tooltip tooltip-bottom fmc-disabled-reason"
          role="group"
          tabindex="0"
          [attr.data-tip]="reason"
          [attr.aria-label]="option.label"
          [attr.aria-describedby]="reasonId(i)"
        >
          <button
            type="button"
            class="btn btn-sm fmc-segmented-button"
            [class.btn-primary]="option.value === value()"
            [class.btn-outline]="option.value !== value()"
            disabled
            [attr.aria-pressed]="option.value === value()"
            [attr.aria-describedby]="reasonId(i)"
            [fmcTip]="null"
          >
            @if (option.icon) {
              <i class="bi bi-{{ option.icon }}" aria-hidden="true"></i>
            }
            {{ option.label }}
          </button>
          <span class="sr-only" [id]="reasonId(i)">{{ reason }}</span>
        </span>
      } @else {
        <span class="fmc-segmented-item">
          <button
            type="button"
            class="btn btn-sm fmc-segmented-button"
            [class.btn-primary]="option.value === value()"
            [class.btn-outline]="option.value !== value()"
            [attr.aria-pressed]="option.value === value()"
            [fmcTip]="option.tip"
            (click)="value.set(option.value)"
          >
            @if (option.icon) {
              <i class="bi bi-{{ option.icon }}" aria-hidden="true"></i>
            }
            {{ option.label }}
          </button>
        </span>
      }
    }
  `,
})
export class FmcSegmented<V = string> {
  readonly options = input.required<readonly FmcSegmentedOption<V>[]>();
  readonly value = model.required<V>();
  /** Accessible name of the group. */
  readonly label = input.required<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly uid = `fmc-segmented-${nextId++}`;

  protected reasonId(index: number): string {
    return `${this.uid}-reason-${index}`;
  }

  protected move(event: KeyboardEvent): void {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    // A disabled option is reached on its box, which holds the reason
    const stops = Array.from(this.host.querySelectorAll<HTMLElement>('.fmc-segmented-item')).map(
      (item) => (item.matches('[tabindex]') ? item : item.querySelector<HTMLElement>('button')!),
    );
    const from = stops.indexOf(event.target as HTMLElement);
    if (from < 0) return;
    event.preventDefault();
    stops[(from + step + stops.length) % stops.length].focus();
  }
}
