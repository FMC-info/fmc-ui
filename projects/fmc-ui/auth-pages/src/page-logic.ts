import { HttpErrorResponse } from '@angular/common/http';
import { InjectionToken } from '@angular/core';
import type { FmcAuthPagesTexts } from '@fmc/ui/texts';

// Pure rules of the pages; not part of the public API

/** What the link of the reset email carries, in the fragment of its address (AU05). */
export interface ResetLink {
  uid: string;
  token: string;
}

/** Takes the place of the link in the address once read: a reload has nothing to reuse. */
export const OPENED_LINK_FRAGMENT = 'link';

/** A made-up link given by the catalogue, so that it shows the form. */
export const CATALOG_LINK = new InjectionToken<ResetLink>('fmcCatalogResetLink');

export function parseResetLink(fragment: string | null): ResetLink | null {
  if (!fragment) return null;
  const params = new URLSearchParams(fragment);
  const uid = params.get('uid');
  const token = params.get('token');
  return uid && token ? { uid, token } : null;
}

/** The messages of one field of a 400, one per rule; empty otherwise. */
export function fieldErrors(error: unknown, key: string): string[] {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400) return [];
  const body: unknown = error.error;
  if (!body || typeof body !== 'object') return [];
  const value = (body as Record<string, unknown>)[key];
  const list = Array.isArray(value) ? value : [value];
  return list.filter((item): item is string => typeof item === 'string' && !!item.trim());
}

export function isThrottled(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 429;
}

/** Status 0 or 5xx, whose body is never shown; `null` otherwise. */
export function transportText(error: unknown, texts: FmcAuthPagesTexts): string | null {
  if (!(error instanceof HttpErrorResponse)) return null;
  if (error.status === 0) return texts.networkError;
  return error.status >= 500 ? texts.serverError : null;
}

/** D22: the message of a 400 is the backend's, generic on whether the account exists. */
export function signInErrorText(error: unknown, texts: FmcAuthPagesTexts): string {
  if (isThrottled(error)) return texts.throttled;
  return transportText(error, texts) ?? serverMessage(error) ?? texts.genericError;
}

/** The first readable message of a 400, whatever its key. */
function serverMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400) return null;
  const body: unknown = error.error;
  // A16: a string starting with a tag is an error page, never a message
  if (typeof body === 'string') return body.trimStart().startsWith('<') ? null : body || null;
  if (Array.isArray(body)) return sentences(body) || null;
  if (!body || typeof body !== 'object') return null;
  for (const [key, value] of Object.entries(body)) {
    const general = key === 'detail' || key === 'non_field_errors';
    const message = general ? sentences(value) : firstText(value);
    if (message) return message;
  }
  return null;
}

function firstText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  for (const item of Object.values(value)) {
    const text = firstText(item);
    if (text) return text;
  }
  return '';
}

function sentences(value: unknown): string {
  if (Array.isArray(value)) {
    const texts = value.filter((item): item is string => typeof item === 'string' && !!item);
    if (texts.length) return texts.join(' ');
  }
  return firstText(value);
}

// Control characters are the very target
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** Only internal paths (open-redirect guard), never one of `excluded`; `null` when unusable. */
export function safeReturnUrl(value: unknown, excluded: readonly string[]): string | null {
  if (typeof value !== 'string' || !value.startsWith('/')) return null;
  if (value.startsWith('//') || value.includes('\\') || CONTROL_CHARS.test(value)) return null;
  const path = value.split(/[?#]/)[0];
  const out = excluded.some((page) => path === `/${page}` || path.startsWith(`/${page}/`));
  return out ? null : value;
}
