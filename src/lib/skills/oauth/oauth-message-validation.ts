/**
 * Structured validation for OAuth callback postMessage payloads.
 *
 * Validates the shape of incoming messages to ensure they conform
 * to the expected OAuth callback format before processing.
 */

export interface OAuthCallbackMessage {
  type: 'oauth_callback';
  state: string;
  code: string | undefined;
  error: string | undefined;
  errorDescription: string | undefined;
  iss: string | undefined;
}

/**
 * Parses and validates an incoming postMessage data payload as an OAuth callback.
 *
 * Returns null for any message that does not match the expected shape,
 * allowing non-OAuth messages to be silently ignored.
 */
export function parseOAuthCallbackMessage(data: unknown): OAuthCallbackMessage | null {
  if (data === null || data === undefined || typeof data !== 'object') {
    return null;
  }

  const obj = data as Record<string, unknown>;

  if (obj.type !== 'oauth_callback') {
    return null;
  }

  if (typeof obj.state !== 'string' || obj.state.length === 0) {
    return null;
  }

  return {
    type: 'oauth_callback',
    state: obj.state,
    code: typeof obj.code === 'string' ? obj.code : undefined,
    error: typeof obj.error === 'string' ? obj.error : undefined,
    errorDescription: typeof obj.errorDescription === 'string' ? obj.errorDescription : undefined,
    iss: typeof obj.iss === 'string' ? obj.iss : undefined,
  };
}
