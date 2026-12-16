// Eccezione A11: i contesti dei modelli (`let-row`) sono `any`, perché la tabella lavora su righe
// di cui non sa niente e un tipo fisso farebbe fallire `row.nome` nel template del progetto.
import { Directive, inject, input, TemplateRef } from '@angular/core';
import type { FmcColumn } from './table-types';

/**
 * Modelli che il progetto proietta dentro `<fmc-data-table>` per le eccezioni (K02): una cella
 * diversa dal tipo, il dettaglio di una riga, una cella iniziale. Sono `ng-template` con una
 * direttiva, non input: il modello resta nel template del progetto, dove ha i suoi dati.
 *
 *   <fmc-data-table [columns]="columns" [rows]="rows">
 *     <ng-template fmcCell="status" let-row let-value="value">...</ng-template>
 *     <ng-template fmcRowDetail let-row>...</ng-template>
 *   </fmc-data-table>
 */

/** Contesto di `fmcCell`: la riga (`let-row`), la colonna, il valore del campo e la posizione. */
export interface FmcCellContext {
  $implicit: any;
  row: any;
  column: FmcColumn<any>;
  value: unknown;
  index: number;
}

/** Contesto di `fmcRowDetail` e `fmcLeadingCell`: la riga (`let-row`) e la sua posizione. */
export interface FmcRowContext {
  $implicit: any;
  row: any;
  index: number;
}

/** Il contenuto della cella di una colonna (la chiave della colonna): vince sul tipo. */
@Directive({ selector: 'ng-template[fmcCell]' })
export class FmcCell {
  /** Chiave (`key`) della colonna. */
  readonly key = input.required<string>({ alias: 'fmcCell' });
  readonly template = inject<TemplateRef<FmcCellContext>>(TemplateRef);

  static ngTemplateContextGuard(_directive: FmcCell, context: unknown): context is FmcCellContext {
    return true;
  }
}

/** Il dettaglio che si apre sotto una riga (con `expandable` nelle opzioni). */
@Directive({ selector: 'ng-template[fmcRowDetail]' })
export class FmcRowDetail {
  readonly template = inject<TemplateRef<FmcRowContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: FmcRowDetail,
    context: unknown,
  ): context is FmcRowContext {
    return true;
  }
}

/**
 * Una cella in più davanti a ogni riga (per esempio i pulsanti di `@fmc/ui/reorder`). Il nome
 * per i lettori di schermo dell'intestazione è `leadingLabel` nelle opzioni.
 */
@Directive({ selector: 'ng-template[fmcLeadingCell]' })
export class FmcLeadingCell {
  readonly template = inject<TemplateRef<FmcRowContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: FmcLeadingCell,
    context: unknown,
  ): context is FmcRowContext {
    return true;
  }
}
