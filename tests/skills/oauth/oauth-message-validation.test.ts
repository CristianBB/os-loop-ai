import { describe, it, expect } from 'vitest';
import { parseOAuthCallbackMessage } from '@/lib/skills/oauth/oauth-message-validation';

describe('parseOAuthCallbackMessage', () => {
  it('returns null for null data', () => {
    expect(parseOAuthCallbackMessage(null)).toBeNull();
  });

  it('returns null for undefined data', () => {
    expect(parseOAuthCallbackMessage(undefined)).toBeNull();
  });

  it('returns null for non-object data', () => {
    expect(parseOAuthCallbackMessage('string')).toBeNull();
    expect(parseOAuthCallbackMessage(42)).toBeNull();
    expect(parseOAuthCallbackMessage(true)).toBeNull();
  });

  it('returns null for wrong type field', () => {
    expect(parseOAuthCallbackMessage({ type: 'other', state: 'abc' })).toBeNull();
  });

  it('returns null for missing type field', () => {
    expect(parseOAuthCallbackMessage({ state: 'abc', code: 'xyz' })).toBeNull();
  });

  it('returns null for missing state', () => {
    expect(parseOAuthCallbackMessage({ type: 'oauth_callback' })).toBeNull();
  });

  it('returns null for empty state', () => {
    expect(parseOAuthCallbackMessage({ type: 'oauth_callback', state: '' })).toBeNull();
  });

  it('returns null for non-string state', () => {
    expect(parseOAuthCallbackMessage({ type: 'oauth_callback', state: 123 })).toBeNull();
  });

  it('returns parsed message for valid success callback', () => {
    const result = parseOAuthCallbackMessage({
      type: 'oauth_callback',
      state: 'abc123',
      code: 'auth-code',
    });
    expect(result).toEqual({
      type: 'oauth_callback',
      state: 'abc123',
      code: 'auth-code',
      error: undefined,
      errorDescription: undefined,
      iss: undefined,
    });
  });

  it('returns parsed message for valid error callback', () => {
    const result = parseOAuthCallbackMessage({
      type: 'oauth_callback',
      state: 'abc123',
      error: 'access_denied',
      errorDescription: 'User denied',
    });
    expect(result).toEqual({
      type: 'oauth_callback',
      state: 'abc123',
      code: undefined,
      error: 'access_denied',
      errorDescription: 'User denied',
      iss: undefined,
    });
  });

  it('extracts optional iss parameter', () => {
    const result = parseOAuthCallbackMessage({
      type: 'oauth_callback',
      state: 'abc123',
      code: 'auth-code',
      iss: 'https://accounts.google.com',
    });
    expect(result).not.toBeNull();
    expect(result!.iss).toBe('https://accounts.google.com');
  });

  it('ignores non-string code values', () => {
    const result = parseOAuthCallbackMessage({
      type: 'oauth_callback',
      state: 'abc123',
      code: 42,
    });
    expect(result).not.toBeNull();
    expect(result!.code).toBeUndefined();
  });

  it('ignores non-string error values', () => {
    const result = parseOAuthCallbackMessage({
      type: 'oauth_callback',
      state: 'abc123',
      error: true,
    });
    expect(result).not.toBeNull();
    expect(result!.error).toBeUndefined();
  });
});
