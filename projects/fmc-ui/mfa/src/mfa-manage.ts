import { DatePipe } from '@angular/common';
import {
  afterNextRender,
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
import { FmcDialog } from '@fmc/ui/dialog';
import { FmcMessage, FmcMessageState, FmcToastService } from '@fmc/ui/feedback';
import { FMC_MFA_TEXTS_TOKEN, type FmcMfaTexts } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcMfaBackupCodes } from './backup-codes';
import { fmcMfaTexts } from './merge-texts';
import { FmcMfaApi, FmcMfaMethod, FmcMfaPasskey, FmcMfaStatus, fmcApiDetail } from './mfa-api';
import { FmcMfaSetup } from './mfa-setup';
import { FMC_MFA_BASE_STYLES } from './mfa-styles';

/**
 * La doppia chiave dell'utente collegato (AU03): app di autenticazione, passkey e codici di
 * riserva, con aggiunta e rimozione. Le regole le decide il backend: `allowed` dice quali metodi
 * si possono attivare, e con la verifica obbligatoria l'ultimo metodo non si toglie (il pulsante
 * resta, il backend risponde 400 e il messaggio va in cima). La rimozione chiede conferma.
 */
type Pending = { kind: 'totp' } | { kind: 'passkey'; passkey: FmcMfaPasskey };

@Component({
  selector: 'fmc-mfa-manage',
  imports: [DatePipe, FmcDialog, FmcMessage, FmcMfaSetup, FmcMfaBackupCodes, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    FMC_MFA_BASE_STYLES,
    `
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
      .fmc-mfa-confirm-actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 16px;
      }
    `,
  ],
  template: `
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

        @if (s.allowed.includes('totp') || s.registered.includes('totp')) {
          <div class="fmc-mfa-block">
            <h3>{{ t().appSection }}</h3>
            <div class="fmc-mfa-row">
              <span>{{ s.registered.includes('totp') ? t().appActive : t().appInactive }}</span>
              @if (s.registered.includes('totp')) {
                <button
                  type="button"
                  class="btn btn-outline btn-error btn-sm"
                  [disabled]="busy()"
                  [fmcTip]="t().removeAppTip"
                  (click)="askRemoval({ kind: 'totp' })"
                >
                  {{ t().remove }}
                </button>
              } @else {
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  [disabled]="busy()"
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
                      [disabled]="busy()"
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
                  [disabled]="busy()"
                  [fmcTip]="t().addPasskeyTip"
                  (click)="startAdding(['passkey'])"
                >
                  <i class="bi bi-plus-lg" aria-hidden="true"></i> {{ t().addPasskey }}
                </button>
              </div>
            }
          </div>
        }

        @if (!unavailable(s)) {
          <div class="fmc-mfa-block">
            <h3>{{ t().backupSection }}</h3>
            <div class="fmc-mfa-row">
              <span>{{ backupLine(s) }}</span>
              @if (s.registered.length) {
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  [disabled]="busy()"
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

    <fmc-dialog
      [visible]="!!pending()"
      [header]="t().removeTitle"
      [closeLabel]="t().close"
      [closeTip]="t().closeTip"
      (closed)="pending.set(null)"
    >
      <p>{{ t().removeMessage }}</p>
      <div class="fmc-mfa-confirm-actions">
        <button
          type="button"
          class="btn btn-outline btn-sm"
          [fmcTip]="t().cancelTip"
          fmcTipPlacement="below"
          (click)="pending.set(null)"
        >
          {{ t().cancel }}
        </button>
        <button
          type="button"
          class="btn btn-error btn-sm"
          [disabled]="busy()"
          [fmcTip]="t().removeConfirmTip"
          fmcTipPlacement="below"
          (click)="confirmRemove()"
        >
          {{ t().remove }}
        </button>
      </div>
    </fmc-dialog>
  `,
})
export class FmcMfaManage implements OnInit {
  /** Partial texts: they win over `FMC_MFA_TEXTS_TOKEN`, key by key. */
  readonly texts = input<Partial<FmcMfaTexts> | null>(null);

  private readonly base = inject(FMC_MFA_TEXTS_TOKEN);
  private readonly api = inject(FmcMfaApi);
  private readonly toast = inject(FmcToastService);
  private readonly injector = inject(Injector);
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');

  protected readonly t = computed(() => fmcMfaTexts(this.texts(), this.base));
  protected readonly titleId = `fmc-mfa-manage-${nextId++}`;
  protected readonly status = signal<FmcMfaStatus | null>(null);
  protected readonly adding = signal<FmcMfaMethod[] | null>(null);
  protected readonly pending = signal<Pending | null>(null);
  protected readonly codes = signal<string[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The message at the head of the section (U10). */
  protected readonly outcome = new FmcMessageState();

  ngOnInit(): void {
    void this.load();
  }

  /** Nessun metodo acceso sul sito (MFA_*_ACT spenti) e nessun metodo registrato dall'utente. */
  protected unavailable(s: FmcMfaStatus): boolean {
    return !s.allowed.length && !s.registered.length && !s.passkeys.length;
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

  protected askRemoval(item: Pending): void {
    this.outcome.clear();
    this.pending.set(item);
  }

  protected closeOutcome(): void {
    this.outcome.clear();
    // The X is gone with the message: to the title of the section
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
    afterNextRender(() => this.title()?.nativeElement.focus(), { injector: this.injector });
  }

  protected async renewCodes(): Promise<void> {
    this.outcome.clear();
    await this.act(async () => {
      const result = await firstValueFrom(this.api.newBackupCodes());
      this.codes.set(result.backup_codes);
    });
  }

  protected async confirmRemove(): Promise<void> {
    const item = this.pending();
    if (!item) return;
    let removed = false;
    await this.act(async () => {
      await firstValueFrom(
        item.kind === 'totp' ? this.api.removeTotp() : this.api.removePasskey(item.passkey.id),
      );
      removed = true;
    });
    // The window closes before the outcome: behind it nothing is read
    this.pending.set(null);
    if (removed) this.report(this.t().removed);
  }

  private async load(): Promise<void> {
    try {
      this.status.set(await firstValueFrom(this.api.status()));
      this.error.set(null);
    } catch (err) {
      this.error.set(fmcApiDetail(err) ?? this.t().genericError);
    }
  }

  private async act(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      await this.load();
    } catch (err) {
      this.error.set(fmcApiDetail(err) ?? this.t().genericError);
    } finally {
      this.busy.set(false);
    }
  }
}

let nextId = 0;
