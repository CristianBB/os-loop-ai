import React from 'react';
import type { UUIDv7, IsoDateString } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createVaultStore, type VaultStoreDeps } from '@/stores/vault-store';
import { VaultStoreContext } from '@/stores/vault-store-context';
import { createNoopRepositoryAdapter } from '@/lib/marketplace/noop-repository-adapter';
import type {
  SecretRecordRepository,
  CredentialBindingRepository,
  OAuthTokenRepository,
} from '@/lib/db/repositories/interfaces';
import type { SecretRecord, CredentialBinding, OAuthTokenRecord, LlmProvider } from '@/types';
import {
  createInMemorySkillPackageRepo,
  createInMemoryInstalledSkillRepo,
  createInMemorySkillUpdateRecordRepo,
  createInMemoryMarketplaceCachedMetaRepo,
  createInMemoryRepositorySourceRepo,
} from '../marketplace/marketplace-test-helpers';

export {
  makeSkillId,
  resetSkillIdCounter,
  makeSkillDraft,
  makeSkillPackage,
  makeSkillManifest,
  makeCreateDraftInput,
  DEFAULT_MODULE_SOURCE,
  skillTs,
  skillTs2,
} from './skill-test-helpers';

export {
  createInMemorySkillPackageRepo,
  createInMemoryInstalledSkillRepo,
  createInMemorySkillUpdateRecordRepo,
  createInMemoryMarketplaceCachedMetaRepo,
  createInMemoryRepositorySourceRepo,
  makeRepositorySkillRef,
  makeRepositorySource,
  makeSkillExportPackage,
} from '../marketplace/marketplace-test-helpers';

let idCounter = 3000;
const idGen = () =>
  `01942e8f-b000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = () => new Date().toISOString() as IsoDateString;

export function resetStoreIdCounter(): void {
  idCounter = 3000;
}

export function createNoopSecretRepo(): SecretRecordRepository {
  const store = new Map<string, SecretRecord>();
  return {
    async get(id) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(s) { store.set(s.id, s as SecretRecord); return s.id; },
    async bulkPut(items) { items.forEach((s) => store.set((s as SecretRecord).id, s as SecretRecord)); return items.map((s) => (s as SecretRecord).id); },
    async delete(id) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
    async getByName(name) { return [...store.values()].find((s) => s.name === name); },
  };
}

export function createNoopBindingRepo(): CredentialBindingRepository {
  const store = new Map<string, CredentialBinding>();
  return {
    async get(id) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(b) { store.set(b.id, b as CredentialBinding); return b.id; },
    async bulkPut(items) { items.forEach((b) => store.set((b as CredentialBinding).id, b as CredentialBinding)); return items.map((b) => (b as CredentialBinding).id); },
    async delete(id) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
    async getBySecretId(sid) { return [...store.values()].filter((b) => b.secretId === sid); },
    async getByTarget(type, tid) { return [...store.values()].filter((b) => b.targetType === type && b.targetId === tid); },
    async getActive() { return [...store.values()].filter((b) => b.revokedAt === null); },
  };
}

function createNoopOAuthTokenRepo(): OAuthTokenRepository {
  const store = new Map<string, OAuthTokenRecord>();
  return {
    async get(id) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(r) { store.set(r.id, r as OAuthTokenRecord); return r.id; },
    async bulkPut(items) { items.forEach((r) => store.set((r as OAuthTokenRecord).id, r as OAuthTokenRecord)); return items.map((r) => (r as OAuthTokenRecord).id); },
    async delete(id) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
    async getBySkillAndProvider(skillId, providerId) { return store.get(`${skillId}:${providerId}`); },
    async getBySkillId(skillId) { return [...store.values()].filter((r) => r.skillId === skillId); },
    async deleteBySkillId(skillId) { for (const [k, v] of store) { if (v.skillId === skillId) store.delete(k); } },
  };
}

const noopLlmProvider: LlmProvider = {
  id: 'noop',
  name: 'Noop',
  capabilities: { streaming: false, functionCalling: false, vision: false, maxContextTokens: 0 },
  async generateResponse() { return { text: '', toolCalls: [], usage: { promptTokens: 0, completionTokens: 0 } }; },
  async *generateResponseStream() { /* empty */ },
} as unknown as LlmProvider;

export function createTestSkillStoreDeps(
  overrides: Partial<SkillStoreDeps> = {},
): SkillStoreDeps {
  const eventBus = overrides.eventBus ?? createRuntimeEventBus({ idGen, tsGen });

  return {
    packageRepo: createInMemorySkillPackageRepo(),
    installedSkillRepo: createInMemoryInstalledSkillRepo(),
    updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
    cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
    repositorySourceRepo: createInMemoryRepositorySourceRepo(),
    repositoryAdapter: createNoopRepositoryAdapter(),
    skillRegistry: createSkillRegistry(),
    toolRegistry: createToolRegistry(),
    eventBus,
    llmProviderResolver: async () => noopLlmProvider,
    secretRepo: createNoopSecretRepo(),
    bindingRepo: createNoopBindingRepo(),
    oauthTokenRepo: createNoopOAuthTokenRepo(),
    idGen,
    tsGen,
    ...overrides,
  };
}

export function SkillTestProviders({ children, deps }: { children: React.ReactNode; deps?: Partial<SkillStoreDeps> }) {
  const store = React.useMemo(() => createSkillStore(createTestSkillStoreDeps(deps)), [deps]);

  return React.createElement(
    SkillStoreContext.Provider,
    { value: store },
    children,
  );
}

export function createTestVaultStoreDeps(
  overrides: Partial<VaultStoreDeps> = {},
): VaultStoreDeps {
  return {
    secretRepo: createNoopSecretRepo(),
    bindingRepo: createNoopBindingRepo(),
    idGen,
    tsGen,
    ...overrides,
  };
}

export function SkillAndVaultTestProviders({
  children,
  skillDeps,
  vaultDeps,
}: {
  children: React.ReactNode;
  skillDeps?: Partial<SkillStoreDeps>;
  vaultDeps?: Partial<VaultStoreDeps>;
}) {
  const skillStore = React.useMemo(() => createSkillStore(createTestSkillStoreDeps(skillDeps)), [skillDeps]);
  const vaultStore = React.useMemo(() => createVaultStore(createTestVaultStoreDeps(vaultDeps)), [vaultDeps]);

  return React.createElement(
    SkillStoreContext.Provider,
    { value: skillStore },
    React.createElement(
      VaultStoreContext.Provider,
      { value: vaultStore },
      children,
    ),
  );
}
