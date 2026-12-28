import { booleanAttribute, ChangeDetectionStrategy, Component, input, output } from '@angular/core';

let nextId = 0;

/**
 * Focus on the field inside `host`. By the DOM, not by a view query: a query keeps the destroyed
 * component, and with it the password it was showing.
 */
export function fmcFocusOwnPassword(host: HTMLElement): void {
  // A task, not afterNextRender: the same error twice renders nothing, and the field must be enabled
  setTimeout(() => host.querySelector<HTMLElement>('fmc-own-password-field input')?.focus());
}

/**
 * The password of who acts, inside a confirmation window (AU13): users panel and second factor
 * show the same field. It keeps nothing: the value belongs to whoever hosts it.
 */
@Component({
  selector: 'fmc-own-password-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <div class="fmc-field" [class.fmc-field-invalid]="!!error()">
      <label class="fmc-field-label" [for]="inputId">{{ label() }}</label>
      <input
        type="password"
        class="fmc-input"
        autocomplete="current-password"
        fmcDialogInitialFocus
        [id]="inputId"
        [value]="value()"
        [disabled]="disabled()"
        [attr.aria-invalid]="error() ? 'true' : null"
        [attr.aria-describedby]="error() ? errorId : null"
        (input)="type($event)"
        (keydown.enter)="enter($event)"
      />
      @if (error()) {
        <p [id]="errorId" class="fmc-own-password-error fmc-field-error" aria-live="assertive">
          <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
          <span>{{ error() }}</span>
        </p>
      }
    </div>
  `,
})
export class FmcOwnPasswordField {
  readonly label = input.required<string>();
  readonly value = input('');
  /** Text under the field; empty = none. */
  readonly error = input('');
  readonly disabled = input(false, { transform: booleanAttribute });

  readonly typed = output<string>();
  /** Enter in the field: the confirmation of the window. */
  readonly entered = output<void>();

  protected readonly inputId = `fmc-own-password-${++nextId}`;
  protected readonly errorId = `${this.inputId}-error`;

  protected type(event: Event): void {
    this.typed.emit((event.target as HTMLInputElement).value);
  }

  protected enter(event: Event): void {
    event.preventDefault();
    // An Enter that closes an IME composition is not a confirmation of a destructive action
    if (!(event as KeyboardEvent).isComposing) this.entered.emit();
  }
}
