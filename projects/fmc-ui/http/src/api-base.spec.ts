import { fmcApiUrl } from './api-base';

describe('fmcApiUrl', () => {
  it('keeps the path relative without a base', () => {
    expect(fmcApiUrl('', 'api/auth/mfa/')).toBe('api/auth/mfa/');
  });

  it('puts the base in front, with or without its trailing slash', () => {
    expect(fmcApiUrl('/it', 'api/auth/mfa/')).toBe('/it/api/auth/mfa/');
    expect(fmcApiUrl('/en/', 'api/auth/mfa/')).toBe('/en/api/auth/mfa/');
  });
});
