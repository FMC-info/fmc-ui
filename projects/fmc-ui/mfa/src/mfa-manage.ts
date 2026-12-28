import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  forwardRef,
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
import { fmcTrackUnsavedChanges } from '@fmc/ui/unsaved-changes';
import { FmcMfaBackupCodes } from './backup-codes';
import { FMC_MFA_SETUP_HOST, fmcCodesRequest, fmcOutcomeUnknown } from './codes-request';
import { fmcMfaTexts } from './merge-texts';
import { FmcMfaApi, FmcMfaMethod, FmcMfaPasskey, FmcMfaStatus, fmcApiDetail } from './mfa-api';
import { FmcMfaSetup } from './mfa-setup';
import { FMC_MFA_BASE_STYLES, FMC_MFA_MANAGE_STYLES } from './mfa-styles';
import { FmcMfaPasswordWindow, type FmcMfaPasswordAsk } from './password-window';

/** Second factor of the signed-in user (AU03); a method switched off can only be removed. */
type Removal = { kind: 'totp' } | { kind: 'passkey'; passkey: FmcMfaPasskey };

@Component({
  selector: 'fmc-mfa-manage',
  imports: [DatePipe, FmcMessage, FmcMfaSetup, FmcMfaBackupCodes, FmcMfaPasswordWindow, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.hidden]': "shown() ? null : ''" },
  providers: [{ provide: FMC_MFA_SETUP_HOST, useExisting: forwardRef(() => FmcMfaManage) }],
  styles: [FMC_MFA_BASE_STYLES, FMC_MFA_MANAGE_STYLES],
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
          <!-- Instead of a lone title; not together with the outcome of a removal -->
          @if (unavailable(s) && !outcome.summary()) {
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
                    [attr.aria-label]="t().removeAppNamed"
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

          <!-- Codes left with no method on and set up are those of a method off: they open nothing -->
          @if (s.allowed.length && (s.registered.length || !s.backup_codes_left)) {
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
  private readonly destroyRef = inject(DestroyRef);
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
  private readonly codesRequest = fmcCodesRequest(() => this.t());

  constructor() {
    // U29: the codes on screen are shown once, leaving asks first
    fmcTrackUnsavedChanges(() => this.codes().length > 0);
  }

  ngOnInit(): void {
    void this.load();
  }

  /** For the setup it hosts: what is saved may have changed out of its sight. */
  reload(): void {
    if (!this.destroyRef.destroyed) void this.load();
  }

  /** For the setup it hosts: with codes left, a method more makes no new ones. */
  hasCodes(): boolean {
    return !!this.status()?.backup_codes_left;
  }

  private isGone(item: Removal): boolean {
    const s = this.status();
    if (!s) return false;
    return item.kind === 'totp'
      ? !this.hasApp(s)
      : s.passkeys.every((passkey) => passkey.id !== item.passkey.id);
  }

  // The list may be old; what the head says stays, also when this read fails too
  private async readAgain(): Promise<void> {
    const said = this.error();
    // As after a removal that went through: the section and its words must not vanish
    this.removedOne.set(true);
    await this.load();
    this.error.set(said);
  }

  /** No method switched on and nothing of the user still saved. */
  protected unavailable(s: FmcMfaStatus): boolean {
    return !s.allowed.length && !s.passkeys.length && !this.hasApp(s);
  }

  // Trap: `registered` leaves out a method switched off, only `stored` names it. A 0.8.x backend
  // has no `stored`: an app switched off is then not shown, never guessed
  protected hasApp(s: FmcMfaStatus): boolean {
    return s.stored?.totp ?? s.registered.includes('totp');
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
    const since = this.toast.mark();
    let unknown = false;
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
        try {
          await firstValueFrom(
            item.kind === 'totp'
              ? this.api.removeTotp(password)
              : this.api.removePasskey(item.passkey.id, password),
          );
        } catch (error) {
          unknown = fmcOutcomeUnknown(error);
          // The page was left: the window that would have said it is gone
          if (this.destroyRef.destroyed) {
            const detail = fmcApiDetail(error) ?? undefined;
            const summary = unknown ? t.removeUnknown : t.removeFailed;
            this.toast.add({ severity: 'error', summary, detail, life: 0 }, since);
          }
          throw error;
        }
        this.removedOne.set(true);
        await this.load();
      },
      t.removeUnknown,
    );
    if (unknown && !this.destroyRef.destroyed) {
      await this.readAgain();
      // X01: removed after all, the button that opened the window is gone with it
      if (this.isGone(item)) this.focusTitle();
    }
    if (!removed) return;
    // The window closes before the outcome: behind it nothing is read
    this.report(t.removed, since);
    // X01: the button that opened the window is gone with what it removed
    this.focusTitle();
  }

  protected closeOutcome(): void {
    this.outcome.clear();
    // The X is gone with the message: to the title of the section
    this.focusTitle();
  }

  private focusTitle(): void {
    // Trap: a removal can end after the page was left, and a render hook then throws (NG0911)
    if (this.destroyRef.destroyed) return;
    afterNextRender(() => this.title()?.nativeElement.focus(), { injector: this.injector });
  }

  // The message announces it and the toast is only visual; once the page is left only the toast speaks
  private report(summary: string, since?: number): void {
    this.outcome.success(summary);
    const left = this.destroyRef.destroyed;
    const toast = { severity: 'success' as const, summary, announce: left };
    // Left, and maybe signed out: the mark taken before the request keeps it from the next user
    if (left) this.toast.add(toast, since);
    else this.toast.add(toast);
  }

  /** After an activation or the codes: the list again, with the focus on the title. */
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
        const request = () => firstValueFrom(this.api.newBackupCodes(password));
        codes = (await this.codesRequest(request, 'renewal')).backup_codes;
      },
      t.codesNotShown,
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
    unknownOutcome = this.t().genericError,
  ): Promise<boolean> {
    this.error.set(null);
    try {
      return (await this.passwordWindow().ask(asked, action)) === true;
    } catch (err) {
      const generic = fmcOutcomeUnknown(err) ? unknownOutcome : this.t().genericError;
      this.error.set(fmcApiDetail(err) ?? generic);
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
