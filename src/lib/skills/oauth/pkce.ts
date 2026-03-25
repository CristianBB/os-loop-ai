/**
 * PKCE (Proof Key for Code Exchange) and OAuth state utilities.
 *
 * All cryptographic operations use the Web Crypto API, which is available
 * in modern browsers and in Node.js 15+ (used by vitest/jsdom).
 */

const UNRESERVED_CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';

/**
 * Generates a cryptographically random code verifier for PKCE.
 * Produces a 64-character string from the unreserved charset [A-Za-z0-9-._~]
 * as specified in RFC 7636 Section 4.1.
 */
export function generateCodeVerifier(): string {
  const bytes = new Uint8Array(64);
  crypto.getRandomValues(bytes);
  let verifier = '';
  for (let i = 0; i < bytes.length; i++) {
    verifier += UNRESERVED_CHARSET[bytes[i] % UNRESERVED_CHARSET.length];
  }
  return verifier;
}

/**
 * Derives a code challenge from a code verifier using SHA-256 + base64url encoding.
 * Implements the S256 challenge method from RFC 7636 Section 4.2.
 */
export async function generateCodeChallenge(codeVerifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(codeVerifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(digest);
}

/**
 * Generates a cryptographically random state parameter for OAuth CSRF protection.
 * Returns a 64-character lowercase hex string (32 random bytes).
 */
export function generateState(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function base64UrlEncode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
