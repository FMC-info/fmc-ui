import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Gruppo di campi con un titolo: un `fieldset` con la sua `legend` (il titolo, `label`) e il
 * contenuto proiettato, dentro un riquadro leggero (form.css). Per raggruppare i campi di un form
 * lungo («Contatti», «Sede»): i lettori di schermo annunciano il titolo entrando nel gruppo.
 *
 * Il componente non decide come stanno i campi: niente flex né grid sul fieldset, la griglia
 * (anche una sottogriglia) è del contenuto. Fra i figli diretti c'è solo un po' di spazio.
 */
@Component({
  selector: 'fmc-field-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="fmc-field-group">
      <legend class="fmc-field-group-legend">{{ label() }}</legend>
      <ng-content />
    </fieldset>
  `,
})
export class FmcFieldGroup {
  /** Titolo del gruppo, letto dai lettori di schermo come nome del gruppo. */
  readonly label = input.required<string>();
}
