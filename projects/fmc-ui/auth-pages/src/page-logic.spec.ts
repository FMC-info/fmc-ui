import { HttpErrorResponse } from '@angular/common/http';
import { FMC_AUTH_PAGES_TEXTS_EN as TEXTS } from '@fmc/ui/texts';
import {
  OPENED_LINK_FRAGMENT,
  parseResetLink,
  safeReturnUrl,
  signInErrorText,
  transportText,
} from './page-logic';

const PAGES = ['login', 'forgot-password', 'reset-password'];

describe('parseResetLink', () => {
  it('reads uid and token from the fragment of the link of the email', () => {
    expect(parseResetLink('uid=MQ&token=a1-b2')).toEqual({ uid: 'MQ', token: 'a1-b2' });
  });

  it.each([null, '', OPENED_LINK_FRAGMENT, 'uid=MQ', 'token=abc', 'other=1'])(
    '«%s» is not a link',
    (fragment) => expect(parseResetLink(fragment)).toBeNull(),
  );

  it('decodes encoded characters', () => {
    expect(parseResetLink('uid=MQ&token=a+b%26c')).toEqual({ uid: 'MQ', token: 'a b&c' });
  });
});
const failure = (status: number, error: unknown = null) => new HttpErrorResponse({ status, error });

describe('safeReturnUrl', () => {
  it.each(['/home', '/archive?page=2', '/registry/customers#note', '/profile', '/login-report'])(
    'accepts the internal path %s',
    (value) => expect(safeReturnUrl(value, PAGES)).toBe(value),
  );

  it.each([
    'https://evil.example/',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    'home',
    '',
    null,
    undefined,
    42,
    {},
  ])('refuses %s', (value) => expect(safeReturnUrl(value, PAGES)).toBeNull());

  it.each(['/login', '/login?returnUrl=%2Fhome', '/forgot-password', '/reset-password#link'])(
    'refuses the page of accounts %s: a return to nowhere',
    (value) => expect(safeReturnUrl(value, PAGES)).toBeNull(),
  );
});

describe('signInErrorText', () => {
  it.each([
    [429, {}, TEXTS.throttled],
    [0, null, TEXTS.networkError],
    [500, 'Traceback', TEXTS.serverError],
    [503, { detail: 'secret internals' }, TEXTS.serverError],
    [400, { detail: 'Wrong.' }, 'Wrong.'],
    [400, { non_field_errors: ['One.', 'Two.'] }, 'One. Two.'],
    [400, { username: ['This field is required.'] }, 'This field is required.'],
    [400, ['Refused.'], 'Refused.'],
    [400, 'Refused.', 'Refused.'],
    [400, '<html>proxy</html>', TEXTS.genericError],
    [400, {}, TEXTS.genericError],
    [400, null, TEXTS.genericError],
    [403, { detail: 'No.' }, TEXTS.genericError],
  ])('a %i with %j reads «%s»', (status, body, told) => {
    expect(signInErrorText(failure(status, body), TEXTS)).toBe(told);
  });

  it('says the generic text for something that is not an HTTP error', () => {
    expect(signInErrorText(new Error('boom'), TEXTS)).toBe(TEXTS.genericError);
    expect(transportText(new Error('boom'), TEXTS)).toBeNull();
  });
});
