/**
 * Typed domain errors for the OAuth flow layer.
 *
 * Each error carries structured contextual fields so callers can
 * programmatically inspect failures without parsing message strings.
 */

export class OAuthDomainError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'OAuthDomainError';
    this.code = code;
  }
}

export class OAuthFlowStateMismatchError extends OAuthDomainError {
  readonly receivedState: string;

  constructor(receivedState: string) {
    super(
      'OAUTH_FLOW_STATE_MISMATCH',
      `OAuth callback state "${receivedState}" does not match any pending flow`,
    );
    this.name = 'OAuthFlowStateMismatchError';
    this.receivedState = receivedState;
  }
}

export class OAuthPopupBlockedError extends OAuthDomainError {
  readonly authorizationUrl: string;

  constructor(authorizationUrl: string) {
    super(
      'OAUTH_POPUP_BLOCKED',
      'OAuth popup was blocked by the browser. Please allow popups for this site and try again.',
    );
    this.name = 'OAuthPopupBlockedError';
    this.authorizationUrl = authorizationUrl;
  }
}

export class OAuthPopupClosedError extends OAuthDomainError {
  readonly providerId: string;
  readonly state: string;

  constructor(providerId: string, state: string) {
    super(
      'OAUTH_POPUP_CLOSED',
      `OAuth flow cancelled by user for provider "${providerId}"`,
    );
    this.name = 'OAuthPopupClosedError';
    this.providerId = providerId;
    this.state = state;
  }
}

export class OAuthCallbackOriginError extends OAuthDomainError {
  readonly expectedOrigin: string;
  readonly receivedOrigin: string;

  constructor(expectedOrigin: string, receivedOrigin: string) {
    super(
      'OAUTH_CALLBACK_ORIGIN_MISMATCH',
      `OAuth callback origin mismatch: expected "${expectedOrigin}", received "${receivedOrigin}"`,
    );
    this.name = 'OAuthCallbackOriginError';
    this.expectedOrigin = expectedOrigin;
    this.receivedOrigin = receivedOrigin;
  }
}

export class OAuthCallbackMissingCodeError extends OAuthDomainError {
  readonly state: string;

  constructor(state: string) {
    super(
      'OAUTH_CALLBACK_MISSING_CODE',
      `OAuth callback missing authorization code for state "${state}"`,
    );
    this.name = 'OAuthCallbackMissingCodeError';
    this.state = state;
  }
}

export class OAuthProviderReturnedError extends OAuthDomainError {
  readonly oauthError: string;
  readonly oauthErrorDescription: string | undefined;
  readonly state: string;

  constructor(oauthError: string, oauthErrorDescription: string | undefined, state: string) {
    const desc = oauthErrorDescription ? `${oauthError}: ${oauthErrorDescription}` : oauthError;
    super(
      'OAUTH_PROVIDER_RETURNED_ERROR',
      `OAuth authorization failed: ${desc}`,
    );
    this.name = 'OAuthProviderReturnedError';
    this.oauthError = oauthError;
    this.oauthErrorDescription = oauthErrorDescription;
    this.state = state;
  }
}

export class OAuthTokenExchangeError extends OAuthDomainError {
  readonly httpStatus: number | undefined;
  readonly detail: string | undefined;

  constructor(httpStatus: number | undefined, detail: string | undefined) {
    const parts = ['Token exchange failed'];
    if (httpStatus !== undefined) parts.push(`HTTP ${httpStatus}`);
    if (detail) parts.push(detail);
    super('OAUTH_TOKEN_EXCHANGE_FAILED', parts.join(': '));
    this.name = 'OAuthTokenExchangeError';
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export class OAuthFlowTimeoutError extends OAuthDomainError {
  readonly providerId: string;
  readonly timeoutMs: number;

  constructor(providerId: string, timeoutMs: number) {
    super(
      'OAUTH_FLOW_TIMEOUT',
      `OAuth flow timed out after ${timeoutMs}ms for provider "${providerId}"`,
    );
    this.name = 'OAuthFlowTimeoutError';
    this.providerId = providerId;
    this.timeoutMs = timeoutMs;
  }
}

export class OAuthUnsupportedEnvironmentError extends OAuthDomainError {
  readonly environment: string;
  readonly reason: string;

  constructor(environment: string, reason: string) {
    super(
      'OAUTH_UNSUPPORTED_ENVIRONMENT',
      `OAuth not supported in environment "${environment}": ${reason}`,
    );
    this.name = 'OAuthUnsupportedEnvironmentError';
    this.environment = environment;
    this.reason = reason;
  }
}

export class OAuthRedirectMisuseError extends OAuthDomainError {
  readonly attemptedUrl: string;

  constructor(attemptedUrl: string) {
    super(
      'OAUTH_REDIRECT_MISUSE',
      `Attempted to use redirect URI "${attemptedUrl}" as an HTTP target. ` +
      'The redirect_uri is a browser navigation target, not an API endpoint. ' +
      'Token exchange must be performed against the provider tokenUrl.',
    );
    this.name = 'OAuthRedirectMisuseError';
    this.attemptedUrl = attemptedUrl;
  }
}

export class OAuthProviderNotDeclaredError extends OAuthDomainError {
  readonly providerId: string;
  readonly declaredProviders: string[];

  constructor(providerId: string, declaredProviders: string[]) {
    super(
      'OAUTH_PROVIDER_NOT_DECLARED',
      `OAuth provider "${providerId}" is not declared in the skill manifest. ` +
      `Declared providers: ${declaredProviders.length > 0 ? declaredProviders.join(', ') : '(none)'}`,
    );
    this.name = 'OAuthProviderNotDeclaredError';
    this.providerId = providerId;
    this.declaredProviders = declaredProviders;
  }
}

export class OAuthNoRefreshTokenError extends OAuthDomainError {
  readonly providerId: string;

  constructor(providerId: string) {
    super(
      'OAUTH_NO_REFRESH_TOKEN',
      `No refresh token available for OAuth provider "${providerId}". Call authorize() to re-authenticate.`,
    );
    this.name = 'OAuthNoRefreshTokenError';
    this.providerId = providerId;
  }
}
