import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
} from '@angular/core';
import { fmcFieldError, type FmcFieldError } from './field-errors';

/**
 * Error under a field: one message, or a list. With `announce` it is a `role="alert"`: for the
 * error the page gives, not for those the field finds while one is typing.
 */
@Component({
  selector: 'fmc-field-messages',
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // No box of its own: the message stays an item of the column of the field
  host: { style: 'display: contents' },
  template: `
    @if (messages().length) {
      <!-- Two elements, not a bound role: an alert is read when it appears, not when it gets one -->
      @if (announce()) {
        <div class="fmc-field-error" role="alert" [id]="errorId()">
          <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
          @if (messages().length === 1) {
            <span>{{ messages()[0] }}</span>
          } @else {
            <ul class="fmc-field-error-list">
              @for (message of messages(); track $index) {
                <li>{{ message }}</li>
              }
            </ul>
          }
        </div>
      } @else {
        <div class="fmc-field-error" [id]="errorId()">
          <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
          @if (messages().length === 1) {
            <span>{{ messages()[0] }}</span>
          } @else {
            <ul class="fmc-field-error-list">
              @for (message of messages(); track $index) {
                <li>{{ message }}</li>
              }
            </ul>
          }
        </div>
      }
    }
  `,
})
export class FmcFieldMessages {
  readonly error = input<FmcFieldError>(null);
  readonly errorId = input.required<string>();
  readonly announce = input(false, { transform: booleanAttribute });

  protected readonly messages = computed<readonly string[]>(() => {
    const error = fmcFieldError(this.error());
    return error === null ? [] : typeof error === 'string' ? [error] : error;
  });
}
