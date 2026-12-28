import { NgTemplateOutlet } from '@angular/common';
import type { HttpContext } from '@angular/common/http';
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
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FmcTextField, ɵFMC_CARD_ACTIONS } from '@fmc/ui/form';
import { FMC_MFA_TEXTS_TOKEN, type FmcMfaTexts } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { fmcTrackUnsavedChanges } from '@fmc/ui/unsaved-changes';
import { FmcMfaBackupCodes } from './backup-codes';
import { FMC_MFA_SETUP_HOST, fmcCodesRequest, fmcOutcomeUnknown } from './codes-request';
import { fmcMfaTexts } from './merge-texts';
import {
  FmcMfaApi,
  FmcMfaMethod,
  type FmcTotpSetup,
  type FmcWebAuthnOptions,
  fmcApiDetail,
} from './mfa-api';
import { FMC_MFA_BASE_STYLES } from './mfa-styles';
import { fmcIsAppCode } from './mfa-verify';
import { FmcMfaPasswordWindow } from './password-window';
import { FMC_QR_MATRIX, FMC_WEBAUTHN, fmcQrPath } from './webauthn';

/**
 * Attivazione di un metodo della doppia chiave (AU03): app di autenticazione (QR e chiave da
 * scrivere a mano, poi il primo codice) o passkey (nome, poi la richiesta del browser).
 * - Con `ticket` è la prima configurazione del login, quando la verifica è obbligatoria e
 *   manca: la conferma apre anche la sessione. Senza ticket vale per l'utente collegato.
 * - `methods` limita la scelta (quelli permessi dal backend; uno solo salta la scelta).
 * - Senza ticket il primo passo di un metodo chiede la password dell'utente in una finestra
 *   (fmc-django 0.9.0): prima del QR e prima della richiesta del browser per la passkey.
 * - Alla prima attivazione il backend crea i codici di riserva: si mostrano una volta, e `done`
 *   arriva dopo «Ho salvato i codici»; se non ce ne sono di nuovi arriva subito.
 * - `cancelled`: «Indietro» dalla scelta, o la finestra chiusa quando il metodo è uno solo, per
 *   chi ha aperto il componente; con il ticket al suo posto c'è `backToLogin`.
 */
type Step = 'choose' | 'totp' | 'passkey' | 'codes';

@Component({
  selector: 'fmc-mfa-setup',
  imports: [
    FormsModule,
    NgTemplateOutlet,
    FmcTextField,
    FmcMfaBackupCodes,
    FmcMfaPasswordWindow,
    FmcTip,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    FMC_MFA_BASE_STYLES,
    `
      .fmc-mfa-choices {
        display: grid;
        gap: 12px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .fmc-mfa-choice {
        display: flex;
        width: 100%;
        align-items: flex-start;
        gap: 12px;
        padding: 14px 16px;
        border: 1px solid var(--brand-border);
        border-radius: 8px;
        background: var(--brand-bg);
        color: inherit;
        text-align: left;
        cursor: pointer;
      }
      .fmc-mfa-choice:hover,
      .fmc-mfa-choice:focus-visible {
        border-color: var(--brand-primary);
      }
      .fmc-mfa-choice i {
        font-size: 1.5rem;
        line-height: 1;
      }
      .fmc-mfa-choice strong {
        display: block;
      }
      .fmc-mfa-form {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      /* QR scuro su chiaro, il contrasto massimo che le app sanno leggere */
      .fmc-mfa-qr {
        display: block;
        padding: 8px;
        border: 1px solid var(--brand-border);
        border-radius: 8px;
        background: var(--brand-bg);
      }
      .fmc-mfa-qr-bg {
        fill: var(--brand-bg);
      }
      .fmc-mfa-qr-dots {
        fill: var(--brand-dark);
      }
      .fmc-mfa-secret {
        font-family: var(--brand-font-mono, monospace);
        letter-spacing: 1px;
        word-break: break-all;
      }
    `,
  ],
  template: `
    @if (step() === 'codes') {
      <fmc-mfa-backup-codes [codes]="codes()" [texts]="texts()" (done)="codesKept()" />
    } @else {
      <section class="fmc-mfa-section fmc-mfa-setup" [attr.aria-labelledby]="titleId">
        <h2 #title class="fmc-mfa-title" tabindex="-1" [id]="titleId">{{ t().setupTitle }}</h2>
        @if (ticket()) {
          <p>{{ t().setupIntro }}</p>
        }

        @if (error()) {
          <div class="alert alert-error alert-soft fmc-mfa-error" role="alert">
            <i class="bi bi-exclamation-triangle" aria-hidden="true"></i> {{ error() }}
          </div>
        }

        @switch (step()) {
          @case ('choose') {
            @if (!choices().length) {
              <!-- Solo passkey permessa e browser senza WebAuthn: lo si dice invece di un elenco vuoto -->
              <div class="alert alert-warning alert-soft" role="alert">
                <i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
                {{ t().passkeyUnsupported }}
              </div>
            }
            <ul class="fmc-mfa-choices">
              @if (canUse('totp')) {
                <li>
                  <button
                    type="button"
                    class="fmc-mfa-choice"
                    [fmcTip]="t().chooseAppTip"
                    (click)="startTotp()"
                  >
                    <i class="bi bi-phone" aria-hidden="true"></i>
                    <span>
                      <strong>{{ t().chooseApp }}</strong>
                      {{ t().chooseAppHelp }}
                    </span>
                  </button>
                </li>
              }
              @if (canUse('passkey')) {
                <li>
                  <button
                    type="button"
                    class="fmc-mfa-choice"
                    [fmcTip]="t().choosePasskeyTip"
                    (click)="goTo('passkey')"
                  >
                    <i class="bi bi-fingerprint" aria-hidden="true"></i>
                    <span>
                      <strong>{{ t().choosePasskey }}</strong>
                      {{ t().choosePasskeyHelp }}
                    </span>
                  </button>
                </li>
              }
            </ul>
            <div
              class="fmc-mfa-actions"
              [class.fmc-form-actions]="!inCard"
              [class.fmc-auth-stack]="inCard"
            >
              @if (ticket()) {
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  [fmcTip]="t().backToLoginTip"
                  (click)="backToLogin.emit()"
                >
                  {{ t().backToLogin }}
                </button>
              } @else {
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  [fmcTip]="t().backTip"
                  (click)="cancelled.emit()"
                >
                  {{ t().back }}
                </button>
              }
            </div>
          }
          @case ('totp') {
            <form class="fmc-mfa-form" (ngSubmit)="confirmTotp()">
              <p>{{ t().appStep1 }}</p>
              @if (qr(); as q) {
                <svg
                  class="fmc-mfa-qr"
                  role="img"
                  width="184"
                  height="184"
                  shape-rendering="crispEdges"
                  [attr.viewBox]="'0 0 ' + q.side + ' ' + q.side"
                  [attr.aria-label]="t().qrLabel"
                >
                  <rect class="fmc-mfa-qr-bg" width="100%" height="100%" />
                  <path class="fmc-mfa-qr-dots" [attr.d]="q.path" />
                </svg>
              }
              @if (secret()) {
                <p>
                  {{ t().secretLabel }}:
                  <code class="fmc-mfa-secret">{{ secret() }}</code>
                </p>
              }
              <p>{{ t().appStep2 }}</p>
              <fmc-text-field
                fieldId="fmc-mfa-setup-code"
                name="code"
                autocomplete="one-time-code"
                inputmode="numeric"
                [maxlength]="6"
                required
                [label]="t().appCodeLabel"
                [error]="fieldError()"
                [(ngModel)]="code"
                (ngModelChange)="appCodeTyped($event)"
              />
              <ng-template #back>
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  [disabled]="busy()"
                  [fmcTip]="backTip()"
                  (click)="goBack()"
                >
                  {{ backLabel() }}
                </button>
              </ng-template>
              <ng-template #confirm>
                <button
                  type="submit"
                  class="btn btn-primary btn-sm"
                  [disabled]="busy() || !secret()"
                  [fmcTip]="t().confirmAppTip"
                >
                  {{ t().confirmApp }}
                </button>
              </ng-template>
              <div
                class="fmc-mfa-actions"
                [class.fmc-form-actions]="!inCard"
                [class.fmc-auth-stack]="inCard"
              >
                <ng-container [ngTemplateOutlet]="inCard ? confirm : back" />
                <ng-container [ngTemplateOutlet]="inCard ? back : confirm" />
              </div>
            </form>
          }
          @case ('passkey') {
            <form class="fmc-mfa-form" (ngSubmit)="createPasskey()">
              <fmc-text-field
                fieldId="fmc-mfa-passkey-name"
                name="passkeyName"
                [maxlength]="100"
                [label]="t().passkeyNameLabel"
                [help]="t().passkeyNameHelp"
                [(ngModel)]="passkeyName"
              />
              <ng-template #back>
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  [disabled]="busy()"
                  [fmcTip]="backTip()"
                  (click)="goBack()"
                >
                  {{ backLabel() }}
                </button>
              </ng-template>
              <ng-template #create>
                <button
                  type="submit"
                  class="btn btn-primary btn-sm"
                  [disabled]="busy()"
                  [fmcTip]="t().createPasskeyTip"
                >
                  <i class="bi bi-fingerprint" aria-hidden="true"></i> {{ t().createPasskey }}
                </button>
              </ng-template>
              <div
                class="fmc-mfa-actions"
                [class.fmc-form-actions]="!inCard"
                [class.fmc-auth-stack]="inCard"
              >
                <ng-container [ngTemplateOutlet]="inCard ? create : back" />
                <ng-container [ngTemplateOutlet]="inCard ? back : create" />
              </div>
            </form>
          }
        }
      </section>
    }
    <fmc-mfa-password-window [texts]="t()" />
  `,
})
export class FmcMfaSetup {
  /** Ticket di configurazione del login; vuoto per l'utente collegato. */
  readonly ticket = input<string | null>(null);
  readonly methods = input<FmcMfaMethod[]>(['totp', 'passkey']);
  /** Partial texts: they win over `FMC_MFA_TEXTS_TOKEN`, key by key. */
  readonly texts = input<Partial<FmcMfaTexts> | null>(null);
  /** Context of the requests, for the site's interceptor. */
  readonly context = input<HttpContext | undefined>();

  readonly done = output<void>();
  readonly cancelled = output<void>();
  /** «Torna all'accesso» nella prima configurazione (ticket scaduto o ripensamento). */
  readonly backToLogin = output<void>();

  protected readonly inCard = inject(ɵFMC_CARD_ACTIONS);
  private readonly base = inject(FMC_MFA_TEXTS_TOKEN);
  private readonly api = inject(FmcMfaApi);
  private readonly webauthn = inject(FMC_WEBAUTHN);
  private readonly qrMatrix = inject(FMC_QR_MATRIX);
  private readonly injector = inject(Injector);
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');
  private readonly passwordWindow = viewChild.required(FmcMfaPasswordWindow);

  protected readonly t = computed(() => fmcMfaTexts(this.texts(), this.base));
  protected readonly titleId = `fmc-mfa-setup-${nextId++}`;
  protected readonly choices = computed(() =>
    this.methods().filter((m) => m !== 'passkey' || this.webauthn.supported()),
  );
  protected readonly step = signal<Step>('choose');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldError = signal<string | null>(null);
  protected readonly secret = signal<string | null>(null);
  protected readonly qr = signal<{ side: number; path: string } | null>(null);
  protected readonly codes = signal<string[]>([]);
  protected code = '';
  protected passkeyName = '';
  private readonly codesRequest = fmcCodesRequest(() => this.t());
  private readonly destroyRef = inject(DestroyRef);
  private readonly owner = inject(FMC_MFA_SETUP_HOST, { optional: true });
  private kept = false;

  constructor() {
    // U29: the codes on screen are shown once, leaving asks first
    fmcTrackUnsavedChanges(() => !this.kept && this.codes().length > 0);
    // Un solo metodo possibile: niente scelta (dopo il primo disegno: la finestra ci deve essere)
    afterNextRender(() => {
      const only = this.choices();
      if (only.length === 1) {
        if (only[0] === 'totp') void this.startTotp();
        else this.goTo('passkey');
      } else {
        this.title()?.nativeElement.focus();
      }
    });
  }

  /** Cambio di passo: il pulsante premuto sparisce, il focus va sul titolo (non sul body). */
  protected goTo(step: Step): void {
    this.step.set(step);
    this.focusTitle();
  }

  private focusTitle(): void {
    afterNextRender(() => this.title()?.nativeElement.focus(), { injector: this.injector });
  }

  protected canUse(method: FmcMfaMethod): boolean {
    return this.choices().includes(method);
  }

  /** Con più metodi si torna alla scelta; con uno solo si esce (al login o da chi l'ha aperto). */
  protected readonly backLabel = computed(() =>
    this.choices().length <= 1 && this.ticket() ? this.t().backToLogin : this.t().back,
  );
  protected readonly backTip = computed(() =>
    this.choices().length <= 1 && this.ticket() ? this.t().backToLoginTip : this.t().backTip,
  );

  protected goBack(): void {
    if (this.choices().length > 1) {
      this.goTo('choose');
      this.error.set(null);
      this.fieldError.set(null);
    } else if (this.ticket()) {
      this.backToLogin.emit();
    } else {
      this.cancelled.emit();
    }
  }

  protected async startTotp(): Promise<void> {
    // Via la chiave di un tentativo precedente prima di chiederne una nuova
    this.secret.set(null);
    this.qr.set(null);
    this.code = '';
    if (!this.ticket()) {
      await this.askForApp();
      return;
    }
    this.goTo('totp');
    await this.run(async () => {
      const setup = await firstValueFrom(this.api.totpSetup(this.ticket(), this.context()));
      await this.showKey(setup);
    });
  }

  // Signed in: the password first, so neither the key nor the QR show without it
  private async askForApp(): Promise<void> {
    let setup: FmcTotpSetup | undefined;
    const done = await this.askPassword(this.t().setUpApp, async (password) => {
      setup = await firstValueFrom(this.api.totpSetup(null, this.context(), password));
    });
    if (done && setup) {
      this.goTo('totp');
      await this.showKey(setup);
    } else if (this.choices().length <= 1) {
      // Nothing else to choose here: given up, back to whoever opened the component; refused, the
      // window had no button to return to (X01)
      if (done === false) this.cancelled.emit();
      else this.focusTitle();
    }
  }

  /** `null`: nothing to do, the action was refused (said at the head) or is being asked already. */
  private async askPassword(
    header: string,
    action: (password: string) => Promise<void>,
  ): Promise<boolean | null> {
    const t = this.t();
    this.error.set(null);
    try {
      return await this.passwordWindow().ask(
        {
          header,
          message: t.addMessage,
          confirmLabel: t.continueLabel,
          confirmTip: t.continueTip,
          cancelTip: t.discardTip,
          closeTip: t.discardTip,
        },
        action,
      );
    } catch (err) {
      this.error.set(fmcApiDetail(err) ?? t.genericError);
      return null;
    }
  }

  private async showKey(setup: FmcTotpSetup): Promise<void> {
    this.secret.set(setup.secret);
    try {
      const matrix = await this.qrMatrix(setup.uri);
      this.qr.set({ side: matrix.size + 2, path: fmcQrPath(matrix) });
    } catch {
      // Senza QR resta la chiave da scrivere a mano
      this.qr.set(null);
    }
  }

  /** Sesta cifra del primo codice: conferma automatica (decisione 25), se la chiave è arrivata. */
  protected appCodeTyped(value: string): void {
    if (fmcIsAppCode(value) && this.secret() && !this.busy()) void this.confirmTotp();
  }

  protected async confirmTotp(): Promise<void> {
    // Conferma già in corso (automatica alla sesta cifra, poi Invio): un solo tentativo
    if (this.busy()) return;
    const code = this.code.trim();
    if (!code) {
      this.fieldError.set(this.t().codeRequired);
      return;
    }
    await this.run(
      () =>
        this.turnOn(() =>
          firstValueFrom(this.api.totpConfirm(code, this.ticket(), this.context())),
        ),
      true,
    );
  }

  protected async createPasskey(): Promise<void> {
    let options: FmcWebAuthnOptions | undefined;
    // Signed in: the password before the browser creates anything
    if (!this.ticket()) {
      const done = await this.askPassword(this.t().addPasskey, async (password) => {
        options = await firstValueFrom(
          this.api.passkeyRegisterOptions(null, this.context(), password),
        );
      });
      if (!done) return;
    }
    await this.run(async () => {
      options ??= await firstValueFrom(
        this.api.passkeyRegisterOptions(this.ticket(), this.context()),
      );
      let credential;
      try {
        credential = await this.webauthn.create(options);
      } catch {
        this.error.set(this.t().passkeyCancelled);
        return;
      }
      // Left while the browser asked: nobody is there to see the codes, so nothing is registered
      if (this.destroyRef.destroyed) return;
      const name = this.passkeyName.trim();
      await this.turnOn(() =>
        firstValueFrom(this.api.passkeyRegister(credential, name, this.ticket(), this.context())),
      );
    });
  }

  // The request that turns a method on is answered with codes shown once
  private async turnOn(request: () => Promise<{ backup_codes: string[] }>): Promise<void> {
    let unknown = false;
    // Asked before the request; no host is the sign-in, where the method is the first one
    const kept = this.owner?.hasCodes() ?? false;
    try {
      const { backup_codes } = await this.codesRequest(request, kept ? 'kept' : 'first');
      if (!this.destroyRef.destroyed) this.finish(backup_codes);
    } catch (error) {
      unknown = fmcOutcomeUnknown(error);
      if (!unknown) throw error;
      // With no codes before, the method may be on and its codes gone: more than a generic failure
      this.error.set(kept ? this.t().genericError : this.t().codesNotShown);
    } finally {
      if (unknown || this.destroyRef.destroyed) this.owner?.reload();
    }
  }

  protected codesKept(): void {
    this.kept = true;
    this.done.emit();
  }

  private finish(codes: string[]): void {
    if (codes.length) {
      this.codes.set(codes);
      this.step.set('codes'); // il focus lo sposta il componente dei codici
    } else {
      this.done.emit();
    }
  }

  private async run(action: () => Promise<void>, toField = false): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.fieldError.set(null);
    try {
      await action();
    } catch (err) {
      const detail = fmcApiDetail(err);
      if (toField && detail) this.fieldError.set(detail);
      else this.error.set(detail ?? this.t().genericError);
    } finally {
      this.busy.set(false);
    }
  }
}

let nextId = 0;
