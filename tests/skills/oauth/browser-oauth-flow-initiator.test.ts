import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createBrowserOAuthFlowInitiator } from '@/lib/skills/oauth/browser-oauth-flow-initiator';
import type { SkillOAuthDefinition } from '@/types/skill-manifest';

function makeDefinition(overrides: Partial<SkillOAuthDefinition> = {}): SkillOAuthDefinition {
  return {
    providerId: 'google',
    displayName: 'Google OAuth',
    grantType: 'authorization_code',
    authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: ['openid', 'email'],
    pkceRequired: false,
    clientIdBinding: 'google_client_id',
    redirectPath: '/oauth/callback',
    ...overrides,
  };
}

function makeTokenResponse(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    access_token: 'ya29.mock-access-token',
    refresh_token: 'mock-refresh-token',
    expires_in: 3600,
    token_type: 'Bearer',
    ...overrides,
  };
}

/** Flush pending microtasks so async startFlow reaches window.open.
 * Multiple iterations handle chained async ops like crypto.subtle.digest. */
async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await vi.advanceTimersByTimeAsync(0);
  }
}

describe('createBrowserOAuthFlowInitiator', () => {
  let resolveBindingFn: ReturnType<typeof vi.fn>;
  let fetchFn: ReturnType<typeof vi.fn>;
  let mockPopup: { closed: boolean; close: ReturnType<typeof vi.fn>; location: { href: string } };
  let originalOpen: typeof window.open;

  beforeEach(() => {
    vi.useFakeTimers();

    resolveBindingFn = vi.fn().mockImplementation(async (binding: string) => {
      if (binding === 'google_client_id') return 'test-client-id';
      if (binding === 'google_client_secret') return 'test-client-secret';
      throw new Error(`Unknown binding: ${binding}`);
    });

    fetchFn = vi.fn();

    mockPopup = {
      closed: false,
      close: vi.fn(),
      location: { href: '' },
    };

    originalOpen = window.open;
    window.open = vi.fn().mockReturnValue(mockPopup);
  });

  afterEach(() => {
    vi.useRealTimers();
    window.open = originalOpen;
  });

  function postOAuthMessage(data: Record<string, unknown>, origin?: string): void {
    const event = new MessageEvent('message', {
      data,
      origin: origin ?? window.location.origin,
    });
    window.dispatchEvent(event);
  }

  function getPopupUrl(): URL {
    return new URL((window.open as ReturnType<typeof vi.fn>).mock.calls[0][0]);
  }

  // --- Test 1: Happy path (authorization_code, no PKCE) ---
  it('completes OAuth flow via popup and token exchange', async () => {
    fetchFn.mockResolvedValue(new Response(JSON.stringify(makeTokenResponse()), { status: 200 }));

    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const promise = initiator.startFlow(makeDefinition());
    await flushMicrotasks();

    const openUrl = getPopupUrl();
    const state = openUrl.searchParams.get('state')!;
    expect(state).toBeTruthy();
    expect(openUrl.searchParams.get('response_type')).toBe('code');
    expect(openUrl.searchParams.get('client_id')).toBe('test-client-id');
    expect(openUrl.searchParams.get('scope')).toBe('openid email');

    // Simulate callback
    postOAuthMessage({ type: 'oauth_callback', state, code: 'auth-code-123' });
    await flushMicrotasks();

    const result = await promise;
    expect(result.accessToken).toBe('ya29.mock-access-token');
    expect(result.refreshToken).toBe('mock-refresh-token');
    expect(result.expiresAt).toBeTruthy();

    // Verify token exchange fetch
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://oauth2.googleapis.com/token');
    const body = new URLSearchParams(init.body);
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe('auth-code-123');
    expect(body.get('client_id')).toBe('test-client-id');
    expect(body.get('redirect_uri')).toBe(`${window.location.origin}/oauth/callback`);
  });

  // --- Test 2: PKCE flow ---
  it('includes PKCE parameters when pkceRequired is true', async () => {
    fetchFn.mockResolvedValue(new Response(JSON.stringify(makeTokenResponse()), { status: 200 }));

    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const definition = makeDefinition({ pkceRequired: true });
    const promise = initiator.startFlow(definition);
    await flushMicrotasks();

    const openUrl = getPopupUrl();
    const state = openUrl.searchParams.get('state')!;

    // Verify PKCE params in auth URL
    expect(openUrl.searchParams.get('code_challenge')).toBeTruthy();
    expect(openUrl.searchParams.get('code_challenge_method')).toBe('S256');

    postOAuthMessage({ type: 'oauth_callback', state, code: 'pkce-code' });
    await flushMicrotasks();

    await promise;

    // Verify code_verifier in token exchange
    const body = new URLSearchParams(fetchFn.mock.calls[0][1].body);
    expect(body.get('code_verifier')).toBeTruthy();
    expect(body.get('code_verifier')!.length).toBe(64);
  });

  // --- Test 3: Client secret included ---
  it('includes client_secret in token exchange when clientSecretBinding is set', async () => {
    fetchFn.mockResolvedValue(new Response(JSON.stringify(makeTokenResponse()), { status: 200 }));

    const definition = makeDefinition({ clientSecretBinding: 'google_client_secret' });
    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const promise = initiator.startFlow(definition);
    await flushMicrotasks();

    const openUrl = getPopupUrl();
    const state = openUrl.searchParams.get('state')!;

    postOAuthMessage({ type: 'oauth_callback', state, code: 'secret-code' });
    await flushMicrotasks();

    await promise;

    const body = new URLSearchParams(fetchFn.mock.calls[0][1].body);
    expect(body.get('client_secret')).toBe('test-client-secret');
  });

  // --- Test 4: State mismatch ---
  it('ignores messages with mismatched state', async () => {
    fetchFn.mockResolvedValue(new Response(JSON.stringify(makeTokenResponse()), { status: 200 }));

    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const promise = initiator.startFlow(makeDefinition());
    await flushMicrotasks();

    // Post message with wrong state
    postOAuthMessage({ type: 'oauth_callback', state: 'wrong-state', code: 'code' });
    await flushMicrotasks();

    // Flow should still be pending — verify by checking no fetch was made
    expect(fetchFn).not.toHaveBeenCalled();

    // Now post correct message to resolve
    const openUrl = getPopupUrl();
    const state = openUrl.searchParams.get('state')!;
    postOAuthMessage({ type: 'oauth_callback', state, code: 'correct-code' });
    await flushMicrotasks();

    const result = await promise;
    expect(result.accessToken).toBe('ya29.mock-access-token');
  });

  // --- Test 5: Provider error (access_denied) ---
  it('rejects when provider returns an error', async () => {
    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const promise = initiator.startFlow(makeDefinition());
    // Attach handler early to prevent unhandled rejection warning
    const rejection = promise.catch((e: unknown) => e);
    await flushMicrotasks();

    const openUrl = getPopupUrl();
    const state = openUrl.searchParams.get('state')!;

    postOAuthMessage({ type: 'oauth_callback', state, error: 'access_denied', errorDescription: 'User denied access' });

    const err = await rejection as Error;
    expect(err.message).toMatch(/access_denied/);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  // --- Test 6: Popup closed by user ---
  it('rejects when user closes the popup', async () => {
    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const promise = initiator.startFlow(makeDefinition());
    const rejection = promise.catch((e: unknown) => e);
    await flushMicrotasks();

    // Simulate popup close
    mockPopup.closed = true;
    await vi.advanceTimersByTimeAsync(600);

    const err = await rejection as Error;
    expect(err.message).toMatch(/cancelled/i);
  });

  // --- Test 7: Flow timeout ---
  it('rejects after 5-minute timeout', async () => {
    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const promise = initiator.startFlow(makeDefinition());
    const rejection = promise.catch((e: unknown) => e);
    await flushMicrotasks();

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000 + 100);

    const err = await rejection as Error;
    expect(err.message).toMatch(/timed out/i);
    expect(mockPopup.close).toHaveBeenCalled();
  });

  // --- Test 8: Token exchange HTTP failure ---
  it('rejects when token exchange returns HTTP error', async () => {
    fetchFn.mockResolvedValue(new Response('Bad Request', { status: 400 }));

    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const promise = initiator.startFlow(makeDefinition());
    const rejection = promise.catch((e: unknown) => e);
    await flushMicrotasks();

    const openUrl = getPopupUrl();
    const state = openUrl.searchParams.get('state')!;

    postOAuthMessage({ type: 'oauth_callback', state, code: 'bad-code' });
    await flushMicrotasks();

    const err = await rejection as Error;
    expect(err.message).toMatch(/token exchange failed/i);
  });

  // --- Test 9: Token exchange network error ---
  it('rejects when token exchange throws a network error', async () => {
    fetchFn.mockRejectedValue(new TypeError('Failed to fetch'));

    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const promise = initiator.startFlow(makeDefinition());
    const rejection = promise.catch((e: unknown) => e);
    await flushMicrotasks();

    const openUrl = getPopupUrl();
    const state = openUrl.searchParams.get('state')!;

    postOAuthMessage({ type: 'oauth_callback', state, code: 'net-error-code' });
    await flushMicrotasks();

    const err = await rejection as Error;
    expect(err.message).toMatch(/Failed to fetch/);
  });

  // --- Test 10: Origin validation ---
  it('ignores messages from different origins', async () => {
    fetchFn.mockResolvedValue(new Response(JSON.stringify(makeTokenResponse()), { status: 200 }));

    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const promise = initiator.startFlow(makeDefinition());
    await flushMicrotasks();

    const openUrl = getPopupUrl();
    const state = openUrl.searchParams.get('state')!;

    // Post from a foreign origin — should be ignored
    postOAuthMessage({ type: 'oauth_callback', state, code: 'code' }, 'https://evil.com');
    await flushMicrotasks();
    expect(fetchFn).not.toHaveBeenCalled();

    // Now post from correct origin to resolve
    postOAuthMessage({ type: 'oauth_callback', state, code: 'legit-code' });
    await flushMicrotasks();

    const result = await promise;
    expect(result.accessToken).toBe('ya29.mock-access-token');
  });

  // --- Test 11: Popup blocker ---
  it('rejects immediately when popup is blocked (window.open returns null)', async () => {
    (window.open as ReturnType<typeof vi.fn>).mockReturnValue(null);

    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const rejection = initiator.startFlow(makeDefinition()).catch((e: unknown) => e);
    await flushMicrotasks();

    const err = await rejection as Error;
    expect(err.message).toMatch(/popup was blocked/i);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  // --- Test 12: Duplicate postMessage (React StrictMode) ---
  it('ignores duplicate postMessage for the same state to prevent double token exchange', async () => {
    fetchFn.mockResolvedValue(new Response(JSON.stringify(makeTokenResponse()), { status: 200 }));

    const initiator = createBrowserOAuthFlowInitiator({ resolveBindingFn, fetchFn });
    const promise = initiator.startFlow(makeDefinition());
    await flushMicrotasks();

    const openUrl = getPopupUrl();
    const state = openUrl.searchParams.get('state')!;

    // Simulate React StrictMode: postMessage fires twice with same code
    postOAuthMessage({ type: 'oauth_callback', state, code: 'auth-code-123' });
    postOAuthMessage({ type: 'oauth_callback', state, code: 'auth-code-123' });
    await flushMicrotasks();

    const result = await promise;
    expect(result.accessToken).toBe('ya29.mock-access-token');
    // Token exchange fetch should only be called once
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
