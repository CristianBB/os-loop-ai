import { describe, it, expect } from 'vitest';
import { assertNotRedirectUri } from '@/lib/skills/oauth/oauth-guards';
import { OAuthRedirectMisuseError } from '@/lib/skills/oauth/oauth-errors';

describe('assertNotRedirectUri', () => {
  it('does not throw for valid token URLs', () => {
    expect(() => assertNotRedirectUri('https://oauth2.googleapis.com/token', 'token exchange')).not.toThrow();
    expect(() => assertNotRedirectUri('https://github.com/login/oauth/access_token', 'token exchange')).not.toThrow();
    expect(() => assertNotRedirectUri('https://accounts.spotify.com/api/token', 'token exchange')).not.toThrow();
  });

  it('throws OAuthRedirectMisuseError for URLs containing /oauth/callback', () => {
    expect(() => assertNotRedirectUri('https://osloop.ai/oauth/callback', 'token exchange'))
      .toThrow(OAuthRedirectMisuseError);
  });

  it('throws OAuthRedirectMisuseError for URLs with /oauth/callback and query params', () => {
    expect(() => assertNotRedirectUri('https://osloop.ai/oauth/callback?code=abc', 'token exchange'))
      .toThrow(OAuthRedirectMisuseError);
  });

  it('throws OAuthRedirectMisuseError for localhost redirect URIs', () => {
    expect(() => assertNotRedirectUri('http://localhost:3000/oauth/callback', 'token exchange'))
      .toThrow(OAuthRedirectMisuseError);
  });

  it('includes the attempted URL in the error', () => {
    try {
      assertNotRedirectUri('https://osloop.ai/oauth/callback', 'token exchange');
    } catch (err) {
      expect(err).toBeInstanceOf(OAuthRedirectMisuseError);
      expect((err as OAuthRedirectMisuseError).attemptedUrl).toBe('https://osloop.ai/oauth/callback');
    }
  });

  it('does not throw for URLs that happen to contain "callback" in a different path', () => {
    expect(() => assertNotRedirectUri('https://api.example.com/callbacks/webhook', 'token exchange')).not.toThrow();
  });
});
