import { ChangeDetectionStrategy, Component, inject, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { FmcChart, FmcStatCard } from '@fmc/ui/dashboard';
import { FmcFormDialog } from '@fmc/ui/dialog';
import { FmcToastService, FmcToast } from '@fmc/ui/feedback';
import { FmcPaginator } from '@fmc/ui/paginator';
import {
  FmcCheckboxField,
  FmcCheckboxGroupField,
  FmcDateField,
  FmcFileField,
  FmcNumberField,
  FmcPasswordField,
  FmcSelectField,
  FmcTextField,
  FmcTextareaField,
  FmcTimeField,
} from '@fmc/ui/form';
import { FmcLogDetail } from '@fmc/ui/log';

/**
 * Pagina-catalogo (S11): ogni componente del pacchetto in ogni stato, con i token del sito che la
 * mostra. Il progetto la monta in una piccola app di sola build (`catalog/`) e ne fa il prerender
 * in `design/preview/`, da aprire dal PC come file. Pagina per chi sviluppa, mai servita ai
 * visitatori: i testi sono in italiano senza traduzione. I componenti del sito pubblico (DaisyUI)
 * dipendono dal progetto e arrivano nello slot `[fmcCatalogSite]`.
 * Nel file statico non gira JavaScript: i grafici (canvas) restano vuoti, il resto è com'è.
 */

type FieldKind =
  | 'text'
  | 'email'
  | 'tel'
  | 'password'
  | 'number'
  | 'textarea'
  | 'date'
  | 'datetime'
  | 'time'
  | 'select'
  | 'checkbox'
  | 'group'
  | 'file'
  | 'image';

interface FieldState {
  name: string;
  filled?: boolean;
  required?: boolean;
  help?: string;
  error?: string;
  disabled?: boolean;
  readonly?: boolean;
}

// Valori di esempio; quello della password sono solo pallini da mostrare
const VALUES: Record<FieldKind, unknown> = {
  text: 'Mario Rossi',
  email: 'mario.rossi@example.com',
  tel: '+39 02 1234567',
  password: 'x'.repeat(12),
  number: 42,
  textarea: 'Un testo su più righe,\nper vedere il campo lungo.',
  date: '2026-12-09',
  datetime: '2026-12-09T10:30',
  time: '10:30',
  select: 2,
  checkbox: true,
  group: [1, 3],
  file: null,
  image: null,
};

const EMPTY: Record<FieldKind, unknown> = {
  ...(Object.fromEntries(Object.keys(VALUES).map((kind) => [kind, null])) as Record<
    FieldKind,
    unknown
  >),
  checkbox: false,
  group: [],
};

@Component({
  selector: 'fmc-catalog',
  imports: [
    FormsModule,
    Button,
    Message,
    TableModule,
    Tag,
    FmcChart,
    FmcStatCard,
    FmcFormDialog,
    FmcToast,
    FmcPaginator,
    FmcLogDetail,
    FmcCheckboxField,
    FmcCheckboxGroupField,
    FmcDateField,
    FmcFileField,
    FmcNumberField,
    FmcPasswordField,
    FmcSelectField,
    FmcTextField,
    FmcTextareaField,
    FmcTimeField,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Senza incapsulamento: lo stile deve raggiungere i componenti di esempio (es. la finestra)
  encapsulation: ViewEncapsulation.None,
  templateUrl: './catalog.html',
  styleUrl: './catalog.css',
})
export class FmcCatalog {
  constructor() {
    // Un toast per gravità, senza scadenza: nel file statico restano visibili
    const toasts = inject(FmcToastService);
    toasts.clear();
    toasts.add({ severity: 'success', summary: 'Salvataggio completato.', life: 0 });
    toasts.add({
      severity: 'info',
      summary: 'Informazione.',
      detail: 'Con un dettaglio.',
      life: 0,
    });
    toasts.add({ severity: 'warn', summary: 'Attenzione.', life: 0 });
    toasts.add({ severity: 'error', summary: 'Errore.', life: 0 });
  }

  protected readonly kinds: { kind: FieldKind; title: string }[] = [
    { kind: 'text', title: 'Testo breve' },
    { kind: 'email', title: 'Email' },
    { kind: 'tel', title: 'Telefono' },
    { kind: 'password', title: 'Password' },
    { kind: 'number', title: 'Numero' },
    { kind: 'textarea', title: 'Testo lungo' },
    { kind: 'date', title: 'Data' },
    { kind: 'datetime', title: 'Data e ora' },
    { kind: 'time', title: 'Ora' },
    { kind: 'select', title: 'Select' },
    { kind: 'checkbox', title: 'Casella' },
    { kind: 'group', title: 'Gruppo di caselle' },
    { kind: 'file', title: 'File' },
    { kind: 'image', title: 'Immagine' },
  ];

  protected readonly states: FieldState[] = [
    { name: 'Normale' },
    { name: 'Compilato', filled: true },
    { name: 'Obbligatorio, con aiuto', required: true, help: 'Testo di aiuto sotto il campo.' },
    { name: 'Errore', filled: true, error: 'Messaggio di errore del campo.' },
    { name: 'Disabilitato', filled: true, disabled: true },
    { name: 'Sola lettura', filled: true, readonly: true },
  ];

  protected readonly options = [
    { value: 1, label: 'Prima scelta' },
    { value: 2, label: 'Seconda scelta' },
    { value: 3, label: 'Terza scelta' },
  ];

  protected readonly rows = [
    { name: 'Alpha S.r.l.', city: 'Milano', status: 'Attivo', hours: 12.5 },
    { name: 'Beta S.p.A.', city: 'Monza', status: 'Sospeso', hours: 3 },
    { name: 'Gamma S.n.c.', city: 'Varese', status: 'Attivo', hours: 27.25 },
  ];

  protected readonly logDetail = {
    action: 'update',
    info: 'Alpha S.r.l.',
    changes: [
      { field: 'city', label: 'Città', old: 'Como', new: 'Milano' },
      { field: 'phone', label: 'Telefono', old: null, new: '+39 02 1234567' },
    ],
  };

  // Sempre lo stesso oggetto per lo stesso campo: un array nuovo a ogni controllo farebbe ripartire
  // ngModel all'infinito e il prerender non finirebbe mai
  protected value(kind: FieldKind, state: FieldState): unknown {
    return state.filled ? VALUES[kind] : EMPTY[kind];
  }

  // Esempio statico: la finestra di esempio (inline) resta aperta
  protected ignore(): void {
    /* niente da fare */
  }
}
