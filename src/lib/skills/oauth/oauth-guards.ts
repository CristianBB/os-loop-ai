/**
 * Static guardrails preventing redirect_uri misuse.
 *
 * In production browser mode, the redirect_uri is a browser navigation target
 * that the OAuth provider redirects the user's browser to. It is NOT an API
 * endpoint. Token exchange must be performed against the provider's tokenUrl.
 *
 * This guard prevents future regressions where code might attempt to
 * HTTP-fetch a redirect URI.
 */

import { OAuthRedirectMisuseError } from './oauth-errors';

const REDIRECT_PATH_PATTERN = /\/oauth\/callback(?:[/?#]|$)/;

/**
 * Asserts that a URL is not a redirect URI being misused as an HTTP target.
 *
 * Call this before any HTTP request to verify the target URL is a legitimate
 * token endpoint, not a redirect callback route.
 *
 * @throws {OAuthRedirectMisuseError} if the URL matches a known redirect path pattern
 */
export function assertNotRedirectUri(url: string, _context: string): void {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    // If URL can't be parsed, it's not a valid redirect URI pattern
    return;
  }

  if (REDIRECT_PATH_PATTERN.test(pathname)) {
    throw new OAuthRedirectMisuseError(url);
  }
}
