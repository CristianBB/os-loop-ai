/**
 * Runtime adapters for skill host capabilities.
 *
 * These provide session-scoped implementations of the storage, OAuth token,
 * WASM cache, and OAuth flow interfaces required by executeSkillModule.
 *
 * Storage and token data persist for the lifetime of the runtime runner
 * instance (i.e., per agent run). For cross-session persistence, these
 * can be replaced with IndexedDB-backed implementations.
 */
import type { SkillOAuthTokenResult, UUIDv7, IsoDateString } from '@/types';
import type { OAuthTokenStore, OAuthFlowInitiator } from './host/host-oauth-capability';
import type { OAuthTokenRepository } from '@/lib/db/repositories/interfaces';
import type { WasmModuleCache } from './host/host-wasm-capability';
import type { SkillOAuthDefinition } from '@/types/skill-manifest';
import { encrypt, decrypt } from '@/lib/vault/vault-encryption-service';
import { getDerivedKey } from '@/lib/vault/vault-unlock-service';

// --- Skill KV Storage ---

export interface SkillStorageFns {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
  delete: (key: string) => Promise<void>;
  list: (prefix: string) => Promise<string[]>;
}

export function createInMemorySkillStorage(): SkillStorageFns {
  const store = new Map<string, string>();

  return {
    async get(key: string): Promise<string | null> {
      return store.get(key) ?? null;
    },
    async set(key: string, value: string): Promise<void> {
      store.set(key, value);
    },
    async delete(key: string): Promise<void> {
      store.delete(key);
    },
    async list(prefix: string): Promise<string[]> {
      const keys: string[] = [];
      for (const key of store.keys()) {
        if (key.startsWith(prefix)) {
          keys.push(key);
        }
      }
      return keys;
    },
  };
}

// --- OAuth Token Store ---

export function createInMemoryOAuthTokenStore(): OAuthTokenStore {
  const tokens = new Map<string, { accessToken: string; refreshToken?: string; expiresAt: string }>();

  return {
    async getToken(providerId: string) {
      return tokens.get(providerId) ?? null;
    },
    async storeToken(providerId: string, token: SkillOAuthTokenResult) {
      tokens.set(providerId, {
        accessToken: token.accessToken,
        refreshToken: token.refreshToken,
        expiresAt: token.expiresAt,
      });
    },
  };
}

// --- Persistent OAuth Token Store (IndexedDB + vault encryption) ---

/**
 * Creates a persistent OAuth token store backed by IndexedDB with vault encryption.
 * Tokens are encrypted at rest using the vault's derived AES-GCM key.
 * Tokens are scoped per skill (keyed by `${skillId}:${providerId}`).
 *
 * Graceful degradation:
 * - getToken returns null when vault is locked (skill must re-authorize)
 * - storeToken throws when vault is locked (cannot encrypt without key)
 */
export function createPersistentOAuthTokenStore(
  tokenRepo: OAuthTokenRepository,
  skillId: UUIDv7,
  tsGen: () => IsoDateString,
): OAuthTokenStore {
  return {
    async getToken(providerId: string) {
      let key: CryptoKey;
      try {
        key = getDerivedKey();
      } catch {
        return null;
      }

      const record = await tokenRepo.getBySkillAndProvider(skillId, providerId);
      if (!record) return null;

      const plaintext = await decrypt(key, record.encryptedPayload, record.iv);
      return JSON.parse(plaintext) as { accessToken: string; refreshToken?: string; expiresAt: string };
    },

    async storeToken(providerId: string, token: SkillOAuthTokenResult) {
      const key = getDerivedKey();
      const payload = JSON.stringify({
        accessToken: token.accessToken,
        refreshToken: token.refreshToken,
        expiresAt: token.expiresAt,
      });
      const { ciphertext, iv } = await encrypt(key, payload);
      const now = tsGen();

      await tokenRepo.put({
        id: `${skillId}:${providerId}`,
        skillId,
        providerId,
        encryptedPayload: ciphertext,
        iv,
        createdAt: now,
        updatedAt: now,
      });
    },
  };
}

// --- OAuth Flow Initiator ---

/**
 * Creates an OAuth flow initiator that signals authorization is required.
 *
 * In the browser runtime, OAuth flows require UI interaction (popup/redirect).
 * This initiator throws a descriptive error that the runtime surfaces to the
 * user via the approval/interaction system. A full browser-popup implementation
 * should replace this when the OAuth UI is built.
 */
export function createPendingOAuthFlowInitiator(): OAuthFlowInitiator {
  return {
    async startFlow(definition: SkillOAuthDefinition): Promise<SkillOAuthTokenResult> {
      throw new Error(
        `OAuth authorization required for provider "${definition.providerId}" (${definition.displayName}). ` +
        `The skill needs the user to authorize access via ${definition.authorizationUrl}. ` +
        `Scopes requested: ${definition.scopes.join(', ')}. ` +
        `This authorization flow requires browser UI interaction.`,
      );
    },
  };
}

export { createBrowserOAuthFlowInitiator } from './oauth/browser-oauth-flow-initiator';
export type { BrowserOAuthFlowDeps } from './oauth/browser-oauth-flow-initiator';

// --- WASM Module Cache ---

export function createInMemoryWasmCache(): WasmModuleCache {
  const cache = new Map<string, ArrayBuffer>();

  return {
    async get(moduleId: string): Promise<ArrayBuffer | null> {
      return cache.get(moduleId) ?? null;
    },
    async set(moduleId: string, buffer: ArrayBuffer): Promise<void> {
      cache.set(moduleId, buffer);
    },
  };
}
