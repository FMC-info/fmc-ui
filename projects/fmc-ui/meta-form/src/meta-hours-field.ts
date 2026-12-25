import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import type { FmcFieldError } from '@fmc/ui/form';
import { FmcOpeningHoursField, type FmcHoursServerErrors } from '@fmc/ui/opening-hours';

/**
 * Campo orari del form dei metadati. Sta in un componente a parte perché `fmc-meta-form` lo carica
 * con `@defer`: `@fmc/ui/opening-hours` arriva solo alle pagine che hanno davvero un campo orari,
 * non al pacchetto iniziale. Il controllo lo riceve dal form (nessun `ControlContainer` da qui).
 */
@Component({
  selector: 'fmc-meta-hours-field',
  imports: [ReactiveFormsModule, FmcOpeningHoursField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-opening-hours-field
      [formControl]="control()"
      [label]="label()"
      [required]="required()"
      [help]="help()"
      [tooltip]="tooltip()"
      [error]="error()"
      [serverErrors]="serverErrors()"
    />
  `,
})
export class FmcMetaHoursField {
  readonly control = input.required<FormControl>();
  readonly label = input.required<string>();
  readonly required = input(false);
  readonly help = input<string | null | undefined>(null);
  readonly tooltip = input<string | null | undefined>(null);
  /** Errore del server sul campo intero (testo) e per giorno (un oggetto nuovo a ogni `400`). */
  readonly error = input<FmcFieldError>(null);
  readonly serverErrors = input<FmcHoursServerErrors | null>(null);
}
