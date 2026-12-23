import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
} from '@angular/core';
import { FMC_DIALOG_TEXTS } from '@fmc/ui/texts';
import { CloseTrigger } from './close-guard';
import { FmcDialog } from './dialog';

/**
 * Pannello laterale (menu del gestionale su mobile, U06): `fmc-dialog` sul lato sinistro, alto
 * come lo schermo. Esc, la X e il clic fuori lo chiudono (emette `closed`, la pagina mette
 * `visible` a falso); il focus resta dentro finché è aperto e alla chiusura torna al pulsante
 * che l'ha aperto, se era ancora dentro il pannello. Colori con `panelClass`.
 */
@Component({
  selector: 'fmc-drawer',
  imports: [FmcDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-dialog
      placement="start"
      [visible]="visible()"
      [header]="header()"
      [width]="width()"
      [closeLabel]="closeLabel()"
      [closeTip]="closeTip()"
      [panelClass]="panelClass()"
      (closed)="closed.emit($event)"
      (hidden)="hidden.emit()"
    >
      <ng-content />
    </fmc-dialog>
  `,
})
export class FmcDrawer {
  // G03: default texts from the token; declared before the inputs that read it
  private readonly texts = inject(FMC_DIALOG_TEXTS);

  readonly visible = input(false, { transform: booleanAttribute });
  readonly header = input('');
  readonly width = input('min(300px, 85vw)');
  readonly closeLabel = input(this.texts.close);
  /** Suggestion of the X (U41). */
  readonly closeTip = input(this.texts.closeTip);
  readonly panelClass = input('');

  readonly closed = output<CloseTrigger>();
  readonly hidden = output<void>();
}
