import { NgTemplateOutlet } from '@angular/common';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FMC_TOAST_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FMC_SEVERITY_ICONS, type FmcToastSeverity } from './severity';

// Whole class names, so that Tailwind of the project finds them in the package
const TONES: Record<FmcToastSeverity, string> = {
  success: 'alert-success',
  info: 'alert-info',
  warn: 'alert-warning',
  error: 'alert-error',
};

export interface FmcMessageContent {
  severity: FmcToastSeverity;
  summary: string;
  detail?: string;
}

/**
 * What a page says at its head, for `fmc-message`: one message at a time. Call `clear()` when the
 * next action starts, so that the same words said twice are announced twice.
 */
export class FmcMessageState {
  private readonly current = signal<FmcMessageContent | null>(null);

  readonly severity = computed<FmcToastSeverity>(() => this.current()?.severity ?? 'info');
  readonly summary = computed(() => this.current()?.summary ?? null);
  readonly detail = computed(() => this.current()?.detail ?? null);

  show(content: FmcMessageContent): void {
    this.current.set(content);
  }

  success(summary: string, detail?: string): void {
    this.show({ severity: 'success', summary, detail });
  }

  error(summary: string, detail?: string): void {
    this.show({ severity: 'error', summary, detail });
  }

  clear(): void {
    this.current.set(null);
  }
}

/**
 * The outcome of an action at the head of a page or of a card (U10), next to the toast: a DaisyUI
 * `alert` that stays until the owner empties `summary` (the X only emits `closed`).
 *
 * The `role="status"` region is always in the page, also empty, so that what comes into it is
 * announced; an error is a `role="alert"` of its own. Empty, it takes no room.
 */
@Component({
  selector: 'fmc-message',
  imports: [NgTemplateOutlet, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.fmc-message-empty]': '!summary()' },
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    /* Out of the flow, so no gap of a flex or grid parent is left around it */
    :host.fmc-message-empty {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .fmc-message-box {
      margin-bottom: 1rem;
    }
    .fmc-message-text {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .fmc-message-summary {
      margin: 0;
      font-weight: 600;
    }
    .fmc-message-detail {
      margin: 2px 0 0;
    }
    /* A target of 44 px that does not make the box taller */
    .fmc-message-close {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.75rem;
      height: 2.75rem;
      margin: -0.75rem -0.5rem;
      border: 0;
      padding: 0;
      background: none;
      color: inherit;
      cursor: pointer;
    }
  `,
  template: `
    <div class="fmc-message-region" role="status">
      @if (summary() && severity() !== 'error') {
        <ng-container [ngTemplateOutlet]="box" />
      }
    </div>
    @if (summary() && severity() === 'error') {
      <div class="fmc-message-region" role="alert">
        <ng-container [ngTemplateOutlet]="box" />
      </div>
    }

    <ng-template #box>
      <div class="alert alert-soft fmc-message-box" [class]="tone()">
        <i class="bi" [class]="icon()" aria-hidden="true"></i>
        <div class="fmc-message-text">
          <p class="fmc-message-summary">{{ summary() }}</p>
          @if (detail()) {
            <p class="fmc-message-detail">{{ detail() }}</p>
          }
        </div>
        @if (closable()) {
          <button
            type="button"
            class="fmc-message-close"
            [attr.aria-label]="closeLabel()"
            [fmcTip]="closeTip()"
            (click)="closed.emit()"
          >
            <i class="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        }
      </div>
    </ng-template>
  `,
})
export class FmcMessage {
  // G03: default texts from the token; declared before the inputs that read it
  private readonly texts = inject(FMC_TOAST_TEXTS);

  readonly severity = input<FmcToastSeverity>('info');
  /** `null` or empty: nothing is shown. */
  readonly summary = input<string | null>(null);
  readonly detail = input<string | null>(null);
  readonly closable = input(true, { transform: booleanAttribute });
  readonly closeLabel = input(this.texts.close);
  /** Suggestion of the X (U41). */
  readonly closeTip = input(this.texts.closeTip);

  /** The X: the owner empties `summary`, and moves the focus if it wants to. */
  readonly closed = output<void>();

  protected readonly tone = computed(() => TONES[this.severity()]);
  protected readonly icon = computed(() => FMC_SEVERITY_ICONS[this.severity()]);
}
