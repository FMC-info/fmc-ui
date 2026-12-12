import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { FmcToastService } from '@fmc/ui/feedback';
import { FMC_API_BASE, fmcApiUrl } from '@fmc/ui/http';
import {
  FmcCheckboxField,
  FmcNumberField,
  FmcPasswordField,
  FmcTextField,
  FmcTextareaField,
} from '@fmc/ui/form';

/**
 * Pagina delle Impostazioni dello staff: posta in uscita e destinatari delle notifiche.
 *
 * L'API (`api/manage/system/settings/`, riga unica) accetta solo GET e PATCH. Si invia solo ciò
 * che è cambiato: così un campo non toccato non sovrascrive un valore modificato altrove. La
 * password non torna mai dal server (c'è solo `mail_password_set`): il campo parte vuoto e si
 * invia solo se compilato, perché vuoto significa «tieni quella salvata».
 * I testi sono un input con il default in inglese: il progetto passa le traduzioni.
 */

/** Come arrivano le impostazioni dall'API. */
export interface FmcAppSettingsData {
  mail_host: string;
  mail_port: number | null;
  mail_username: string;
  mail_password_set: boolean;
  mail_use_tls: boolean;
  mail_use_ssl: boolean;
  mail_from_email: string;
  notify_recipients: string;
  simulate_send: boolean;
  updated_at?: string | null;
}

/** Valori del form (la password è solo in scrittura). */
interface FormValues {
  mail_host: string;
  mail_port: number | null;
  mail_username: string;
  mail_password: string;
  mail_use_tls: boolean;
  mail_use_ssl: boolean;
  mail_from_email: string;
  notify_recipients: string;
  simulate_send: boolean;
}

type FieldName = keyof FormValues;

export interface FmcAppSettingsTexts {
  loading: string;
  loadError: string;
  mailTitle: string;
  host: string;
  port: string;
  username: string;
  password: string;
  passwordSet: string;
  passwordNotSet: string;
  useTls: string;
  useSsl: string;
  fromEmail: string;
  simulateSend: string;
  simulateSendHelp: string;
  notifyTitle: string;
  recipients: string;
  recipientsHelp: string;
  save: string;
  saving: string;
  cancel: string;
  saved: string;
  saveError: string;
  showPassword: string;
  hidePassword: string;
}

export const FMC_APP_SETTINGS_TEXTS: FmcAppSettingsTexts = {
  loading: 'Loading settings…',
  loadError: 'The settings could not be loaded.',
  mailTitle: 'Outgoing mail',
  host: 'SMTP server',
  port: 'Port',
  username: 'Username',
  password: 'Password',
  // Al massimo 40 caratteri: più lunghi andrebbero nel fumetto e lo stato non si vedrebbe
  passwordSet: 'Saved. Leave empty to keep it.',
  passwordNotSet: 'Not saved. Leave empty for no password.',
  useTls: 'Use TLS',
  useSsl: 'Use SSL',
  fromEmail: 'Sender address',
  simulateSend: 'Simulate sending',
  simulateSendHelp: 'Emails are really sent, but only to the sender, not to the recipients.',
  notifyTitle: 'Contact notifications',
  recipients: 'Recipients',
  recipientsHelp: 'One email address per line.',
  save: 'Save',
  saving: 'Saving…',
  cancel: 'Cancel',
  saved: 'Settings saved.',
  saveError: 'The settings could not be saved.',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
};

const SETTINGS_URL = 'api/manage/system/settings/';
const FIELDS: readonly FieldName[] = [
  'mail_host',
  'mail_port',
  'mail_username',
  'mail_password',
  'mail_use_tls',
  'mail_use_ssl',
  'mail_from_email',
  'notify_recipients',
  'simulate_send',
];

function toValues(data: FmcAppSettingsData): FormValues {
  return {
    mail_host: data.mail_host ?? '',
    mail_port: data.mail_port ?? null,
    mail_username: data.mail_username ?? '',
    mail_password: '',
    mail_use_tls: !!data.mail_use_tls,
    mail_use_ssl: !!data.mail_use_ssl,
    mail_from_email: data.mail_from_email ?? '',
    notify_recipients: data.notify_recipients ?? '',
    simulate_send: !!data.simulate_send,
  };
}

@Component({
  selector: 'fmc-app-settings',
  imports: [
    ReactiveFormsModule,
    FmcTextField,
    FmcNumberField,
    FmcPasswordField,
    FmcTextareaField,
    FmcCheckboxField,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .fmc-settings-card {
      background: var(--brand-bg);
    }
    /* padding a zero: i siti danno spesso uno stile globale ai section delle pagine pubbliche */
    .fmc-settings-group {
      display: grid;
      gap: 1rem;
      padding: 0;
    }
    .fmc-settings-group + .fmc-settings-group {
      margin-top: 1.5rem;
    }
    .fmc-settings-title {
      font-size: 1.125rem;
      font-weight: 600;
    }
    .fmc-settings-actions {
      display: flex;
      gap: 0.5rem;
      margin-top: 1.5rem;
    }
  `,
  template: `
    @if (loading()) {
      <p class="flex items-center gap-2">
        <span class="loading loading-spinner" aria-hidden="true"></span>
        <span class="sr-only">{{ t().loading }}</span>
      </p>
    } @else if (loadFailed()) {
      <div class="alert alert-error alert-soft" role="alert">{{ t().loadError }}</div>
    } @else {
      <form
        class="card fmc-settings-card shadow-sm"
        [formGroup]="form"
        (ngSubmit)="save()"
        novalidate
      >
        <div class="card-body">
          @if (detail(); as message) {
            <div class="alert alert-error alert-soft" role="alert">{{ message }}</div>
          }

          <section class="fmc-settings-group" aria-labelledby="fmc-settings-mail">
            <h2 id="fmc-settings-mail" class="fmc-settings-title">{{ t().mailTitle }}</h2>
            <fmc-text-field
              formControlName="mail_host"
              fieldId="fmc-settings-host"
              [label]="t().host"
              [error]="errors()['mail_host']"
            />
            <fmc-number-field
              formControlName="mail_port"
              fieldId="fmc-settings-port"
              [label]="t().port"
              [min]="1"
              [max]="65535"
              [step]="1"
              [error]="errors()['mail_port']"
            />
            <fmc-text-field
              formControlName="mail_username"
              fieldId="fmc-settings-username"
              autocomplete="off"
              [label]="t().username"
              [error]="errors()['mail_username']"
            />
            <fmc-password-field
              formControlName="mail_password"
              fieldId="fmc-settings-password"
              autocomplete="new-password"
              [label]="t().password"
              [help]="passwordHelp()"
              [showLabel]="t().showPassword"
              [hideLabel]="t().hidePassword"
              [error]="errors()['mail_password']"
            />
            <fmc-checkbox-field
              formControlName="mail_use_tls"
              fieldId="fmc-settings-tls"
              [label]="t().useTls"
              [error]="errors()['mail_use_tls']"
            />
            <fmc-checkbox-field
              formControlName="mail_use_ssl"
              fieldId="fmc-settings-ssl"
              [label]="t().useSsl"
              [error]="errors()['mail_use_ssl']"
            />
            <fmc-text-field
              formControlName="mail_from_email"
              fieldId="fmc-settings-from"
              type="email"
              [label]="t().fromEmail"
              [error]="errors()['mail_from_email']"
            />
            <fmc-checkbox-field
              formControlName="simulate_send"
              fieldId="fmc-settings-simulate"
              [label]="t().simulateSend"
              [help]="simulating() ? null : t().simulateSendHelp"
              [error]="errors()['simulate_send']"
            />
            <!-- Con il modo acceso l'avviso è uno stato, sempre visibile (non un aiuto, che se
                 lungo andrebbe nel fumetto) -->
            @if (simulating()) {
              <p class="fmc-field-help" id="fmc-settings-simulate-status" role="status">
                {{ t().simulateSendHelp }}
              </p>
            }
          </section>

          <section class="fmc-settings-group" aria-labelledby="fmc-settings-notify">
            <h2 id="fmc-settings-notify" class="fmc-settings-title">{{ t().notifyTitle }}</h2>
            <fmc-textarea-field
              formControlName="notify_recipients"
              fieldId="fmc-settings-recipients"
              [label]="t().recipients"
              [help]="t().recipientsHelp"
              [rows]="4"
              [error]="errors()['notify_recipients']"
            />
          </section>

          <div class="fmc-settings-actions">
            <button type="submit" class="btn btn-primary btn-sm" [disabled]="saving()">
              @if (saving()) {
                <span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
                <span class="sr-only">{{ t().saving }}</span>
              }
              <span [attr.aria-hidden]="saving() || null">{{ t().save }}</span>
            </button>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              [disabled]="!dirty() || saving()"
              (click)="cancel()"
            >
              {{ t().cancel }}
            </button>
          </div>
        </div>
      </form>
    }
  `,
})
export class FmcAppSettings {
  /** Testi tradotti dal progetto; quelli mancanti restano in inglese. */
  readonly texts = input<Partial<FmcAppSettingsTexts>>({});

  private readonly http = inject(HttpClient);
  // Prefisso del progetto (es. la lingua) davanti all'indirizzo relativo
  private readonly url = fmcApiUrl(inject(FMC_API_BASE), SETTINGS_URL);
  private readonly toast = inject(FmcToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly t = computed(() => ({ ...FMC_APP_SETTINGS_TEXTS, ...this.texts() }));
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly saving = signal(false);
  protected readonly detail = signal<string | null>(null);
  protected readonly errors = signal<Partial<Record<FieldName, string>>>({});

  protected readonly form = new FormGroup({
    mail_host: new FormControl('', { nonNullable: true }),
    mail_port: new FormControl<number | null>(null),
    mail_username: new FormControl('', { nonNullable: true }),
    mail_password: new FormControl('', { nonNullable: true }),
    mail_use_tls: new FormControl(false, { nonNullable: true }),
    mail_use_ssl: new FormControl(false, { nonNullable: true }),
    mail_from_email: new FormControl('', { nonNullable: true }),
    notify_recipients: new FormControl('', { nonNullable: true }),
    simulate_send: new FormControl(false, { nonNullable: true }),
  });

  private readonly saved = signal<FormValues | null>(null);
  private readonly passwordSet = signal(false);
  private readonly current = signal<FormValues | null>(null);

  protected readonly passwordHelp = computed(() =>
    this.passwordSet() ? this.t().passwordSet : this.t().passwordNotSet,
  );
  protected readonly simulating = computed(() => !!this.current()?.simulate_send);
  protected readonly dirty = computed(() => this.changedFields().length > 0);

  constructor() {
    // Il form non è un signal: ne copio il valore a ogni modifica per calcolare «dirty»
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.current.set(this.form.getRawValue()));
    this.http
      .get<FmcAppSettingsData>(this.url)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.apply(data);
          this.loading.set(false);
        },
        error: () => {
          this.loadFailed.set(true);
          this.loading.set(false);
        },
      });
  }

  private changedFields(): FieldName[] {
    const saved = this.saved();
    const now = this.current();
    if (!saved || !now) return [];
    return FIELDS.filter((f) => now[f] !== saved[f]);
  }

  /** Mette nel form i valori del server e svuota la password. */
  private apply(data: FmcAppSettingsData): void {
    const values = toValues(data);
    this.passwordSet.set(!!data.mail_password_set);
    this.saved.set(values);
    this.form.reset(values);
    this.current.set(values);
  }

  protected cancel(): void {
    const saved = this.saved();
    if (!saved) return;
    this.errors.set({});
    this.detail.set(null);
    this.form.reset(saved);
    this.current.set(saved);
  }

  protected save(): void {
    if (this.saving()) return;
    const now = this.form.getRawValue();
    const body: Partial<Record<FieldName, unknown>> = {};
    for (const f of this.changedFields()) {
      // Password vuota = conserva quella salvata, quindi non si invia
      if (f === 'mail_password' && !now.mail_password) continue;
      body[f] = now[f];
    }
    this.errors.set({});
    this.detail.set(null);
    this.saving.set(true);
    this.http
      .patch<FmcAppSettingsData>(this.url, body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.apply(data);
          this.saving.set(false);
          this.toast.add({ severity: 'success', summary: this.t().saved });
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.showErrors(err);
        },
      });
  }

  /** Errori DRF: `{campo: [messaggi]}` sotto il campo, `detail` e il resto nell'alert. */
  private showErrors(err: HttpErrorResponse): void {
    const body: unknown = err.error;
    const fieldErrors: Partial<Record<FieldName, string>> = {};
    const general: string[] = [];
    if (err.status === 400 && body && typeof body === 'object') {
      for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
        const text = Array.isArray(value) ? value.join(' ') : String(value);
        if ((FIELDS as readonly string[]).includes(key)) fieldErrors[key as FieldName] = text;
        else general.push(text);
      }
    }
    this.errors.set(fieldErrors);
    if (general.length) this.detail.set(general.join(' '));
    else if (!Object.keys(fieldErrors).length) this.detail.set(this.t().saveError);
  }
}
