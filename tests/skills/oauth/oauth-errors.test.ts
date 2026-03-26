import { describe, it, expect } from 'vitest';
import {
  OAuthDomainError,
  OAuthFlowStateMismatchError,
  OAuthPopupBlockedError,
  OAuthPopupClosedError,
  OAuthCallbackOriginError,
  OAuthCallbackMissingCodeError,
  OAuthProviderReturnedError,
  OAuthTokenExchangeError,
  OAuthFlowTimeoutError,
  OAuthUnsupportedEnvironmentError,
  OAuthRedirectMisuseError,
  OAuthProviderNotDeclaredError,
  OAuthNoRefreshTokenError,
} from '@/lib/skills/oauth/oauth-errors';

describe('OAuthDomainError', () => {
  it('is an instance of Error', () => {
    const err = new OAuthDomainError('TEST_CODE', 'test message');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('TEST_CODE');
    expect(err.message).toBe('test message');
    expect(err.name).toBe('OAuthDomainError');
  });
});

describe('OAuthFlowStateMismatchError', () => {
  it('carries receivedState and correct code', () => {
    const err = new OAuthFlowStateMismatchError('abc123');
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_FLOW_STATE_MISMATCH');
    expect(err.receivedState).toBe('abc123');
    expect(err.message).toContain('abc123');
    expect(err.name).toBe('OAuthFlowStateMismatchError');
  });
});

describe('OAuthPopupBlockedError', () => {
  it('carries authorizationUrl', () => {
    const err = new OAuthPopupBlockedError('https://accounts.google.com/auth');
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_POPUP_BLOCKED');
    expect(err.authorizationUrl).toBe('https://accounts.google.com/auth');
    expect(err.message).toMatch(/popup/i);
    expect(err.name).toBe('OAuthPopupBlockedError');
  });
});

describe('OAuthPopupClosedError', () => {
  it('carries providerId and state', () => {
    const err = new OAuthPopupClosedError('google', 'state-xyz');
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_POPUP_CLOSED');
    expect(err.providerId).toBe('google');
    expect(err.state).toBe('state-xyz');
    expect(err.message).toMatch(/cancel/i);
    expect(err.name).toBe('OAuthPopupClosedError');
  });
});

describe('OAuthCallbackOriginError', () => {
  it('carries expected and received origins', () => {
    const err = new OAuthCallbackOriginError('https://osloop.ai', 'https://evil.com');
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_CALLBACK_ORIGIN_MISMATCH');
    expect(err.expectedOrigin).toBe('https://osloop.ai');
    expect(err.receivedOrigin).toBe('https://evil.com');
    expect(err.name).toBe('OAuthCallbackOriginError');
  });
});

describe('OAuthCallbackMissingCodeError', () => {
  it('carries state', () => {
    const err = new OAuthCallbackMissingCodeError('state-abc');
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_CALLBACK_MISSING_CODE');
    expect(err.state).toBe('state-abc');
    expect(err.message).toMatch(/authorization code/i);
    expect(err.name).toBe('OAuthCallbackMissingCodeError');
  });
});

describe('OAuthProviderReturnedError', () => {
  it('carries oauthError, oauthErrorDescription, and state', () => {
    const err = new OAuthProviderReturnedError('access_denied', 'User denied access', 'state-123');
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_PROVIDER_RETURNED_ERROR');
    expect(err.oauthError).toBe('access_denied');
    expect(err.oauthErrorDescription).toBe('User denied access');
    expect(err.state).toBe('state-123');
    expect(err.message).toContain('access_denied');
    expect(err.message).toContain('User denied access');
    expect(err.name).toBe('OAuthProviderReturnedError');
  });

  it('handles missing error description', () => {
    const err = new OAuthProviderReturnedError('server_error', undefined, 'state-456');
    expect(err.oauthErrorDescription).toBeUndefined();
    expect(err.message).toContain('server_error');
  });
});

describe('OAuthTokenExchangeError', () => {
  it('carries httpStatus and detail', () => {
    const err = new OAuthTokenExchangeError(400, 'invalid_grant');
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_TOKEN_EXCHANGE_FAILED');
    expect(err.httpStatus).toBe(400);
    expect(err.detail).toBe('invalid_grant');
    expect(err.message).toMatch(/token exchange/i);
    expect(err.name).toBe('OAuthTokenExchangeError');
  });

  it('handles missing httpStatus and detail', () => {
    const err = new OAuthTokenExchangeError(undefined, undefined);
    expect(err.httpStatus).toBeUndefined();
    expect(err.detail).toBeUndefined();
    expect(err.message).toMatch(/token exchange/i);
  });
});

describe('OAuthFlowTimeoutError', () => {
  it('carries providerId and timeoutMs', () => {
    const err = new OAuthFlowTimeoutError('google', 300000);
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_FLOW_TIMEOUT');
    expect(err.providerId).toBe('google');
    expect(err.timeoutMs).toBe(300000);
    expect(err.message).toMatch(/timed out/i);
    expect(err.name).toBe('OAuthFlowTimeoutError');
  });
});

describe('OAuthUnsupportedEnvironmentError', () => {
  it('carries environment and reason', () => {
    const err = new OAuthUnsupportedEnvironmentError('browser-production', 'localhost redirects not supported');
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_UNSUPPORTED_ENVIRONMENT');
    expect(err.environment).toBe('browser-production');
    expect(err.reason).toBe('localhost redirects not supported');
    expect(err.name).toBe('OAuthUnsupportedEnvironmentError');
  });
});

describe('OAuthRedirectMisuseError', () => {
  it('carries attemptedUrl', () => {
    const err = new OAuthRedirectMisuseError('https://osloop.ai/oauth/callback');
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_REDIRECT_MISUSE');
    expect(err.attemptedUrl).toBe('https://osloop.ai/oauth/callback');
    expect(err.message).toMatch(/redirect/i);
    expect(err.name).toBe('OAuthRedirectMisuseError');
  });
});

describe('OAuthProviderNotDeclaredError', () => {
  it('carries providerId and declaredProviders', () => {
    const err = new OAuthProviderNotDeclaredError('slack', ['github', 'google']);
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_PROVIDER_NOT_DECLARED');
    expect(err.providerId).toBe('slack');
    expect(err.declaredProviders).toEqual(['github', 'google']);
    expect(err.message).toContain('slack');
    expect(err.message).toContain('github');
    expect(err.name).toBe('OAuthProviderNotDeclaredError');
  });

  it('handles empty declared providers list', () => {
    const err = new OAuthProviderNotDeclaredError('slack', []);
    expect(err.message).toContain('(none)');
  });
});

describe('OAuthNoRefreshTokenError', () => {
  it('carries providerId', () => {
    const err = new OAuthNoRefreshTokenError('github');
    expect(err).toBeInstanceOf(OAuthDomainError);
    expect(err.code).toBe('OAUTH_NO_REFRESH_TOKEN');
    expect(err.providerId).toBe('github');
    expect(err.message).toMatch(/refresh token/i);
    expect(err.name).toBe('OAuthNoRefreshTokenError');
  });
});
