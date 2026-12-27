import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FmcMessage, FmcMessageState, FmcToastService } from '@fmc/ui/feedback';
import { FMC_MFA_TEXTS_TOKEN, type FmcMfaTexts } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcMfaBackupCodes } from './backup-codes';
import { fmcMfaTexts } from './merge-texts';
import { FmcMfaApi, FmcMfaMethod, FmcMfaPasskey, FmcMfaStatus, fmcApiDetail } from './mfa-api';
import { FmcMfaSetup } from './mfa-setup';
import { FMC_MFA_BASE_STYLES } from './mfa-styles';
import { FmcMfaPasswordWindow, type FmcMfaPasswordAsk } from './password-window';

/**
 * La doppia chiave dell'utente collegato (AU03): app di autenticazione, passkey e codici di
 * riserva, con aggiunta e rimozione. Le regole le decide il backend: `allowed` dice quali metodi
 * si possono attivare, e con la verifica obbligatoria l'ultimo metodo non si toglie (il pulsante
 * resta, il backend risponde 400 e il messaggio va in cima). Rimozione e codici nuovi chiedono in
 * una finestra la password dell'utente (fmc-django 0.9.0); un metodo nuovo la chiede
 * `fmc-mfa-setup`. Ciò che resta registrato di un metodo spento si vede e si può solo togliere:
 * tornerebbe valido se il metodo si riaccende.
 */
type Removal = { kind: 'totp' } | { kind: 'passkey'; passkey: FmcMfaPasskey };

@Component({
  selector: 'fmc-mfa-manage',
  imports: [DatePipe, FmcMessage, FmcMfaSetup, FmcMfaBackupCodes, FmcMfaPasswordWindow, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.hidden]': "shown() ? null : ''" },
  styles: [
    FMC_MFA_BASE_STYLES,
    `
      :host([hidden]) {
        display: none;
      }
      .fmc-mfa-manage {
        display: flex;
        flex-direction: column;
        gap: 20px;
      }
      .fmc-mfa-block {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .fmc-mfa-block h3 {
        margin: 0;
        font-size: 1rem;
        font-weight: 600;
      }
      .fmc-mfa-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .fmc-mfa-passkeys {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .fmc-mfa-passkeys li {
        padding: 8px 0;
        border-bottom: 1px solid var(--brand-border);
      }
      .fmc-mfa-muted {
        color: var(--brand-text-muted);
        font-size: 0.875rem;
      }
    `,
  ],
  template: `
    @if (shown()) {
      <section class="fmc-mfa-section fmc-mfa-manage" [attr.aria-labelledby]="titleId">
        <h2 #title class="fmc-mfa-title" tabindex="-1" [id]="titleId">{{ t().manageTitle }}</h2>

        <fmc-message
          [severity]="outcome.severity()"
          [summary]="outcome.summary()"
          [closeLabel]="t().close"
          [closeTip]="t().dismissTip"
          (closed)="closeOutcome()"
        />

        @if (error()) {
          <div class="alert alert-error alert-soft" role="alert">
            <i class="bi bi-exclamation-triangle" aria-hidden="true"></i> {{ error() }}
          </div>
        }

        @if (codes().length) {
          <fmc-mfa-backup-codes [codes]="codes()" [texts]="texts()" (done)="backToList()" />
        } @else if (adding(); as methods) {
          <fmc-mfa-setup
            [methods]="methods"
            [texts]="texts()"
            (done)="added()"
            (cancelled)="backToList()"
          />
        } @else if (status(); as s) {
          @if (s.required && !unavailable(s)) {
            <p class="alert alert-info alert-soft">{{ t().requiredNotice }}</p>
          }
          <!-- Nessun metodo acceso sul sito e niente di registrato: lo si dice, invece di una pagina
               con il solo titolo -->
          @if (unavailable(s)) {
            <p class="alert alert-info alert-soft fmc-mfa-unavailable">{{ t().unavailable }}</p>
          }

          @if (s.allowed.includes('totp') || hasApp(s)) {
            <div class="fmc-mfa-block">
              <h3>{{ t().appSection }}</h3>
              <div class="fmc-mfa-row">
                @if (s.allowed.includes('totp')) {
                  <span>{{ hasApp(s) ? t().appActive : t().appInactive }}</span>
                } @else {
                  <span class="fmc-mfa-muted fmc-mfa-off">{{ t().methodOff }}</span>
                }
                @if (hasApp(s)) {
                  <button
                    type="button"
                    class="btn btn-outline btn-error btn-sm"
                    [fmcTip]="t().removeAppTip"
                    (click)="askRemoval({ kind: 'totp' })"
                  >
                    {{ t().remove }}
                  </button>
                } @else {
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    [fmcTip]="t().setUpAppTip"
                    (click)="startAdding(['totp'])"
                  >
                    {{ t().setUpApp }}
                  </button>
                }
              </div>
            </div>
          }

          @if (s.allowed.includes('passkey') || s.passkeys.length) {
            <div class="fmc-mfa-block">
              <h3>{{ t().passkeysSection }}</h3>
              @if (!s.allowed.includes('passkey')) {
                <p class="fmc-mfa-muted fmc-mfa-off">{{ t().methodOff }}</p>
              }
              @if (s.passkeys.length) {
                <ul class="fmc-mfa-passkeys">
                  @for (p of s.passkeys; track p.id) {
                    <li class="fmc-mfa-row">
                      <span>
                        <strong>{{ p.name || t().choosePasskey }}</strong><br />
                        <span class="fmc-mfa-muted">
                          {{ t().passkeyCreated }} {{ p.created_at | date: 'shortDate' }} ·
                          @if (p.last_used_at) {
                            {{ t().passkeyLastUsed }} {{ p.last_used_at | date: 'short' }}
                          } @else {
                            {{ t().passkeyNeverUsed }}
                          }
                        </span>
                      </span>
                      <button
                        type="button"
                        class="btn btn-outline btn-error btn-sm"
                        [attr.aria-label]="removeName(p)"
                        [fmcTip]="t().removePasskeyTip"
                        (click)="askRemoval({ kind: 'passkey', passkey: p })"
                      >
                        {{ t().remove }}
                      </button>
                    </li>
                  }
                </ul>
              } @else {
                <p class="fmc-mfa-muted">{{ t().passkeysEmpty }}</p>
              }
              @if (s.allowed.includes('passkey')) {
                <div>
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    [fmcTip]="t().addPasskeyTip"
                    (click)="startAdding(['passkey'])"
                  >
                    <i class="bi bi-plus-lg" aria-hidden="true"></i> {{ t().addPasskey }}
                  </button>
                </div>
              }
            </div>
          }

          <!-- With every method off no second step is asked: the codes open nothing -->
          @if (s.allowed.length) {
            <div class="fmc-mfa-block">
              <h3>{{ t().backupSection }}</h3>
              <div class="fmc-mfa-row">
                <span>{{ backupLine(s) }}</span>
                @if (s.registered.length) {
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    [fmcTip]="t().newBackupCodesTip"
                    (click)="renewCodes()"
                  >
                    {{ t().newBackupCodes }}
                  </button>
                }
              </div>
            </div>
          }
        } @else if (!error()) {
          <p>
            <span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
            {{ t().loading }}
          </p>
        }
      </section>

      <fmc-mfa-password-window [texts]="t()" />
    }
  `,
})
export class FmcMfaManage implements OnInit {
  /** Partial texts: they win over `FMC_MFA_TEXTS_TOKEN`, key by key. */
  readonly texts = input<Partial<FmcMfaTexts> | null>(null);
  /**
   * Nothing is drawn while the status is unknown, and with no method switched on and nothing of
   * the user saved (profile page).
   */
  readonly hideUnavailable = input(false, { transform: booleanAttribute });

  /** The section has something to show: always, unless `hideUnavailable` hides it. */
  readonly shown = computed(() => {
    // After a removal it stays: the outcome and the focus are inside it
    if (!this.hideUnavailable() || this.removedOne()) return true;
    const status = this.status();
    // Unknown: only a failed read has something to say
    if (!status) return !!this.error();
    return !this.unavailable(status);
  });

  private readonly base = inject(FMC_MFA_TEXTS_TOKEN);
  private readonly api = inject(FmcMfaApi);
  private readonly toast = inject(FmcToastService);
  private readonly injector = inject(Injector);
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');
  private readonly passwordWindow = viewChild.required(FmcMfaPasswordWindow);

  protected readonly t = computed(() => fmcMfaTexts(this.texts(), this.base));
  protected readonly titleId = `fmc-mfa-manage-${nextId++}`;
  protected readonly status = signal<FmcMfaStatus | null>(null);
  protected readonly adding = signal<FmcMfaMethod[] | null>(null);
  protected readonly codes = signal<string[]>([]);
  protected readonly error = signal<string | null>(null);
  private readonly removedOne = signal(false);
  /** The message at the head of the section (U10). */
  protected readonly outcome = new FmcMessageState();

  ngOnInit(): void {
    void this.load();
  }

  /** Nessun metodo acceso sul sito (MFA_*_ACT spenti) e niente dell'utente ancora registrato. */
  protected unavailable(s: FmcMfaStatus): boolean {
    return !s.allowed.length && !s.passkeys.length && !this.hasApp(s);
  }

  // Trap: `registered` leaves out a method switched off. The backend drops the codes with the last
  // method, so codes left and no passkey mean that the app is still saved
  protected hasApp(s: FmcMfaStatus): boolean {
    if (s.registered.includes('totp')) return true;
    return !s.allowed.includes('totp') && !s.passkeys.length && s.backup_codes_left > 0;
  }

  protected backupLine(s: FmcMfaStatus): string {
    return s.backup_codes_left
      ? this.t().backupLeft.replace('{n}', String(s.backup_codes_left))
      : this.t().backupNone;
  }

  // A replacer function: a name with `$&` in it must stay as it is
  protected removeName(passkey: FmcMfaPasskey): string {
    const name = passkey.name || this.t().choosePasskey;
    return this.t().removeNamed.replace('{name}', () => name);
  }

  protected async added(): Promise<void> {
    this.backToList();
    this.report(this.t().saved);
    await this.load();
  }

  protected startAdding(methods: FmcMfaMethod[]): void {
    this.outcome.clear();
    this.adding.set(methods);
  }

  protected async askRemoval(item: Removal): Promise<void> {
    this.outcome.clear();
    const t = this.t();
    const removed = await this.confirmed(
      {
        header: t.removeTitle,
        message: t.removeMessage,
        confirmLabel: t.remove,
        confirmTip: t.removeConfirmTip,
        cancelTip: t.cancelTip,
        closeTip: t.closeTip,
        danger: true,
      },
      async (password) => {
        await firstValueFrom(
          item.kind === 'totp'
            ? this.api.removeTotp(password)
            : this.api.removePasskey(item.passkey.id, password),
        );
        this.removedOne.set(true);
        await this.load();
      },
    );
    if (!removed) return;
    // The window closes before the outcome: behind it nothing is read
    this.report(t.removed);
    // X01: the button that opened the window is gone with what it removed
    this.focusTitle();
  }

  protected closeOutcome(): void {
    this.outcome.clear();
    // The X is gone with the message: to the title of the section
    this.focusTitle();
  }

  private focusTitle(): void {
    afterNextRender(() => this.title()?.nativeElement.focus(), { injector: this.injector });
  }

  // The message announces it: the toast is only visual
  private report(summary: string): void {
    this.outcome.success(summary);
    this.toast.add({ severity: 'success', summary, announce: false });
  }

  /** Fine di un'attivazione o dei codici: di nuovo l'elenco, con il focus sul titolo. */
  protected backToList(): void {
    this.adding.set(null);
    this.codes.set([]);
    this.focusTitle();
  }

  protected async renewCodes(): Promise<void> {
    this.outcome.clear();
    const t = this.t();
    let codes: string[] = [];
    const done = await this.confirmed(
      {
        header: t.newBackupCodes,
        message: t.newCodesMessage,
        confirmLabel: t.newBackupCodes,
        confirmTip: t.newBackupCodesTip,
        cancelTip: t.discardTip,
        closeTip: t.discardTip,
      },
      async (password) => {
        codes = (await firstValueFrom(this.api.newBackupCodes(password))).backup_codes;
      },
    );
    if (!done) return;
    // After the window: the title of the codes takes the focus
    this.codes.set(codes);
    await this.load();
  }

  /** Runs the action with the password of the user; a refusal not about it is said at the head. */
  private async confirmed(
    asked: FmcMfaPasswordAsk,
    action: (password: string) => Promise<void>,
  ): Promise<boolean> {
    this.error.set(null);
    try {
      return (await this.passwordWindow().ask(asked, action)) === true;
    } catch (err) {
      this.error.set(fmcApiDetail(err) ?? this.t().genericError);
      return false;
    }
  }

  private async load(): Promise<void> {
    try {
      this.status.set(await firstValueFrom(this.api.status()));
      this.error.set(null);
    } catch (err) {
      this.error.set(fmcApiDetail(err) ?? this.t().genericError);
    }
  }
}

let nextId = 0;
