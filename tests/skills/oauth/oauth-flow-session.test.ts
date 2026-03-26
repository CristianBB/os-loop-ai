import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  createInMemoryFlowSessionStore,
  createSessionStorageFlowSessionStore,
} from '@/lib/skills/oauth/oauth-flow-session';
import type { OAuthPendingFlowSession } from '@/lib/skills/oauth/oauth-flow-session';
import type { SkillOAuthDefinition } from '@/types/skill-manifest';

function makeDefinition(providerId = 'google'): SkillOAuthDefinition {
  return {
    providerId,
    displayName: `${providerId} OAuth`,
    grantType: 'authorization_code',
    authorizationUrl: `https://${providerId}.com/auth`,
    tokenUrl: `https://${providerId}.com/token`,
    scopes: ['read'],
    pkceRequired: true,
    clientIdBinding: `${providerId}_client_id`,
    redirectPath: '/oauth/callback',
  };
}

function makeSession(overrides: Partial<OAuthPendingFlowSession> = {}): OAuthPendingFlowSession {
  return {
    state: 'state-abc-123',
    codeVerifier: 'verifier-xyz',
    providerId: 'google',
    definition: makeDefinition(),
    createdAt: '2025-01-15T10:30:00.000Z',
    redirectMode: 'popup',
    ...overrides,
  };
}

describe('createInMemoryFlowSessionStore', () => {
  it('saves and retrieves a session by state', () => {
    const store = createInMemoryFlowSessionStore();
    const session = makeSession();
    store.save(session);
    expect(store.get('state-abc-123')).toEqual(session);
  });

  it('returns null for unknown state', () => {
    const store = createInMemoryFlowSessionStore();
    expect(store.get('unknown')).toBeNull();
  });

  it('removes a session by state', () => {
    const store = createInMemoryFlowSessionStore();
    store.save(makeSession());
    store.remove('state-abc-123');
    expect(store.get('state-abc-123')).toBeNull();
  });

  it('removes expired sessions', () => {
    const store = createInMemoryFlowSessionStore();
    const old = makeSession({ state: 'old', createdAt: new Date(Date.now() - 600_000).toISOString() });
    const fresh = makeSession({ state: 'fresh', createdAt: new Date().toISOString() });
    store.save(old);
    store.save(fresh);

    store.removeExpired(300_000); // 5 min max age

    expect(store.get('old')).toBeNull();
    expect(store.get('fresh')).not.toBeNull();
  });

  it('handles remove on non-existent state without error', () => {
    const store = createInMemoryFlowSessionStore();
    expect(() => store.remove('non-existent')).not.toThrow();
  });
});

describe('createSessionStorageFlowSessionStore', () => {
  const SESSION_KEY = 'osloop_oauth_pending_flows';

  beforeEach(() => {
    sessionStorage.clear();
  });

  it('saves and retrieves a session via sessionStorage', () => {
    const store = createSessionStorageFlowSessionStore();
    const session = makeSession();
    store.save(session);

    const retrieved = store.get('state-abc-123');
    expect(retrieved).toEqual(session);
  });

  it('returns null for unknown state', () => {
    const store = createSessionStorageFlowSessionStore();
    expect(store.get('unknown')).toBeNull();
  });

  it('removes a session', () => {
    const store = createSessionStorageFlowSessionStore();
    store.save(makeSession());
    store.remove('state-abc-123');
    expect(store.get('state-abc-123')).toBeNull();
  });

  it('persists across store instances (same sessionStorage)', () => {
    const store1 = createSessionStorageFlowSessionStore();
    store1.save(makeSession());

    const store2 = createSessionStorageFlowSessionStore();
    expect(store2.get('state-abc-123')).not.toBeNull();
  });

  it('removes expired sessions', () => {
    const store = createSessionStorageFlowSessionStore();
    const old = makeSession({ state: 'old', createdAt: new Date(Date.now() - 600_000).toISOString() });
    const fresh = makeSession({ state: 'fresh', createdAt: new Date().toISOString() });
    store.save(old);
    store.save(fresh);

    store.removeExpired(300_000);

    expect(store.get('old')).toBeNull();
    expect(store.get('fresh')).not.toBeNull();
  });

  it('handles corrupted sessionStorage data gracefully', () => {
    sessionStorage.setItem(SESSION_KEY, 'not-valid-json');
    const store = createSessionStorageFlowSessionStore();
    expect(store.get('anything')).toBeNull();
  });
});
