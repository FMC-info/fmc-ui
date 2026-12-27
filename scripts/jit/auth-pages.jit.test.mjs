import '@angular/compiler';
import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { getTestBed, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { provideRouter } from '@angular/router';
import { FmcLoginPage } from '@fmc/ui/auth-pages';
import { FMC_AUTH_SESSION, FMC_LOGIN_FIELD } from '@fmc/ui/auth-session';
import { beforeAll, describe, expect, it } from 'vitest';

beforeAll(() => {
  getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
});

describe('@fmc/ui/auth-pages, built package under JIT', () => {
  it('draws the sign-in page with its fields', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: FMC_AUTH_SESSION, useValue: { user: signal(null) } },
        { provide: FMC_LOGIN_FIELD, useValue: 'username' },
      ],
    });
    const fixture = TestBed.createComponent(FmcLoginPage);
    await fixture.whenStable();
    const root = fixture.nativeElement;

    expect(root.querySelector('h1').textContent).toBe('Log in');
    expect(root.querySelector('#fmc-login-username').type).toBe('text');
    expect(root.querySelector('#fmc-login-password').type).toBe('password');
    expect(root.querySelector('a[href="/forgot-password"]')).not.toBeNull();
  });
});
