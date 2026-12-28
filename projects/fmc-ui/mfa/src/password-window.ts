import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { FmcConfirmDialog, fmcFocusOwnPassword, FmcOwnPasswordField } from '@fmc/ui/dialog';
import type { FmcMfaTexts } from '@fmc/ui/texts';
import { fmcApiDetail } from './mfa-api';

/** What the window says for one action. */
export interface FmcMfaPasswordAsk {
  header: string;
  message: string;
  confirmLabel: string;
  confirmTip: string;
  cancelTip: string;
  closeTip: string;
  danger?: boolean;
}

interface Pending {
  run: (password: string) => Promise<void>;
  resolve: (done: boolean) => void;
  reject: (error: unknown) => void;
}

/**
 * Asks the password of the signed-in user before one action on the second factor (AU13), as the
 * users panel does: a wrong one stays under the field, too many attempts are said in the window.
 * The password lives only while the window is open. Not part of the public API.
 */
@Component({
  selector: 'fmc-mfa-password-window',
  imports: [FmcConfirmDialog, FmcOwnPasswordField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-confirm-dialog
      [visible]="open()"
      [header]="asked()?.header ?? ''"
      [message]="asked()?.message ?? ''"
      [confirmLabel]="asked()?.confirmLabel ?? ''"
      [confirmTip]="asked()?.confirmTip ?? ''"
      [cancelLabel]="texts().cancel"
      [cancelTip]="asked()?.cancelTip ?? ''"
      [closeLabel]="texts().close"
      [closeTip]="asked()?.closeTip ?? ''"
      [danger]="asked()?.danger ?? false"
      [busy]="busy()"
      [error]="error()"
      (confirmed)="confirm()"
      (cancelled)="cancel()"
    >
      @if (open()) {
        <fmc-own-password-field
          [label]="texts().ownPasswordLabel"
          [value]="value()"
          [error]="fieldError()"
          [disabled]="busy()"
          (typed)="typed($event)"
          (entered)="confirm()"
        />
      }
    </fmc-confirm-dialog>
  `,
})
export class FmcMfaPasswordWindow {
  readonly texts = input.required<FmcMfaTexts>();

  // Kept after the close: the words must not vanish while the window goes away
  protected readonly asked = signal<FmcMfaPasswordAsk | null>(null);
  protected readonly open = signal(false);
  protected readonly value = signal('');
  protected readonly fieldError = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private pending: Pending | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.value.set(''));
  }

  /**
   * `true` once `run` went through, `false` if the user gave up, `null` while another action is
   * being asked. Any other failure of `run` closes the window and comes out of the promise.
   */
  ask(asked: FmcMfaPasswordAsk, run: Pending['run']): Promise<boolean | null> {
    if (this.pending) return Promise.resolve(null);
    this.asked.set(asked);
    this.forget();
    this.open.set(true);
    return new Promise((resolve, reject) => (this.pending = { run, resolve, reject }));
  }

  protected typed(value: string): void {
    this.value.set(value);
    this.fieldError.set('');
  }

  protected async confirm(): Promise<void> {
    const pending = this.pending;
    if (!pending || this.busy()) return;
    const password = this.value();
    if (!password) {
      this.fieldError.set(this.texts().ownPasswordRequired);
      fmcFocusOwnPassword(this.host.nativeElement);
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.fieldError.set('');
    try {
      await pending.run(password);
    } catch (error) {
      this.refused(pending, error);
      return;
    }
    this.close();
    pending.resolve(true);
  }

  protected cancel(): void {
    const pending = this.pending;
    if (!pending || this.busy()) return;
    this.close();
    pending.resolve(false);
  }

  private refused(pending: Pending, error: unknown): void {
    this.busy.set(false);
    const { status, error: body } = (error ?? {}) as { status?: number; error?: unknown };
    const wrong = status === 400 ? firstMessage(body) : null;
    if (wrong) {
      this.value.set('');
      this.fieldError.set(wrong);
      fmcFocusOwnPassword(this.host.nativeElement);
    } else if (status === 429) {
      this.error.set(fmcApiDetail(error) ?? this.texts().genericError);
    } else {
      this.close();
      pending.reject(error);
    }
  }

  private close(): void {
    this.pending = null;
    this.busy.set(false);
    this.open.set(false);
    this.forget();
  }

  private forget(): void {
    this.value.set('');
    this.fieldError.set('');
    this.error.set('');
  }
}

// DRF: `{ "current_password": ["..."] }`
function firstMessage(body: unknown): string | null {
  const value = (body as { current_password?: unknown } | null)?.current_password;
  const first: unknown = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' && first ? first : null;
}
