import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createHostOAuth } from '@/lib/skills/host/host-oauth-capability';
import type { HostOAuthDeps, OAuthTokenStore, OAuthFlowInitiator } from '@/lib/skills/host/host-oauth-capability';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEvent, UUIDv7, IsoDateString, SkillOAuthTokenResult } from '@/types';
import type { SkillOAuthDefinition } from '@/types/skill-manifest';

function createMockEventBus(): RuntimeEventBus & { events: RuntimeEvent[] } {
  const events: RuntimeEvent[] = [];
  return {
    events,
    subscribe: vi.fn(() => () => {}),
    subscribeAll: vi.fn(() => () => {}),
    emit: vi.fn((e) => events.push(e)),
  };
}

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
let counter = 0;
const idGen = () => `id-${++counter}` as UUIDv7;
const tsGen = () => ts;

function makeOAuthDefinition(providerId = 'github'): SkillOAuthDefinition {
  return {
    providerId,
    displayName: `${providerId} OAuth`,
    grantType: 'authorization_code',
    authorizationUrl: `https://${providerId}.com/oauth/authorize`,
    tokenUrl: `https://${providerId}.com/oauth/token`,
    scopes: ['read', 'write'],
    pkceRequired: true,
    clientIdBinding: `${providerId}_client_id`,
    clientSecretBinding: `${providerId}_client_secret`,
    redirectPath: '/oauth/callback',
  };
}

function makeTokenResult(overrides: Partial<SkillOAuthTokenResult> = {}): SkillOAuthTokenResult {
  return {
    accessToken: 'access-token-123',
    refreshToken: 'refresh-token-456',
    expiresAt: '2099-12-31T23:59:59.000Z' as IsoDateString,
    ...overrides,
  };
}

function makeInMemoryTokenStore(): OAuthTokenStore {
  const store = new Map<string, { accessToken: string; refreshToken?: string; expiresAt: string }>();
  return {
    async getToken(providerId: string) {
      return store.get(providerId) ?? null;
    },
    async storeToken(providerId: string, token: SkillOAuthTokenResult) {
      store.set(providerId, {
        accessToken: token.accessToken,
        refreshToken: token.refreshToken,
        expiresAt: token.expiresAt,
      });
    },
  };
}

function makeRefreshResponse(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    access_token: 'refreshed-access-token',
    refresh_token: 'refreshed-refresh-token',
    expires_in: 3600,
    ...overrides,
  };
}

describe('createHostOAuth', () => {
  let eventBus: ReturnType<typeof createMockEventBus>;
  let tokenStore: OAuthTokenStore;
  let flowInitiator: OAuthFlowInitiator;
  let fetchFn: ReturnType<typeof vi.fn>;
  let resolveBindingFn: ReturnType<typeof vi.fn>;
  let deps: HostOAuthDeps;

  beforeEach(() => {
    counter = 0;
    eventBus = createMockEventBus();
    tokenStore = makeInMemoryTokenStore();
    flowInitiator = {
      startFlow: vi.fn().mockResolvedValue(makeTokenResult()),
    };
    fetchFn = vi.fn();
    resolveBindingFn = vi.fn().mockImplementation(async (binding: string) => {
      if (binding.endsWith('_client_id')) return 'client-id-value';
      if (binding.endsWith('_client_secret')) return 'client-secret-value';
      throw new Error(`Unknown binding: ${binding}`);
    });
    deps = {
      declaredOAuth: [makeOAuthDefinition('github')],
      tokenStore,
      flowInitiator,
      fetchFn,
      resolveBindingFn,
      eventBus,
      skillId: 'skill-1' as UUIDv7,
      runId: 'run-1' as UUIDv7,
      idGen,
      tsGen,
    };
  });

  // --- authorize ---

  it('authorize initiates flow for declared provider', async () => {
    const oauth = createHostOAuth(deps);
    const result = await oauth.authorize('github');

    expect(result.accessToken).toBe('access-token-123');
    expect(flowInitiator.startFlow).toHaveBeenCalledWith(
      expect.objectContaining({ providerId: 'github' }),
    );
  });

  it('authorize rejects undeclared provider', async () => {
    const oauth = createHostOAuth(deps);
    await expect(oauth.authorize('slack')).rejects.toThrow(
      'OAuth provider "slack" is not declared in the skill manifest',
    );
    expect(flowInitiator.startFlow).not.toHaveBeenCalled();
  });

  it('authorize stores token', async () => {
    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');

    const stored = await tokenStore.getToken('github');
    expect(stored).not.toBeNull();
    expect(stored!.accessToken).toBe('access-token-123');
    expect(stored!.refreshToken).toBe('refresh-token-456');
  });

  it('authorize emits skill.oauth.initiated event', async () => {
    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');

    expect(eventBus.events).toHaveLength(1);
    const event = eventBus.events[0];
    expect(event.type).toBe('skill.oauth.initiated');
    expect(event.payload).toEqual({
      skillId: 'skill-1',
      providerId: 'github',
    });
  });

  // --- getToken ---

  it('getToken returns stored token', async () => {
    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');
    const accessToken = await oauth.getToken('github');
    expect(accessToken).toBe('access-token-123');
  });

  it('getToken auto-authorizes when no token stored', async () => {
    const oauth = createHostOAuth(deps);
    const accessToken = await oauth.getToken('github');

    expect(accessToken).toBe('access-token-123');
    expect(flowInitiator.startFlow).toHaveBeenCalledWith(
      expect.objectContaining({ providerId: 'github' }),
    );
  });

  it('getToken auto-authorizes for expired token without refresh token', async () => {
    const expiredToken = makeTokenResult({
      expiresAt: '2020-01-01T00:00:00.000Z' as IsoDateString,
      refreshToken: undefined,
    });
    (flowInitiator.startFlow as ReturnType<typeof vi.fn>).mockResolvedValueOnce(expiredToken);

    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');

    // Reset mock to return a fresh valid token on re-authorize
    (flowInitiator.startFlow as ReturnType<typeof vi.fn>).mockResolvedValueOnce(makeTokenResult());

    const accessToken = await oauth.getToken('github');
    expect(accessToken).toBe('access-token-123');
    // startFlow called twice: once for initial authorize, once for auto-reauthorize
    expect(flowInitiator.startFlow).toHaveBeenCalledTimes(2);
  });

  it('getToken auto-refreshes when expired but refresh token exists', async () => {
    const expiredToken = makeTokenResult({
      expiresAt: '2020-01-01T00:00:00.000Z' as IsoDateString,
    });
    (flowInitiator.startFlow as ReturnType<typeof vi.fn>).mockResolvedValue(expiredToken);

    fetchFn.mockResolvedValue(new Response(JSON.stringify(makeRefreshResponse()), { status: 200 }));

    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');

    const accessToken = await oauth.getToken('github');
    expect(accessToken).toBe('refreshed-access-token');
    expect(fetchFn).toHaveBeenCalledOnce();
  });

  it('getToken re-authorizes when auto-refresh fails', async () => {
    const expiredToken = makeTokenResult({
      expiresAt: '2020-01-01T00:00:00.000Z' as IsoDateString,
    });
    (flowInitiator.startFlow as ReturnType<typeof vi.fn>).mockResolvedValueOnce(expiredToken);

    fetchFn.mockResolvedValue(new Response('Unauthorized', { status: 401 }));

    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');

    // Reset mock to return a fresh valid token on re-authorize
    (flowInitiator.startFlow as ReturnType<typeof vi.fn>).mockResolvedValueOnce(makeTokenResult());

    const accessToken = await oauth.getToken('github');
    expect(accessToken).toBe('access-token-123');
    expect(flowInitiator.startFlow).toHaveBeenCalledTimes(2);
  });

  it('getToken propagates flowInitiator errors when auto-authorize fails', async () => {
    (flowInitiator.startFlow as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error('OAuth popup was blocked by the browser'),
    );

    const oauth = createHostOAuth(deps);
    await expect(oauth.getToken('github')).rejects.toThrow(
      'OAuth popup was blocked by the browser',
    );
  });

  it('getToken rejects undeclared provider', async () => {
    const oauth = createHostOAuth(deps);
    await expect(oauth.getToken('undeclared')).rejects.toThrow(
      'OAuth provider "undeclared" is not declared in the skill manifest',
    );
  });

  // --- refresh ---

  it('refresh makes correct HTTP call with client credentials', async () => {
    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');

    fetchFn.mockResolvedValue(new Response(JSON.stringify(makeRefreshResponse()), { status: 200 }));

    await oauth.refresh('github');

    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://github.com/oauth/token');
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');

    const body = new URLSearchParams(init.body);
    expect(body.get('grant_type')).toBe('refresh_token');
    expect(body.get('refresh_token')).toBe('refresh-token-456');
    expect(body.get('client_id')).toBe('client-id-value');
    expect(body.get('client_secret')).toBe('client-secret-value');
  });

  it('refresh stores new token and emits refreshed event', async () => {
    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');
    eventBus.events.length = 0;

    fetchFn.mockResolvedValue(new Response(JSON.stringify(makeRefreshResponse()), { status: 200 }));

    const result = await oauth.refresh('github');

    expect(result.accessToken).toBe('refreshed-access-token');
    expect(result.refreshToken).toBe('refreshed-refresh-token');

    const stored = await tokenStore.getToken('github');
    expect(stored!.accessToken).toBe('refreshed-access-token');

    const refreshedEvent = eventBus.events.find((e) => e.type === 'skill.oauth.refreshed');
    expect(refreshedEvent).toBeDefined();
    expect(refreshedEvent!.payload).toEqual({
      skillId: 'skill-1',
      providerId: 'github',
    });
  });

  it('refresh preserves old refresh token when provider does not rotate', async () => {
    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');

    fetchFn.mockResolvedValue(
      new Response(JSON.stringify({ access_token: 'new-at', expires_in: 3600 }), { status: 200 }),
    );

    const result = await oauth.refresh('github');
    expect(result.refreshToken).toBe('refresh-token-456');
  });

  it('refresh throws when no refresh token available', async () => {
    const noRefreshToken = makeTokenResult({ refreshToken: undefined });
    (flowInitiator.startFlow as ReturnType<typeof vi.fn>).mockResolvedValue(noRefreshToken);

    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');

    await expect(oauth.refresh('github')).rejects.toThrow(
      'No refresh token available for OAuth provider "github"',
    );
  });

  it('refresh emits refresh_failed on HTTP error', async () => {
    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');
    eventBus.events.length = 0;

    fetchFn.mockResolvedValue(new Response('Unauthorized', { status: 401 }));

    await expect(oauth.refresh('github')).rejects.toThrow('Token refresh failed');

    const failedEvent = eventBus.events.find((e) => e.type === 'skill.oauth.refresh_failed');
    expect(failedEvent).toBeDefined();
    expect(failedEvent!.payload).toEqual(
      expect.objectContaining({
        skillId: 'skill-1',
        providerId: 'github',
      }),
    );
  });

  it('refresh emits refresh_failed on network error', async () => {
    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');
    eventBus.events.length = 0;

    fetchFn.mockRejectedValue(new Error('Network error'));

    await expect(oauth.refresh('github')).rejects.toThrow('Token refresh failed');

    const failedEvent = eventBus.events.find((e) => e.type === 'skill.oauth.refresh_failed');
    expect(failedEvent).toBeDefined();
  });

  it('refresh validates against manifest', async () => {
    const oauth = createHostOAuth(deps);
    await expect(oauth.refresh('undeclared')).rejects.toThrow(
      'OAuth provider "undeclared" is not declared in the skill manifest',
    );
  });

  // --- authStatus ---

  it('authStatus returns none when no token stored', async () => {
    const oauth = createHostOAuth(deps);
    const status = await oauth.authStatus('github');
    expect(status).toEqual({ status: 'none', providerId: 'github' });
  });

  it('authStatus returns valid with token data when not expired', async () => {
    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');

    const status = await oauth.authStatus('github');
    expect(status.status).toBe('valid');
    if (status.status === 'valid') {
      expect(status.accessToken).toBe('access-token-123');
      expect(status.expiresAt).toBe('2099-12-31T23:59:59.000Z');
    }
  });

  it('authStatus returns expired_refreshable when expired with refresh token', async () => {
    const expiredToken = makeTokenResult({
      expiresAt: '2020-01-01T00:00:00.000Z' as IsoDateString,
    });
    (flowInitiator.startFlow as ReturnType<typeof vi.fn>).mockResolvedValue(expiredToken);

    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');

    const status = await oauth.authStatus('github');
    expect(status).toEqual({ status: 'expired_refreshable', providerId: 'github' });
  });

  it('authStatus returns expired when expired without refresh token', async () => {
    const expiredToken = makeTokenResult({
      expiresAt: '2020-01-01T00:00:00.000Z' as IsoDateString,
      refreshToken: undefined,
    });
    (flowInitiator.startFlow as ReturnType<typeof vi.fn>).mockResolvedValue(expiredToken);

    const oauth = createHostOAuth(deps);
    await oauth.authorize('github');

    const status = await oauth.authStatus('github');
    expect(status).toEqual({ status: 'expired', providerId: 'github' });
  });

  it('authStatus validates against manifest', async () => {
    const oauth = createHostOAuth(deps);
    await expect(oauth.authStatus('undeclared')).rejects.toThrow(
      'OAuth provider "undeclared" is not declared in the skill manifest',
    );
  });

  it('lists declared providers in error message', async () => {
    deps.declaredOAuth = [makeOAuthDefinition('github'), makeOAuthDefinition('google')];
    const oauth = createHostOAuth(deps);

    await expect(oauth.authorize('missing')).rejects.toThrow(
      'Declared providers: github, google',
    );
  });
});
