import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { CredentialBinding, UUIDv7, IsoDateString } from '@/types';
import type {
  SecretRecordRepository,
  CredentialBindingRepository,
} from '@/lib/db/repositories/interfaces';
import {
  listSecrets,
  addSecret as addSecretToVault,
  updateSecretValue,
  decryptSecret as decryptSecretInVault,
  deleteSecret as deleteSecretFromVault,
  createBinding as createBindingInVault,
  listActiveBindings,
  listBindingsForSecret,
  revokeBinding as revokeBindingInVault,
} from '@/lib/vault/vault-management-service';
import { isVaultUnlocked, unlockVault } from '@/lib/vault/vault-unlock-service';
import { VAULT_DEFAULT_PASSPHRASE } from '@/lib/onboarding/onboarding-bootstrap-service';

export interface SecretSummary {
  id: UUIDv7;
  name: string;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

export interface VaultStoreDeps {
  secretRepo: SecretRecordRepository;
  bindingRepo: CredentialBindingRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface VaultStoreState {
  secrets: SecretSummary[];
  bindings: CredentialBinding[];
  loading: boolean;
  error: string | null;

  loadSecrets: () => Promise<void>;
  loadBindings: () => Promise<void>;
  addSecret: (name: string, plaintext: string) => Promise<{ id: UUIDv7; name: string }>;
  updateSecret: (id: UUIDv7, plaintext: string) => Promise<void>;
  decryptSecret: (id: UUIDv7) => Promise<string>;
  deleteSecret: (id: UUIDv7) => Promise<void>;
  createBinding: (fields: Omit<CredentialBinding, 'id' | 'createdAt' | 'revokedAt'>) => Promise<void>;
  revokeBinding: (id: UUIDv7) => Promise<void>;
  getBindingsForSecret: (id: UUIDv7) => Promise<CredentialBinding[]>;
}

export function createVaultStore(deps: VaultStoreDeps): StoreApi<VaultStoreState> {
  const { secretRepo, bindingRepo, idGen, tsGen } = deps;

  async function ensureUnlocked() {
    if (!isVaultUnlocked()) {
      await unlockVault(VAULT_DEFAULT_PASSPHRASE, secretRepo);
    }
  }

  return createStore<VaultStoreState>((set) => ({
    secrets: [],
    bindings: [],
    loading: false,
    error: null,

    async loadSecrets() {
      set({ loading: true, error: null });
      try {
        const secrets = await listSecrets(secretRepo);
        set({ secrets, loading: false });
      } catch (err) {
        set({ loading: false, error: err instanceof Error ? err.message : 'Failed to load secrets' });
      }
    },

    async loadBindings() {
      try {
        const bindings = await listActiveBindings(bindingRepo);
        set({ bindings });
      } catch {
        // Bindings load is secondary, don't block UI
      }
    },

    async addSecret(name, plaintext) {
      set({ error: null });
      try {
        await ensureUnlocked();
        const record = await addSecretToVault(name, plaintext, secretRepo, idGen, tsGen);
        const secrets = await listSecrets(secretRepo);
        set({ secrets });
        return { id: record.id, name: record.name };
      } catch (err) {
        set({ error: err instanceof Error ? err.message : 'Failed to add secret' });
        throw err;
      }
    },

    async updateSecret(id, plaintext) {
      set({ error: null });
      try {
        await ensureUnlocked();
        await updateSecretValue(id, plaintext, secretRepo, tsGen);
        const secrets = await listSecrets(secretRepo);
        set({ secrets });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : 'Failed to update secret' });
      }
    },

    async decryptSecret(id) {
      await ensureUnlocked();
      return decryptSecretInVault(id, secretRepo);
    },

    async deleteSecret(id) {
      set({ error: null });
      try {
        await deleteSecretFromVault(id, secretRepo, bindingRepo, tsGen);
        set((state) => ({
          secrets: state.secrets.filter((s) => s.id !== id),
          bindings: state.bindings.filter((b) => b.secretId !== id),
        }));
      } catch (err) {
        set({ error: err instanceof Error ? err.message : 'Failed to delete secret' });
      }
    },

    async createBinding(fields) {
      set({ error: null });
      try {
        await createBindingInVault(fields, bindingRepo, secretRepo, idGen, tsGen);
        const bindings = await listActiveBindings(bindingRepo);
        set({ bindings });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : 'Failed to create binding' });
      }
    },

    async revokeBinding(id) {
      set({ error: null });
      try {
        await revokeBindingInVault(id, bindingRepo, tsGen);
        set((state) => ({
          bindings: state.bindings.filter((b) => b.id !== id),
        }));
      } catch (err) {
        set({ error: err instanceof Error ? err.message : 'Failed to revoke binding' });
      }
    },

    async getBindingsForSecret(secretId) {
      return listBindingsForSecret(secretId, bindingRepo);
    },
  }));
}
