// Eccezione A11: i contesti dei modelli sono `any`/`Record`, perché il form lavora su record e
// conflitti di cui non sa niente e un tipo fisso farebbe fallire `let-body` nel codice del progetto.
import { Directive, inject, input, TemplateRef } from '@angular/core';
import type { FormGroup } from '@angular/forms';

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
