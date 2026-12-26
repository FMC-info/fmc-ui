import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { FMC_COPY_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { fmcCopyText } from './copy-text';

type Outcome = 'copied' | 'failed' | null;

let nextId = 0;

/**
 * A read-only value with its label and a button that copies it:
 *
 *   <fmc-copy-value label="Server user" [value]="user" placeholder="Not set" />
 *
 * The text is selectable as a whole. With no value the placeholder stands in its place and the
 * button is off. The outcome is written below and announced. Not for secrets: the value stays on
 * screen.
 */
@Component({
  selector: 'fmc-copy-value',
  imports: [FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-labelledby]': "uid + '-label'" },
  styles: `
    :host {
      display: block;
      min-width: 0;
      color: var(--brand-text);
    }
    .fmc-copy-label {
      display: block;
      font-size: 0.875rem;
      font-weight: 600;
    }
    .fmc-copy-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .fmc-copy-text {
      min-width: 0;
      overflow-wrap: anywhere;
      font-family: var(--brand-font-mono, monospace);
      user-select: all;
    }
    .fmc-copy-empty {
      color: var(--brand-text-muted);
      font-family: inherit;
      user-select: auto;
    }
    .fmc-copy-button {
      flex: none;
    }
    /* X03: 44 px on touch screens */
    @media (pointer: coarse) {
      .fmc-copy-button {
        min-width: 44px;
        min-height: 44px;
      }
    }
    .fmc-copy-status {
      display: block;
      min-height: 1.25rem;
      font-size: 0.875rem;
      color: var(--brand-text-muted);
    }
  `,
  template: `
    <span class="fmc-copy-label" [id]="uid + '-label'">{{ label() }}</span>
    <div class="fmc-copy-row">
      <span
        class="fmc-copy-text"
        [class.fmc-copy-empty]="!value()"
        [id]="uid + '-value'"
        [attr.translate]="value() ? 'no' : null"
        >{{ value() || placeholder() }}</span
      >
      <button
        type="button"
        class="btn btn-ghost btn-sm btn-square fmc-copy-button"
        [disabled]="!value()"
        [attr.aria-label]="buttonName()"
        [attr.aria-describedby]="value() ? null : uid + '-value'"
        [fmcTip]="t.copyTip"
        (click)="copy()"
      >
        <i
          class="bi"
          [class]="outcome() === 'copied' ? 'bi-check-lg' : 'bi-clipboard'"
          aria-hidden="true"
        ></i>
      </button>
    </div>
    <span class="fmc-copy-status" role="status">{{ message() }}</span>
  `,
})
export class FmcCopyValue {
  readonly label = input.required<string>();
  readonly value = input<string | null | undefined>('');
  /** Shown while there is no value. */
  readonly placeholder = input('—');

  protected readonly t = inject(FMC_COPY_TEXTS);
  protected readonly uid = `fmc-copy-${nextId++}`;
  // Starts again with every value: the outcome is about the one that was copied
  protected readonly outcome = linkedSignal<string | null | undefined, Outcome>({
    source: this.value,
    computation: () => null,
  });
  // A function as replacement: a label with «$» stays as it is
  protected readonly buttonName = computed(() =>
    this.t.copy.replace('{label}', () => this.label()),
  );
  protected readonly message = computed(() => {
    const outcome = this.outcome();
    return outcome === 'copied' ? this.t.copied : outcome === 'failed' ? this.t.copyFailed : '';
  });

  protected async copy(): Promise<void> {
    const value = this.value();
    if (!value) return;
    // Emptied first, so that a second copy is announced again
    this.outcome.set(null);
    const done = await fmcCopyText(value);
    if (this.value() === value) this.outcome.set(done ? 'copied' : 'failed');
  }
}
