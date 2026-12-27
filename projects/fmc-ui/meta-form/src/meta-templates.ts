// Eccezione A11: i contesti dei modelli sono `any`/`Record`, perché il form lavora su record e
// conflitti di cui non sa niente e un tipo fisso farebbe fallire `let-body` nel codice del progetto.
import { Directive, inject, input, TemplateRef } from '@angular/core';
import type { FormArray, FormGroup } from '@angular/forms';

/**
 * Modelli che il progetto proietta dentro `<fmc-meta-form>` per le eccezioni (K02), come
 * `ng-template` con una direttiva: il modello resta nel template del progetto, dove ha i suoi dati.
 *
 *   <fmc-meta-form path="clients/" [metadata]="metadata">
 *     <ng-template fmcFormSection="main" let-form>...righe annidate...</ng-template>
 *     <ng-template fmcConflicts let-conflicts="conflicts">...elenco...</ng-template>
 *   </fmc-meta-form>
 */

/** Contesto di `fmcFormSection`: il `FormGroup` del form, perché il contenuto proprio ne legga i valori. */
export interface FmcFormSectionContext {
  $implicit: FormGroup;
  form: FormGroup;
}

/**
 * Contenuto proprio di una sezione, in coda ai suoi campi, dentro lo stesso gruppo. La chiave è
 * quella del gruppo di `form_groups` (`main` se il serializer non ne dichiara, `_other` per i
 * campi che nessun gruppo cita). Una sezione con solo il modello e nessun campo si disegna.
 */
@Directive({ selector: 'ng-template[fmcFormSection]' })
export class FmcFormSection {
  readonly key = input.required<string>({ alias: 'fmcFormSection' });
  readonly template = inject<TemplateRef<FmcFormSectionContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: FmcFormSection,
    context: unknown,
  ): context is FmcFormSectionContext {
    return true;
  }
}

/** Context of `fmcFormRows`. */
export interface FmcFormRowsContext {
  $implicit: FormArray<FormGroup>;
  rows: FormArray<FormGroup>;
  /**
   * Message at a path relative to the list: `[2].email`, `[2]`, or `''`. That of the `check` of a
   * field of a row, otherwise that of the server.
   */
  error: (path: string) => string | null;
  /** Adds a row, with the values of `create` and then these, shaped like a record. */
  add: (values?: Readonly<Record<string, unknown>>) => void;
  remove: (index: number) => void;
  /** Moves a row; its messages follow it. Nothing happens outside the list. */
  move: (from: number, to: number) => void;
  /** The list `name` of the row at `index`, drawn by the form where the page puts it. */
  nested: (index: number, name: string) => FmcFormRowsOutlet | null;
  canAdd: boolean;
  canRemove: (index: number) => boolean;
}

/**
 * What `nested` gives, for `ngTemplateOutlet`:
 *
 *     @if (nested(i, 'jobs'); as jobs) {
 *       <ng-container [ngTemplateOutlet]="jobs.template" [ngTemplateOutletContext]="jobs.context" />
 *     }
 */
export interface FmcFormRowsOutlet {
  template: TemplateRef<unknown>;
  context: { $implicit: unknown };
}

/**
 * Rows of a list drawn by the page instead of the form (U33), by the name of the list (`visits.jobs`
 * for a list inside the rows of another). The legend, the message of the whole list and the live
 * region stay of the form; mark each row with `data-fmc-row` for the focus after add and remove.
 *
 *     <ng-template fmcFormRows="contacts" let-rows let-error="error" let-move="move">
 *       @for (row of rows.controls; track row; let i = $index) {
 *         <div data-fmc-row [formGroup]="row">…{{ error('[' + i + '].email') }}…</div>
 *       }
 *     </ng-template>
 */
@Directive({ selector: 'ng-template[fmcFormRows]' })
export class FmcFormRows {
  readonly key = input.required<string>({ alias: 'fmcFormRows' });
  readonly template = inject<TemplateRef<FmcFormRowsContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: FmcFormRows,
    context: unknown,
  ): context is FmcFormRowsContext {
    return true;
  }
}

/** Contesto di `fmcConflicts`: il corpo del `409` com'è, il suo `detail` e `conflicts`. */
export interface FmcConflictsContext {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $implicit: Record<string, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: Record<string, any>;
  detail: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  conflicts: any;
}

/**
 * Il contenuto della finestra di conferma del `409` (`confirm_required`), sotto il `detail`:
 * l'elenco dei conflitti lo disegna il progetto, che sa cosa contengono.
 */
@Directive({ selector: 'ng-template[fmcConflicts]' })
export class FmcConflicts {
  readonly template = inject<TemplateRef<FmcConflictsContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: FmcConflicts,
    context: unknown,
  ): context is FmcConflictsContext {
    return true;
  }
}
