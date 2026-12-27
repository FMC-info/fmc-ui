import { HttpErrorResponse, type HttpContext } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FmcTextField } from '@fmc/ui/form';
import { FMC_MFA_TEXTS_TOKEN, type FmcMfaTexts } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { fmcMfaTexts } from './merge-texts';
import { FmcMfaApi, FmcMfaMethod, fmcApiDetail } from './mfa-api';
import { FMC_MFA_BASE_STYLES } from './mfa-styles';
import { FMC_WEBAUTHN } from './webauthn';

/**
 * Secondo passo del login (AU02): con il ticket della risposta del login l'utente conferma con la
 * passkey, con il codice dell'app o con un codice di riserva. `done` arriva a sessione aperta;
 * `backToLogin` dal pulsante «Torna all'accesso», sempre visibile: il ticket scaduto, usato o
 * esaurito risponde 400 come un codice sbagliato (il backend non li distingue di proposito), e il
 * suo messaggio dice di rifare l'accesso. Il ticket resta in memoria nella pagina, mai
 * nell'indirizzo.
 */
@Component({
  selector: 'fmc-mfa-verify',
  imports: [FormsModule, FmcTextField, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    FMC_MFA_BASE_STYLES,
    `
      .fmc-mfa-form {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .fmc-mfa-switch {
        align-self: flex-start;
      }
    `,
  ],
  template: `
    <section class="fmc-mfa-section fmc-mfa-verify" [attr.aria-labelledby]="titleId">
      <h2 #title class="fmc-mfa-title" tabindex="-1" [id]="titleId">{{ t().verifyTitle }}</h2>
      <p>{{ t().verifyIntro }}</p>

      @if (error()) {
        <div class="alert alert-error alert-soft fmc-mfa-error" role="alert">
          <i class="bi bi-exclamation-triangle" aria-hidden="true"></i> {{ error() }}
        </div>
      }

      <div class="fmc-mfa-form">
        @if (hasPasskey() && mode() !== 'backup') {
          <button
            type="button"
            class="btn btn-primary btn-sm fmc-mfa-passkey"
            [disabled]="busy()"
            [fmcTip]="t().usePasskeyTip"
            (click)="usePasskey()"
          >
            <i class="bi bi-fingerprint" aria-hidden="true"></i> {{ t().usePasskey }}
          </button>
        }

        @if (mode() === 'totp' && hasTotp()) {
          <form class="fmc-mfa-form" (ngSubmit)="submitCode('totp')">
            <fmc-text-field
              fieldId="fmc-mfa-code"
              name="code"
              autocomplete="one-time-code"
              inputmode="numeric"
              [maxlength]="6"
              required
              [label]="t().appCodeLabel"
              [help]="t().appCodeHelp"
              [error]="codeError()"
              [(ngModel)]="code"
              (ngModelChange)="appCodeTyped($event)"
            />
            <button
              type="submit"
              class="btn btn-primary btn-sm"
              [disabled]="busy()"
              [fmcTip]="t().verifySubmitTip"
            >
              {{ t().verifySubmit }}
            </button>
          </form>
        }

        @if (mode() === 'backup') {
          <form class="fmc-mfa-form" (ngSubmit)="submitCode('backup')">
            <fmc-text-field
              fieldId="fmc-mfa-backup"
              name="backup"
              autocomplete="off"
              required
              [label]="t().backupCodeLabel"
              [help]="t().backupCodeHelp"
              [error]="codeError()"
              [(ngModel)]="code"
            />
            <button
              type="submit"
              class="btn btn-primary btn-sm"
              [disabled]="busy()"
              [fmcTip]="t().verifySubmitTip"
            >
              {{ t().verifySubmit }}
            </button>
          </form>
          <button
            type="button"
            class="btn btn-ghost btn-sm fmc-mfa-switch"
            [fmcTip]="hasTotp() ? t().useAppCodeTip : t().usePasskeyTip"
            (click)="switchTo(hasTotp() ? 'totp' : 'passkey')"
          >
            {{ hasTotp() ? t().useAppCode : t().usePasskey }}
          </button>
        } @else {
          <button
            type="button"
            class="btn btn-ghost btn-sm fmc-mfa-switch"
            [fmcTip]="t().useBackupCodeTip"
            (click)="switchTo('backup')"
          >
            {{ t().useBackupCode }}
          </button>
        }
        <button
          type="button"
          class="btn btn-outline btn-sm fmc-mfa-switch"
          [fmcTip]="t().backToLoginTip"
          (click)="backToLogin.emit()"
        >
          {{ t().backToLogin }}
        </button>
      </div>
    </section>
  `,
})
export class FmcMfaVerify {
  readonly ticket = input.required<string>();
  readonly methods = input.required<FmcMfaMethod[]>();
  /** Partial texts: they win over `FMC_MFA_TEXTS_TOKEN`, key by key. */
  readonly texts = input<Partial<FmcMfaTexts> | null>(null);
  /** Context of the requests, for the site's interceptor. */
  readonly context = input<HttpContext | undefined>();

  /** Sessione aperta: la pagina prosegue come dopo un login riuscito. */
  readonly done = output<void>();
  /** «Torna all'accesso»: si torna a email e password. */
  readonly backToLogin = output<void>();

  private readonly base = inject(FMC_MFA_TEXTS_TOKEN);
  private readonly api = inject(FmcMfaApi);
  private readonly webauthn = inject(FMC_WEBAUTHN);

  protected readonly t = computed(() => fmcMfaTexts(this.texts(), this.base));
  protected readonly titleId = `fmc-mfa-verify-${nextId++}`;
  protected readonly hasTotp = computed(() => this.methods().includes('totp'));
  protected readonly hasPasskey = computed(() => this.methods().includes('passkey'));
  protected readonly mode = signal<'totp' | 'passkey' | 'backup'>('totp');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly codeError = signal<string | null>(null);
  protected code = '';

  private readonly title = viewChild<ElementRef<HTMLElement>>('title');

  constructor() {
    // Solo passkey: si parte da lì (il modo 'totp' mostrerebbe un form vuoto)
    queueMicrotask(() => {
      if (!this.hasTotp()) this.mode.set('passkey');
    });
    // Il form del login è sparito: il focus va sul titolo del passo nuovo, non sul body
    afterNextRender(() => this.title()?.nativeElement.focus());
  }

  protected switchTo(mode: 'totp' | 'passkey' | 'backup'): void {
    this.mode.set(mode);
    this.code = '';
    this.error.set(null);
    this.codeError.set(null);
  }

  /** Sesta cifra del codice dell'app: invio automatico (decisione 25), senza attendere il clic. */
  protected appCodeTyped(value: string): void {
    if (fmcIsAppCode(value) && !this.busy()) void this.submitCode('totp');
  }

  protected async submitCode(method: 'totp' | 'backup'): Promise<void> {
    // Invio già in corso (automatico alla sesta cifra, poi Invio): un solo tentativo
    if (this.busy()) return;
    const code = this.code.trim();
    if (!code) {
      this.codeError.set(this.t().codeRequired);
      return;
    }
    await this.run(
      () => firstValueFrom(this.api.verify(this.ticket(), method, { code }, this.context())),
      true,
    );
  }

  protected async usePasskey(): Promise<void> {
    if (!this.webauthn.supported()) {
      this.error.set(this.t().passkeyUnsupported);
      return;
    }
    await this.run(async () => {
      const options = await firstValueFrom(
        this.api.passkeyLoginOptions(this.ticket(), this.context()),
      );
      let credential;
      try {
        credential = await this.webauthn.get(options);
      } catch {
        // L'utente ha chiuso la richiesta del browser o la passkey non c'è: si sceglie altro
        throw new PasskeyCancelled();
      }
      await firstValueFrom(
        this.api.verify(this.ticket(), 'passkey', { credential }, this.context()),
      );
    }, false);
  }

  private async run(action: () => Promise<unknown>, fieldError: boolean): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.codeError.set(null);
    try {
      await action();
      this.done.emit();
    } catch (err) {
      this.showError(err, fieldError);
    } finally {
      this.busy.set(false);
    }
  }

  private showError(err: unknown, fieldError: boolean): void {
    if (err instanceof PasskeyCancelled) {
      this.error.set(this.t().passkeyCancelled);
      return;
    }
    const detail = fmcApiDetail(err);
    const status = err instanceof HttpErrorResponse ? err.status : 0;
    // Il codice sbagliato va sotto il campo; troppe richieste (429) e il resto in cima
    if (status === 400 && detail && fieldError) this.codeError.set(detail);
    else this.error.set(detail ?? this.t().genericError);
  }
}

class PasskeyCancelled extends Error {}

/** Codice completo dell'app di autenticazione: 6 cifre, spazi ai lati ammessi. */
export function fmcIsAppCode(value: string | null | undefined): boolean {
  return /^\d{6}$/.test((value ?? '').trim());
}

let nextId = 0;
