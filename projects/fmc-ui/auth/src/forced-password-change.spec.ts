import { HttpContext, HttpContextToken, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { isSignal } from '@angular/core';
import type { Mock } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AbstractControl } from '@angular/forms';
import { FMC_FORM_TEXTS, FMC_FORM_TEXTS_EN } from '@fmc/ui/form';
import { FMC_API_BASE } from '@fmc/ui/http';
import { FMC_AUTH_TEXTS } from '@fmc/ui/texts';
import { FmcForcedPasswordChange } from './forced-password-change';
import { fmcPasswordRules } from './password-rules';
import { MARKED_AUTH_TEXTS, markedTexts, textOutsideMarks } from './test-texts';

const URL_SET_PASSWORD = 'api/auth/users/set_password/';
const BAD_REQUEST = { status: 400, statusText: 'Bad Request' };
const NO_CONTENT = { status: 204, statusText: 'No Content' };

// Id dei tre campi: li fissa la pagina, i progetti e i test di accesso li ritrovano da qui
const CURRENT = 'fmc-forced-current';
const NEW = 'fmc-forced-new';
const CONFIRM = 'fmc-forced-confirm';

const OLD_PASSWORD = 'Old-secret-pass1!';
const NEW_PASSWORD = 'New-secret-pass2?';
const SECRETS = [OLD_PASSWORD, NEW_PASSWORD];

const MARK = new HttpContextToken<string>(() => 'none');

/**
 * Cerca una password nello stato del componente: segnali, form, oggetti semplici e array. Le
 * istanze di classe (servizi, ElementRef, iniettori) non si attraversano: lì non sta lo stato
 * della pagina e porterebbero a mezza applicazione.
 */
function holdsSecret(root: object, secrets: string[]): boolean {
  const seen = new WeakSet<object>();
  const visit = (value: unknown, depth: number): boolean => {
    if (typeof value === 'string') return secrets.some((secret) => value.includes(secret));
    if (typeof value === 'function') return isSignal(value) && visit(value(), depth + 1);
    if (!value || typeof value !== 'object' || depth > 8 || seen.has(value)) return false;
    seen.add(value);
    if (value instanceof AbstractControl) return visit(value.getRawValue(), depth + 1);
    if (Array.isArray(value)) return value.some((item) => visit(item, depth + 1));
    if (value instanceof Map || value instanceof Set) {
      return [...value.values()].some((item) => visit(item, depth + 1));
    }
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return false;
    return Object.values(value).some((item) => visit(item, depth + 1));
  };
  return Object.values(root).some((item) => visit(item, 1));
}

/** Tutto ciò che il browser conserva: archivi, cookie e stato della cronologia. */
function browserStorage(): string {
  return JSON.stringify([
    Object.entries(localStorage),
    Object.entries(sessionStorage),
    document.cookie,
    history.state,
  ]);
}

describe('FmcForcedPasswordChange', () => {
  let fixture: ComponentFixture<FmcForcedPasswordChange>;
  let host: HTMLElement;
  let http: HttpTestingController;
  let changed: Mock<() => void>;
  let signedOut: Mock<() => void>;

  async function create(apiBase = ''): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: FMC_AUTH_TEXTS, useValue: MARKED_AUTH_TEXTS },
        // Anche il pulsante «mostra password» dei campi ha il testo dal token: tutto è marcato
        { provide: FMC_FORM_TEXTS, useValue: markedTexts(FMC_FORM_TEXTS_EN) },
        { provide: FMC_API_BASE, useValue: apiBase },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FmcForcedPasswordChange);
    changed = vi.fn<() => void>();
    signedOut = vi.fn<() => void>();
    fixture.componentInstance.changed.subscribe(changed);
    fixture.componentInstance.signOut.subscribe(signedOut);
    host = fixture.nativeElement as HTMLElement;
    await settle();
  }

  /** Lascia finire promesse, focus e rendering. */
  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    }
  }

  const input = (id: string): HTMLInputElement => host.querySelector<HTMLInputElement>(`#${id}`)!;
  const errorOf = (id: string): string | null =>
    host.querySelector(`#${id}-error`)?.textContent?.trim() ?? null;
  const alertBox = (): HTMLElement | null => host.querySelector<HTMLElement>('[role="alert"]');
  const submitButton = (): HTMLButtonElement =>
    host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const signOutButton = (): HTMLButtonElement => actionButtons()[1];
  /** I pulsanti della pagina, senza gli occhi «mostra password» dei campi. */
  const actionButtons = (): HTMLButtonElement[] =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('button')).filter(
      (b) => !b.hasAttribute('aria-controls'),
    );

  async function type(id: string, value: string): Promise<void> {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function fill(current: string, next: string, confirm = next): Promise<void> {
    await type(CURRENT, current);
    await type(NEW, next);
    await type(CONFIRM, confirm);
  }

  async function submit(): Promise<void> {
    submitButton().click();
    await settle();
  }

  /** Invio dalla tastiera: il browser manda `submit` al form. */
  async function pressEnter(): Promise<void> {
    host.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  }

  async function sendValid(): Promise<void> {
    await fill(OLD_PASSWORD, NEW_PASSWORD);
    await submit();
  }

  afterEach(() => http.verify());

  describe('layout', () => {
    beforeEach(() => create());

    it('has a title, an introduction and no link', () => {
      const titles = host.querySelectorAll('h1');
      expect(titles).toHaveLength(1);
      expect(titles[0].textContent!.trim()).toBe('«changeTitle»');
      expect(host.textContent).toContain('«changeIntro»');
      expect(host.querySelectorAll('a, [href]')).toHaveLength(0);
    });

    it('asks for the three passwords with the right ids, labels and autocomplete', () => {
      const expected: [string, string, string][] = [
        [CURRENT, '«currentPasswordLabel»', 'current-password'],
        [NEW, '«newPasswordLabel»', 'new-password'],
        [CONFIRM, '«confirmPasswordLabel»', 'new-password'],
      ];
      for (const [id, label, autocomplete] of expected) {
        expect(input(id), id).not.toBeNull();
        expect(input(id).type).toBe('password');
        expect(input(id).getAttribute('autocomplete')).toBe(autocomplete);
        expect(input(id).getAttribute('aria-required')).toBe('true');
        expect(host.querySelector(`label[for="${id}"]`)!.textContent).toContain(label);
        expect(input(id).form).toBe(host.querySelector('form'));
      }
    });

    it('shows no error and no alert before the first send', () => {
      for (const id of [CURRENT, NEW, CONFIRM]) {
        expect(input(id).hasAttribute('aria-invalid')).toBe(false);
        expect(errorOf(id)).toBeNull();
      }
      expect(alertBox()).toBeNull();
    });

    it('puts the checklist of the rules after the new password and before the confirmation', () => {
      const checklist = host.querySelector('fmc-password-checklist')!;
      expect(checklist).not.toBeNull();
      expect(input(NEW).compareDocumentPosition(checklist)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(checklist.compareDocumentPosition(input(CONFIRM))).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(checklist.querySelectorAll('li')).toHaveLength(5);
    });

    it('updates the checklist while the new password is typed', async () => {
      const stateOf = (index: number) =>
        host
          .querySelectorAll('fmc-password-checklist li')
          [index].querySelector('.sr-only')!
          .textContent!.trim();
      expect(stateOf(1)).toBe('«ruleUnmet»');
      await type(NEW, 'A');
      expect(stateOf(1)).toBe('«ruleMet»');
      expect(stateOf(2)).toBe('«ruleUnmet»');
    });

    it('has two buttons, the submit and «Sign out», each with an explicit type', () => {
      const buttons = actionButtons();
      expect(buttons.map((b) => b.textContent!.trim())).toEqual(['«changeSubmit»', '«signOut»']);
      expect(buttons[0].getAttribute('type')).toBe('submit');
      expect(buttons[1].getAttribute('type')).toBe('button');
      // Anche gli occhi dei campi non devono inviare il form
      for (const button of host.querySelectorAll('button')) {
        expect(button.getAttribute('type')).toBeTruthy();
      }
      expect(buttons[0].closest('form')).not.toBeNull();
    });

    it('keeps the submit button enabled while the fields are empty', () => {
      expect(submitButton().disabled).toBe(false);
      expect(submitButton().querySelector('.loading-spinner')).toBeNull();
    });

    it('has no text of its own outside the tokens', async () => {
      expect(textOutsideMarks(host)).toEqual([]);
      await submit();
      expect(errorOf(CURRENT)).not.toBeNull();
      expect(textOutsideMarks(host)).toEqual([]);
    });
  });

  describe('checks before sending', () => {
    beforeEach(() => create());

    it('shows every missing field under it, marked invalid and described by its error', async () => {
      await submit();
      http.expectNone(URL_SET_PASSWORD);
      const expected: [string, string][] = [
        [CURRENT, '«currentRequired»'],
        [NEW, '«newRequired»'],
        [CONFIRM, '«confirmRequired»'],
      ];
      for (const [id, text] of expected) {
        expect(errorOf(id), id).toBe(text);
        expect(input(id).getAttribute('aria-invalid')).toBe('true');
        expect(input(id).getAttribute('aria-describedby')!.split(' ')).toContain(`${id}-error`);
      }
    });

    it('moves the focus to the first invalid field', async () => {
      await submit();
      expect(document.activeElement).toBe(input(CURRENT));
      await type(CURRENT, OLD_PASSWORD);
      await submit();
      expect(document.activeElement).toBe(input(NEW));
      await type(NEW, NEW_PASSWORD);
      await submit();
      expect(document.activeElement).toBe(input(CONFIRM));
      http.expectNone(URL_SET_PASSWORD);
    });

    it('refuses a new password that does not meet the rules', async () => {
      await fill(OLD_PASSWORD, 'abc');
      await submit();
      http.expectNone(URL_SET_PASSWORD);
      expect(errorOf(NEW)).toBe('«rulesNotMet»');
      expect(errorOf(CURRENT)).toBeNull();
      expect(errorOf(CONFIRM)).toBeNull();
      expect(document.activeElement).toBe(input(NEW));
    });

    it('refuses a confirmation that differs from the new password', async () => {
      await fill(OLD_PASSWORD, NEW_PASSWORD, `${NEW_PASSWORD}x`);
      await submit();
      http.expectNone(URL_SET_PASSWORD);
      expect(errorOf(CONFIRM)).toBe('«mismatch»');
      expect(input(CONFIRM).getAttribute('aria-invalid')).toBe('true');
      expect(errorOf(NEW)).toBeNull();
      expect(document.activeElement).toBe(input(CONFIRM));
    });

    it('refuses a new password equal to the current one', async () => {
      await fill(OLD_PASSWORD, OLD_PASSWORD);
      await submit();
      http.expectNone(URL_SET_PASSWORD);
      expect(errorOf(NEW)).toBe('«sameAsCurrent»');
      expect(document.activeElement).toBe(input(NEW));
    });

    it('takes the error away once the field is fixed', async () => {
      await fill(OLD_PASSWORD, NEW_PASSWORD, 'different');
      await submit();
      expect(errorOf(CONFIRM)).toBe('«mismatch»');
      await type(CONFIRM, NEW_PASSWORD);
      await settle();
      expect(errorOf(CONFIRM)).toBeNull();
      expect(input(CONFIRM).hasAttribute('aria-invalid')).toBe(false);
    });
  });

  describe('sending', () => {
    beforeEach(() => create());

    it('posts the current and the new password, and not the confirmation', async () => {
      await sendValid();
      const req = http.expectOne(URL_SET_PASSWORD);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        current_password: OLD_PASSWORD,
        new_password: NEW_PASSWORD,
      });
      req.flush(null, NO_CONTENT);
    });

    it('sends the passwords as typed, spaces included', async () => {
      await fill(' Old-secret-pass1! ', 'New secret pass2? ');
      await submit();
      const req = http.expectOne(URL_SET_PASSWORD);
      expect(req.request.body).toEqual({
        current_password: ' Old-secret-pass1! ',
        new_password: 'New secret pass2? ',
      });
      req.flush(null, NO_CONTENT);
    });

    it('sends from the keyboard as well', async () => {
      await fill(OLD_PASSWORD, NEW_PASSWORD);
      await pressEnter();
      http.expectOne(URL_SET_PASSWORD).flush(null, NO_CONTENT);
    });

    it('turns the button off and shows the indicator only while the request runs', async () => {
      await sendValid();
      expect(submitButton().disabled).toBe(true);
      expect(submitButton().querySelector('.loading-spinner')).not.toBeNull();
      http.expectOne(URL_SET_PASSWORD).flush({ current_password: ['Wrong.'] }, BAD_REQUEST);
      await settle();
      expect(submitButton().disabled).toBe(false);
      expect(submitButton().querySelector('.loading-spinner')).toBeNull();
    });

    it('sends once even when it is submitted again while the request runs', async () => {
      await sendValid();
      await pressEnter();
      submitButton().click();
      await settle();
      // expectOne fallisce se le richieste sono più di una
      http.expectOne(URL_SET_PASSWORD).flush(null, NO_CONTENT);
      await settle();
      expect(changed).toHaveBeenCalledTimes(1);
    });

    it('can send again after a refusal', async () => {
      await sendValid();
      http.expectOne(URL_SET_PASSWORD).flush({ current_password: ['Wrong.'] }, BAD_REQUEST);
      await settle();
      await type(CURRENT, 'Another-pass3#');
      await submit();
      expect(http.expectOne(URL_SET_PASSWORD).request.body['current_password']).toBe(
        'Another-pass3#',
      );
    });
  });

  describe('with the rules of the project', () => {
    it('uses the rules it is given for the checklist and for the check', async () => {
      await create();
      fixture.componentRef.setInput(
        'rules',
        fmcPasswordRules({ minLength: 4, uppercase: false, lowercase: false, special: false }),
      );
      await settle();
      expect(host.querySelectorAll('fmc-password-checklist li')).toHaveLength(2);
      await fill('old', 'abc1');
      await submit();
      expect(errorOf(NEW)).toBeNull();
      http.expectOne(URL_SET_PASSWORD).flush(null, NO_CONTENT);
    });

    it('passes the HttpContext of the project to the request', async () => {
      await create();
      fixture.componentRef.setInput('context', new HttpContext().set(MARK, 'project'));
      await settle();
      await sendValid();
      const req = http.expectOne(URL_SET_PASSWORD);
      expect(req.request.context.get(MARK)).toBe('project');
      req.flush(null, NO_CONTENT);
    });

    it('sends the default context when the project gives none', async () => {
      await create();
      await sendValid();
      const req = http.expectOne(URL_SET_PASSWORD);
      expect(req.request.context.get(MARK)).toBe('none');
      req.flush(null, NO_CONTENT);
    });

    it('puts the API base of the project in front of the address', async () => {
      await create('/it');
      await sendValid();
      http.expectOne(`/it/${URL_SET_PASSWORD}`).flush(null, NO_CONTENT);
    });
  });

  describe('when the password is changed', () => {
    beforeEach(() => create());

    it('tells the project once, with a message instead of the form', async () => {
      await sendValid();
      http.expectOne(URL_SET_PASSWORD).flush(null, NO_CONTENT);
      await settle();
      expect(changed).toHaveBeenCalledTimes(1);
      expect(host.querySelector('form')).toBeNull();
      expect(host.querySelector('[role="status"]')!.textContent).toContain('«changed»');
      expect(host.querySelector('h1')).not.toBeNull();
      expect(textOutsideMarks(host)).toEqual([]);
    });

    it('keeps no password in the page, in the component or in the browser', async () => {
      await sendValid();
      // Controllo di sicurezza del test: prima del successo le password sono nei campi
      expect(input(NEW).value).toBe(NEW_PASSWORD);
      http.expectOne(URL_SET_PASSWORD).flush(null, NO_CONTENT);
      await settle();
      expect(host.querySelectorAll('input')).toHaveLength(0);
      for (const secret of SECRETS) {
        expect(host.innerHTML).not.toContain(secret);
        expect(browserStorage()).not.toContain(secret);
      }
      expect(holdsSecret(fixture.componentInstance, SECRETS)).toBe(false);
    });

    it('does not tell the project again if nothing else is sent', async () => {
      await sendValid();
      http.expectOne(URL_SET_PASSWORD).flush(null, NO_CONTENT);
      await settle();
      fixture.detectChanges();
      await settle();
      http.expectNone(URL_SET_PASSWORD);
      expect(changed).toHaveBeenCalledTimes(1);
      expect(signedOut).not.toHaveBeenCalled();
    });
  });

  describe('when the server refuses', () => {
    beforeEach(() => create());

    it('shows a wrong current password under its field, with the focus there', async () => {
      await sendValid();
      http
        .expectOne(URL_SET_PASSWORD)
        .flush({ current_password: ['The current password is wrong.'] }, BAD_REQUEST);
      await settle();
      expect(errorOf(CURRENT)).toBe('The current password is wrong.');
      expect(input(CURRENT).getAttribute('aria-invalid')).toBe('true');
      expect(input(CURRENT).getAttribute('aria-describedby')!.split(' ')).toContain(
        `${CURRENT}-error`,
      );
      expect(document.activeElement).toBe(input(CURRENT));
      expect(errorOf(NEW)).toBeNull();
      expect(alertBox()).toBeNull();
      expect(changed).not.toHaveBeenCalled();
      expect(host.querySelector('form')).not.toBeNull();
    });

    it('shows the refusals of the new password under its field', async () => {
      await sendValid();
      http
        .expectOne(URL_SET_PASSWORD)
        .flush(
          { new_password: ['This password is too common.', 'It is too similar to your name.'] },
          BAD_REQUEST,
        );
      await settle();
      expect(errorOf(NEW)).toContain('This password is too common.');
      expect(errorOf(NEW)).toContain('It is too similar to your name.');
      expect(input(NEW).getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(input(NEW));
      expect(errorOf(CURRENT)).toBeNull();
      expect(alertBox()).toBeNull();
    });

    it('puts the focus on the first of two refused fields', async () => {
      await sendValid();
      http
        .expectOne(URL_SET_PASSWORD)
        .flush({ new_password: ['Too common.'], current_password: ['Wrong.'] }, BAD_REQUEST);
      await settle();
      expect(errorOf(CURRENT)).toBe('Wrong.');
      expect(errorOf(NEW)).toBe('Too common.');
      expect(document.activeElement).toBe(input(CURRENT));
    });

    it('shows a 400 that names no field in the alert, with the generic text', async () => {
      await sendValid();
      http.expectOne(URL_SET_PASSWORD).flush({}, BAD_REQUEST);
      await settle();
      expect(alertBox()!.textContent).toContain('«genericError»');
      expect(errorOf(CURRENT)).toBeNull();
      expect(errorOf(NEW)).toBeNull();
    });

    it('shows the detail of a 429 in the alert and not under a field', async () => {
      await sendValid();
      http
        .expectOne(URL_SET_PASSWORD)
        .flush(
          { detail: 'Too many attempts. Try again in an hour.' },
          { status: 429, statusText: 'Too Many Requests' },
        );
      await settle();
      expect(alertBox()!.textContent).toContain('Too many attempts. Try again in an hour.');
      expect(errorOf(CURRENT)).toBeNull();
      expect(changed).not.toHaveBeenCalled();
      expect(submitButton().disabled).toBe(false);
    });

    it('uses the generic text for a 429 without detail', async () => {
      await sendValid();
      http.expectOne(URL_SET_PASSWORD).flush({}, { status: 429, statusText: 'Too Many Requests' });
      await settle();
      expect(alertBox()!.textContent).toContain('«genericError»');
    });

    it('never shows the body of a 5xx', async () => {
      await sendValid();
      http
        .expectOne(URL_SET_PASSWORD)
        .flush(
          { detail: 'Traceback: relation auth_user does not exist' },
          { status: 500, statusText: 'Server Error' },
        );
      await settle();
      expect(alertBox()!.textContent).toContain('«genericError»');
      expect(host.textContent).not.toContain('Traceback');
      expect(host.textContent).not.toContain('auth_user');
    });

    it('never shows an HTML body of a 5xx either', async () => {
      await sendValid();
      http.expectOne(URL_SET_PASSWORD).flush('<html><body>Bad gateway from nginx</body></html>', {
        status: 502,
        statusText: 'Bad Gateway',
      });
      await settle();
      expect(alertBox()!.textContent).toContain('«genericError»');
      expect(host.textContent).not.toContain('nginx');
    });

    it('says the server cannot be reached when there is no answer', async () => {
      await sendValid();
      http.expectOne(URL_SET_PASSWORD).error(new ProgressEvent('error'));
      await settle();
      expect(alertBox()!.textContent).toContain('«networkError»');
      expect(changed).not.toHaveBeenCalled();
    });

    it('gives the focus back to the submit button, which lost it while it was off', async () => {
      // Nel documento: il focus si legge solo lì
      document.body.appendChild(host);
      await fill(OLD_PASSWORD, NEW_PASSWORD);
      submitButton().focus();
      await submit();
      // jsdom lascia il focus su un pulsante spento, i browser lo portano sul corpo della pagina:
      // lo si ottiene dando il focus a un elemento che poi sparisce
      const passing = document.body.appendChild(document.createElement('button'));
      passing.focus();
      passing.remove();
      expect(document.activeElement).toBe(document.body);
      http.expectOne(URL_SET_PASSWORD).flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      expect(document.activeElement).toBe(submitButton());
      host.remove();
    });

    it('does not take the focus from where the user went meanwhile', async () => {
      document.body.appendChild(host);
      await sendValid();
      input(CONFIRM).focus();
      http.expectOne(URL_SET_PASSWORD).flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      expect(document.activeElement).toBe(input(CONFIRM));
      host.remove();
    });

    it('puts the alert away when it sends again', async () => {
      await sendValid();
      http.expectOne(URL_SET_PASSWORD).flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      expect(alertBox()).not.toBeNull();
      await submit();
      expect(alertBox()).toBeNull();
      http.expectOne(URL_SET_PASSWORD).flush(null, NO_CONTENT);
      await settle();
      expect(changed).toHaveBeenCalledTimes(1);
    });

    it('has no text of its own outside the tokens while it waits and after a refusal', async () => {
      await sendValid();
      expect(submitButton().disabled).toBe(true);
      expect(textOutsideMarks(host)).toEqual([]);
      http.expectOne(URL_SET_PASSWORD).flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      expect(alertBox()).not.toBeNull();
      expect(textOutsideMarks(host)).toEqual([]);
    });
  });

  describe('sign out', () => {
    beforeEach(() => create());

    it('tells the project once and sends nothing', async () => {
      signOutButton().click();
      await settle();
      expect(signedOut).toHaveBeenCalledTimes(1);
      http.expectNone(URL_SET_PASSWORD);
      expect(changed).not.toHaveBeenCalled();
    });

    it('does not submit the form', async () => {
      await fill(OLD_PASSWORD, NEW_PASSWORD);
      signOutButton().click();
      await settle();
      http.expectNone(URL_SET_PASSWORD);
    });

    it('is on by default and turns off while the project signs out', async () => {
      expect(signOutButton().disabled).toBe(false);
      fixture.componentRef.setInput('signingOut', true);
      await settle();
      expect(signOutButton().disabled).toBe(true);
      signOutButton().click();
      expect(signedOut).not.toHaveBeenCalled();
      fixture.componentRef.setInput('signingOut', false);
      await settle();
      expect(signOutButton().disabled).toBe(false);
    });
  });

  describe('when the page is destroyed during the request', () => {
    beforeEach(() => create());

    it('does not tell the project, even if the answer arrives', async () => {
      await sendValid();
      const req = http.expectOne(URL_SET_PASSWORD);
      fixture.destroy();
      // Una richiesta annullata non si può più completare: va bene anche questo
      if (!req.cancelled) req.flush(null, NO_CONTENT);
      await new Promise((resolve) => setTimeout(resolve));
      expect(changed).not.toHaveBeenCalled();
    });

    it('keeps no password in the component or in the browser', async () => {
      await sendValid();
      const req = http.expectOne(URL_SET_PASSWORD);
      fixture.destroy();
      if (!req.cancelled) req.flush(null, NO_CONTENT);
      await new Promise((resolve) => setTimeout(resolve));
      for (const secret of SECRETS) expect(browserStorage()).not.toContain(secret);
      expect(holdsSecret(fixture.componentInstance, SECRETS)).toBe(false);
    });

    it('does not keep the passwords either when it is destroyed before sending', async () => {
      await fill(OLD_PASSWORD, NEW_PASSWORD);
      fixture.destroy();
      http.expectNone(URL_SET_PASSWORD);
      for (const secret of SECRETS) expect(browserStorage()).not.toContain(secret);
      expect(holdsSecret(fixture.componentInstance, SECRETS)).toBe(false);
    });
  });
});
