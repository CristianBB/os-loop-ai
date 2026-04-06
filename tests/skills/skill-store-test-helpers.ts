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
import { NoOpTransactionRunner } from '@/lib/db/transaction-runner';
import type {
  SecretRecordRepository,
  CredentialBindingRepository,
  OAuthTokenRepository,
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  SecretBindingRepository,
} from '@/lib/db/repositories/interfaces';
import type { SecretRecord, CredentialBinding, OAuthTokenRecord, LlmProvider } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { SecretBinding } from '@/types/secret-binding';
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
  buildFromLegacyPackage,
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

export function createInMemoryDefinitionRepo(): SkillDefinitionRepository {
  const store = new Map<string, SkillDefinition>();
  return {
    async get(id) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(d) { store.set(d.id, d as SkillDefinition); return d.id; },
    async bulkPut(items) { items.forEach((d) => store.set((d as SkillDefinition).id, d as SkillDefinition)); return items.map((d) => (d as SkillDefinition).id); },
    async delete(id) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
    async getBySlug(workspaceId, slug) { return [...store.values()].find((d) => d.workspaceId === workspaceId && d.slug === slug); },
    async getBySourceType(type) { return [...store.values()].filter((d) => d.sourceType === type); },
    async getByLifecycleStatus(status) { return [...store.values()].filter((d) => d.lifecycleStatus === status); },
  };
}

export function createInMemoryVersionRepo(): SkillVersionRepository {
  const store = new Map<string, SkillVersion>();
  return {
    async get(id) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(v) { store.set(v.id, v as SkillVersion); return v.id; },
    async bulkPut(items) { items.forEach((v) => store.set((v as SkillVersion).id, v as SkillVersion)); return items.map((v) => (v as SkillVersion).id); },
    async delete(id) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
    async getByDefinitionId(defId) { return [...store.values()].filter((v) => v.skillDefinitionId === defId); },
    async getLatestByDefinitionId(defId) {
      const versions = [...store.values()].filter((v) => v.skillDefinitionId === defId);
      return versions.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    },
    async getByStatus(status) { return [...store.values()].filter((v) => v.status === status); },
  };
}

export function createInMemoryInstanceRepo(): SkillInstanceRepository {
  const store = new Map<string, SkillInstance>();
  return {
    async get(id) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(i) { store.set(i.id, i as SkillInstance); return i.id; },
    async bulkPut(items) { items.forEach((i) => store.set((i as SkillInstance).id, i as SkillInstance)); return items.map((i) => (i as SkillInstance).id); },
    async delete(id) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
    async getByDefinitionId(defId) { return [...store.values()].filter((i) => i.skillDefinitionId === defId); },
    async getByInstanceKey(workspaceId, key) { return [...store.values()].find((i) => i.workspaceId === workspaceId && i.instanceKey === key); },
    async getByStatus(status) { return [...store.values()].filter((i) => i.status === status); },
    async getDefaults() { return [...store.values()].filter((i) => i.isDefault); },
  };
}

export function createInMemorySecretBindingRepo(): SecretBindingRepository {
  const store = new Map<string, SecretBinding>();
  return {
    async get(id) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(b) { store.set(b.id, b as SecretBinding); return b.id; },
    async bulkPut(items) { items.forEach((b) => store.set((b as SecretBinding).id, b as SecretBinding)); return items.map((b) => (b as SecretBinding).id); },
    async delete(id) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
    async getByInstanceId(instId) { return [...store.values()].filter((b) => b.skillInstanceId === instId); },
    async getByRequirementKey(instId, key) { return [...store.values()].find((b) => b.skillInstanceId === instId && b.requirementKey === key); },
  };
}

const noopLlmProvider: LlmProvider = {
  id: 'noop',
  name: 'Noop',
  capabilities: { streaming: false, functionCalling: false, structuredOutput: false, vision: false, maxContextTokens: 0 },
  async generateResponse() { return { text: '', toolCalls: [], usage: { promptTokens: 0, completionTokens: 0 } }; },
  async generateStructuredResponse() { return {}; },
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
    definitionRepo: createInMemoryDefinitionRepo(),
    versionRepo: createInMemoryVersionRepo(),
    instanceRepo: createInMemoryInstanceRepo(),
    secretBindingRepo: createInMemorySecretBindingRepo(),
    idGen,
    tsGen,
    transactionRunner: new NoOpTransactionRunner(),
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
