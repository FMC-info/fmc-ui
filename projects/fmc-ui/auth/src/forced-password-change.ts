import { HttpErrorResponse, type HttpContext } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { FmcPasswordField } from '@fmc/ui/form';
import { FMC_AUTH_TEXTS } from '@fmc/ui/texts';
import { FmcAuthApi } from './auth-api';
import { FmcPasswordChecklist } from './password-checklist';
import { fmcPasswordRules, type FmcPasswordRule } from './password-rules';

/**
 * Pagina del cambio obbligato della password (AU08): attuale, nuova e conferma, con i requisiti
 * sotto la nuova. A cambio riuscito `changed` (la sessione è chiusa: il progetto porta
 * all'accesso); `signOut` lo esegue il progetto.
 *
 * Le password stanno solo nei campi del form: a cambio riuscito, o se la pagina viene distrutta,
 * il form si svuota (mai in archivi, indirizzo, log o segnali). Gli id dei campi sono fissi
 * (`fmc-forced-current`, `-new`, `-confirm`) perché i progetti e i loro test li ritrovino.
 * La pagina sta fuori dal layout dell'area riservata: una colonna stretta al centro.
 */

type Field = 'current' | 'next' | 'confirm';
type Messages = Partial<Record<Field, string>>;

const FIELDS: readonly Field[] = ['current', 'next', 'confirm'];
const IDS: Record<Field, string> = {
  current: 'fmc-forced-current',
  next: 'fmc-forced-new',
  confirm: 'fmc-forced-confirm',
};
// Campo del server → campo della pagina; gli altri errori 400 vanno nel riquadro in cima
const SERVER_FIELDS: readonly (readonly [string, Field])[] = [
  ['current_password', 'current'],
  ['new_password', 'next'],
];

@Component({
  selector: 'fmc-forced-password-change',
  imports: [ReactiveFormsModule, FmcPasswordField, FmcPasswordChecklist],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .fmc-auth-page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      box-sizing: border-box;
      width: 100%;
      max-width: 28rem;
      min-width: 0;
      margin-inline: auto;
      padding: 1.5rem 1rem;
      color: var(--brand-text);
      overflow-wrap: anywhere;
    }
    .fmc-auth-page p {
      margin: 0;
    }
    .fmc-auth-title {
      margin: 0;
      font-family: var(--brand-font-heading);
      font-size: 1.5rem;
      font-weight: 700;
      line-height: 1.25;
      color: var(--brand-dark);
    }
    /* Il titolo riceve il focus solo dal codice, a cambio riuscito: niente cornice */
    .fmc-auth-title:focus {
      outline: none;
    }
    .fmc-auth-form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      min-width: 0;
    }
    .fmc-auth-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .fmc-auth-actions .btn {
      max-width: 100%;
    }
    /* X03: sul telefono i pulsanti salgono a 44 px, con la variabile che DaisyUI legge */
    @media (pointer: coarse) {
      .fmc-auth-actions .btn {
        --size: 2.75rem;
      }
    }
  `,
  template: `
    <section class="fmc-auth-page" aria-labelledby="fmc-forced-title">
      <h1 id="fmc-forced-title" class="fmc-auth-title" tabindex="-1">{{ t.changeTitle }}</h1>

      @if (done()) {
        <div class="alert alert-success alert-soft" role="status">
          <i class="bi bi-check-circle" aria-hidden="true"></i>
          <span>{{ t.changed }}</span>
        </div>
      } @else {
        <p>{{ t.changeIntro }}</p>

        @if (alert(); as message) {
          <div class="alert alert-error alert-soft" role="alert">
            <i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
            <span>{{ message }}</span>
          </div>
        }

        <form
          class="fmc-auth-form"
          [formGroup]="form"
          [attr.aria-busy]="busy() || null"
          (ngSubmit)="submit()"
          novalidate
        >
          <fmc-password-field
            formControlName="current"
            fieldId="fmc-forced-current"
            autocomplete="current-password"
            required
            [label]="t.currentPasswordLabel"
            [error]="messages().current"
          />
          <fmc-password-field
            formControlName="next"
            fieldId="fmc-forced-new"
            autocomplete="new-password"
            required
            [label]="t.newPasswordLabel"
            [error]="messages().next"
          />
          <fmc-password-checklist [value]="newValue()" [rules]="rules()" />
          <fmc-password-field
            formControlName="confirm"
            fieldId="fmc-forced-confirm"
            autocomplete="new-password"
            required
            [label]="t.confirmPasswordLabel"
            [error]="messages().confirm"
          />

          <div class="fmc-auth-actions">
            <button type="submit" class="btn btn-primary" [disabled]="busy()">
              @if (busy()) {
                <span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
              }
              {{ t.changeSubmit }}
            </button>
            <button
              type="button"
              class="btn btn-ghost"
              [disabled]="signingOut()"
              (click)="signOut.emit()"
            >
              {{ t.signOut }}
            </button>
          </div>
        </form>
      }
    </section>
  `,
})
export class FmcForcedPasswordChange {
  /** Requisiti della nuova password: quelli del progetto, o i cinque di fmc-django. */
  readonly rules = input<readonly FmcPasswordRule[]>(fmcPasswordRules());
  /** Contesto delle richieste, perché gli interceptor del progetto le riconoscano. */
  readonly context = input<HttpContext | null>(null);
  /** Il progetto sta chiudendo la sessione: «Esci» si spegne. */
  readonly signingOut = input(false);

  /** Password cambiata: il server ha chiuso la sessione, si accede di nuovo. */
  readonly changed = output<void>();
  /** «Esci»: lo esegue il progetto. */
  readonly signOut = output<void>();

  private readonly api = inject(FmcAuthApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly t = inject(FMC_AUTH_TEXTS);
  protected readonly form = new FormGroup({
    current: new FormControl('', { nonNullable: true }),
    next: new FormControl('', { nonNullable: true }),
    confirm: new FormControl('', { nonNullable: true }),
  });
  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  /** Riquadro in cima: errori che non appartengono a un campo (rete, limite, 5xx). */
  protected readonly alert = signal<string | null>(null);
  /** Copia della nuova password per l'elenco dei requisiti; si svuota con il form. */
  protected readonly newValue = signal('');

  // Prima del primo invio non si segnala niente: chi sta scrivendo non va rimproverato
  private readonly attempted = signal(false);
  private readonly clientErrors = signal<Messages>({});
  private readonly serverErrors = signal<Messages>({});
  /** L'errore del server vince su quello del controllo in locale, per lo stesso campo. */
  protected readonly messages = computed<Messages>(() => ({
    ...this.clientErrors(),
    ...this.serverErrors(),
  }));

  constructor() {
    for (const field of FIELDS) {
      this.form.controls[field].valueChanges
        .pipe(takeUntilDestroyed())
        .subscribe(() => this.edited(field));
    }
    // Pagina distrutta (anche a richiesta in corso): nessuna password resta in memoria
    this.destroyRef.onDestroy(() => this.wipe());
  }

  protected submit(): void {
    // Un solo invio alla volta: Invio e clic insieme non mandano due richieste
    if (this.busy() || this.done()) return;
    this.attempted.set(true);
    this.alert.set(null);
    this.serverErrors.set({});
    const errors = this.check();
    this.clientErrors.set(errors);
    const first = FIELDS.find((field) => errors[field]);
    if (first) {
      this.focus(first);
      return;
    }
    this.send();
  }

  private send(): void {
    const { current, next } = this.form.getRawValue();
    this.busy.set(true);
    this.api
      .setPassword(current, next, this.context() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // `next` e non `complete`: `takeUntilDestroyed` completa il flusso a pagina distrutta, e
        // quello non è un successo (il 204 arriva come un solo valore, vuoto)
        next: () => this.succeed(),
        error: (error: unknown) => this.refused(error),
      });
  }

  private succeed(): void {
    this.wipe();
    this.busy.set(false);
    this.done.set(true);
    // Il form sparisce con il focus dentro: il titolo lo raccoglie, e il messaggio si legge dopo
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('h1')?.focus(), {
      injector: this.injector,
    });
    this.changed.emit();
  }

  private refused(error: unknown): void {
    this.busy.set(false);
    // Un errore che non è una risposta HTTP vale -1: né rete (0) né un corpo da mostrare
    const status = error instanceof HttpErrorResponse ? error.status : -1;
    const body: unknown = error instanceof HttpErrorResponse ? error.error : null;

    if (status === 400) {
      const fields: Messages = {};
      for (const [key, field] of SERVER_FIELDS) {
        const text = fieldMessages(body, key);
        if (text) fields[field] = text;
      }
      const first = FIELDS.find((field) => fields[field]);
      if (first) {
        this.serverErrors.set(fields);
        this.focus(first);
        return;
      }
    }
    // Il corpo si mostra solo per 400 e 429, che il server scrive per l'utente: mai quello di un
    // 5xx o di un proxy, che può nominare tabelle, percorsi o nomi interni
    const detail = status === 400 || status === 429 ? detailOf(body) : null;
    this.alert.set(detail ?? (status === 0 ? this.t.networkError : this.t.genericError));
    // Il pulsante spento durante la richiesta ha perso il focus: lo si rimette, per riprovare da
    // tastiera, ma non lo si toglie a chi nel frattempo è andato altrove
    afterNextRender(
      () => {
        const active = document.activeElement;
        if (active && active !== document.body) return;
        this.host.nativeElement.querySelector<HTMLElement>('button[type="submit"]')?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Controlli prima dell'invio, uno per campo, nell'ordine in cui si leggono. */
  private check(): Messages {
    const { current, next, confirm } = this.form.getRawValue();
    const errors: Messages = {};
    if (!current) errors.current = this.t.currentRequired;
    if (!next) errors.next = this.t.newRequired;
    else if (!this.rules().every((rule) => rule.test(next))) errors.next = this.t.rulesNotMet;
    else if (next === current) errors.next = this.t.sameAsCurrent;
    if (!confirm) errors.confirm = this.t.confirmRequired;
    else if (confirm !== next) errors.confirm = this.t.mismatch;
    return errors;
  }

  /** Chi corregge un campo vede sparire il suo errore, senza aspettare un altro invio. */
  private edited(field: Field): void {
    if (field === 'next') this.newValue.set(this.form.controls.next.value);
    if (this.serverErrors()[field]) {
      this.serverErrors.update((errors) => ({ ...errors, [field]: undefined }));
    }
    if (this.attempted()) this.clientErrors.set(this.check());
  }

  private focus(field: Field): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#${IDS[field]}`)?.focus();
  }

  /** Svuota il form e la copia dell'elenco, senza emettere eventi. */
  private wipe(): void {
    this.form.reset({ current: '', next: '', confirm: '' }, { emitEvent: false });
    this.newValue.set('');
  }
}

/** I messaggi di un campo del 400 di DRF (lista di testi o un testo solo), uniti in uno. */
function fieldMessages(body: unknown, key: string): string | null {
  if (!body || typeof body !== 'object') return null;
  const value = (body as Record<string, unknown>)[key];
  const list = Array.isArray(value) ? value : [value];
  const texts = list.filter((item): item is string => typeof item === 'string' && !!item.trim());
  return texts.length ? texts.join(' ') : null;
}

function detailOf(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const detail = (body as { detail?: unknown }).detail;
  return typeof detail === 'string' && detail.trim() ? detail : null;
}
