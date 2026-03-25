import { describe, it, expect } from 'vitest';
import type { IsoDateString } from '@/types';
import {
  createInMemorySkillStorage,
  createInMemoryOAuthTokenStore,
  createPendingOAuthFlowInitiator,
  createInMemoryWasmCache,
} from '@/lib/skills/runtime-adapters';

describe('createInMemorySkillStorage', () => {
  it('stores and retrieves values', async () => {
    const storage = createInMemorySkillStorage();
    await storage.set('key1', 'value1');
    expect(await storage.get('key1')).toBe('value1');
  });

  it('returns null for missing keys', async () => {
    const storage = createInMemorySkillStorage();
    expect(await storage.get('missing')).toBeNull();
  });

  it('deletes values', async () => {
    const storage = createInMemorySkillStorage();
    await storage.set('key1', 'value1');
    await storage.delete('key1');
    expect(await storage.get('key1')).toBeNull();
  });

  it('lists keys by prefix', async () => {
    const storage = createInMemorySkillStorage();
    await storage.set('skill:abc:foo', 'v1');
    await storage.set('skill:abc:bar', 'v2');
    await storage.set('skill:xyz:baz', 'v3');

    const keys = await storage.list('skill:abc:');
    expect(keys).toHaveLength(2);
    expect(keys).toContain('skill:abc:foo');
    expect(keys).toContain('skill:abc:bar');
  });
});

describe('createInMemoryOAuthTokenStore', () => {
  it('returns null for unknown providers', async () => {
    const store = createInMemoryOAuthTokenStore();
    expect(await store.getToken('unknown')).toBeNull();
  });

  it('stores and retrieves tokens', async () => {
    const store = createInMemoryOAuthTokenStore();
    await store.storeToken('google', {
      accessToken: 'access-123',
      refreshToken: 'refresh-456',
      expiresAt: '2026-12-31T00:00:00.000Z' as IsoDateString,
    });

    const token = await store.getToken('google');
    expect(token).toEqual({
      accessToken: 'access-123',
      refreshToken: 'refresh-456',
      expiresAt: '2026-12-31T00:00:00.000Z',
    });
  });

  it('overwrites existing tokens', async () => {
    const store = createInMemoryOAuthTokenStore();
    await store.storeToken('google', {
      accessToken: 'old',
      expiresAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    });
    await store.storeToken('google', {
      accessToken: 'new',
      expiresAt: '2026-12-31T00:00:00.000Z' as IsoDateString,
    });

    const token = await store.getToken('google');
    expect(token!.accessToken).toBe('new');
  });
});

describe('createPendingOAuthFlowInitiator', () => {
  it('throws descriptive error when flow is started', async () => {
    const initiator = createPendingOAuthFlowInitiator();

    await expect(
      initiator.startFlow({
        providerId: 'google',
        displayName: 'Google',
        grantType: 'authorization_code',
        authorizationUrl: 'https://accounts.google.com/o/oauth2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
        scopes: ['email', 'profile'],
        pkceRequired: true,
        clientIdBinding: 'google_client_id',
        redirectPath: '/oauth/callback',
      }),
    ).rejects.toThrow(/OAuth authorization required.*google/i);
  });

  it('includes scopes in error message', async () => {
    const initiator = createPendingOAuthFlowInitiator();

    await expect(
      initiator.startFlow({
        providerId: 'gmail',
        displayName: 'Gmail',
        grantType: 'authorization_code',
        authorizationUrl: 'https://accounts.google.com/o/oauth2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
        scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
        pkceRequired: true,
        clientIdBinding: 'gmail_client_id',
        redirectPath: '/oauth/callback',
      }),
    ).rejects.toThrow(/gmail\.readonly/);
  });
});

describe('createInMemoryWasmCache', () => {
  it('returns null for uncached modules', async () => {
    const cache = createInMemoryWasmCache();
    expect(await cache.get('unknown')).toBeNull();
  });

  it('stores and retrieves WASM buffers', async () => {
    const cache = createInMemoryWasmCache();
    const buffer = new ArrayBuffer(16);
    new Uint8Array(buffer).set([0, 97, 115, 109]); // \0asm magic

    await cache.set('my-module', buffer);
    const retrieved = await cache.get('my-module');
    expect(retrieved).toBe(buffer);
  });
});
