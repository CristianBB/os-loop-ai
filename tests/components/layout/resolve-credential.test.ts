import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Tests the resolveCredential callback pattern used in providers.tsx.
 * The callback must decrypt secrets via vault-management-service, not return raw ciphertext.
 */

// Mock vault-management-service
vi.mock('@/lib/vault/vault-management-service', () => ({
  decryptSecret: vi.fn(),
}));

import { decryptSecret } from '@/lib/vault/vault-management-service';
import type { UUIDv7, CredentialBinding, SecretRecord } from '@/types';

const mockedDecryptSecret = vi.mocked(decryptSecret);

function createMockBindingRepo() {
  const bindings = new Map<string, CredentialBinding>();
  return {
    get: vi.fn(async (id: UUIDv7) => bindings.get(id) ?? undefined),
    _set(binding: CredentialBinding) {
      bindings.set(binding.id, binding);
    },
    // unused stubs
    put: vi.fn(),
    delete: vi.fn(),
    getAll: vi.fn().mockResolvedValue([]),
    getBySecretId: vi.fn().mockResolvedValue([]),
    getByTarget: vi.fn().mockResolvedValue([]),
    getActive: vi.fn().mockResolvedValue([]),
  };
}

function createMockSecretRepo() {
  return {
    get: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    getAll: vi.fn().mockResolvedValue([]),
    getByName: vi.fn(),
  };
}

/**
 * This mirrors the resolveCredential callback from providers.tsx (the fixed version).
 * We test it here in isolation rather than rendering the full provider tree.
 */
function buildResolveCredential(
  bindingRepo: ReturnType<typeof createMockBindingRepo>,
  _secretRepo: ReturnType<typeof createMockSecretRepo>,
) {
  return async (bindingId: UUIDv7): Promise<string | null> => {
    const binding = await bindingRepo.get(bindingId);
    if (!binding) return null;
    try {
      return await decryptSecret(binding.secretId, _secretRepo);
    } catch {
      return null;
    }
  };
}

describe('resolveCredential callback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  const bindingId = '01942e8f-0000-7000-8000-000000000010' as UUIDv7;
  const secretId = '01942e8f-0000-7000-8000-000000000020' as UUIDv7;

  const binding: CredentialBinding = {
    id: bindingId,
    secretId,
    targetType: 'mcp_server',
    targetId: 'server-1',
    scope: 'bearer_token',
    allowedDomains: [],
    allowedTools: [],
    createdAt: '2025-03-01T00:00:00.000Z',
    revokedAt: null,
  };

  it('returns decrypted plaintext for a valid binding', async () => {
    const bindingRepo = createMockBindingRepo();
    const secretRepo = createMockSecretRepo();
    bindingRepo._set(binding);
    mockedDecryptSecret.mockResolvedValueOnce('my-secret-token');

    const resolve = buildResolveCredential(bindingRepo, secretRepo);
    const result = await resolve(bindingId);

    expect(result).toBe('my-secret-token');
    expect(mockedDecryptSecret).toHaveBeenCalledWith(secretId, secretRepo);
  });

  it('returns null when binding is not found', async () => {
    const bindingRepo = createMockBindingRepo();
    const secretRepo = createMockSecretRepo();

    const resolve = buildResolveCredential(bindingRepo, secretRepo);
    const result = await resolve('01942e8f-0000-7000-8000-nonexistent0' as UUIDv7);

    expect(result).toBeNull();
    expect(mockedDecryptSecret).not.toHaveBeenCalled();
  });

  it('returns null when vault is locked (decryptSecret throws)', async () => {
    const bindingRepo = createMockBindingRepo();
    const secretRepo = createMockSecretRepo();
    bindingRepo._set(binding);
    mockedDecryptSecret.mockRejectedValueOnce(new Error('Vault is locked'));

    const resolve = buildResolveCredential(bindingRepo, secretRepo);
    const result = await resolve(bindingId);

    expect(result).toBeNull();
  });

  it('returns null when secret is not found (decryptSecret throws)', async () => {
    const bindingRepo = createMockBindingRepo();
    const secretRepo = createMockSecretRepo();
    bindingRepo._set(binding);
    mockedDecryptSecret.mockRejectedValueOnce(new Error('Secret not found: ' + secretId));

    const resolve = buildResolveCredential(bindingRepo, secretRepo);
    const result = await resolve(bindingId);

    expect(result).toBeNull();
  });
});
