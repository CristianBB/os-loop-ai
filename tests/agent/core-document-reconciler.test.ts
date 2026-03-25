import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AppDatabase } from '@/lib/db/database';
import { DexieAgentDocumentRepository } from '@/lib/db/repositories/agent-document.repository';
import { seedAgent } from '@/lib/agent/services/bootstrap-seeder';
import { createDefaultBootstrapDocuments } from '@/lib/agent/defaults/default-bootstrap-definition';
import { reconcileCoreDocuments } from '@/lib/agent/services/core-document-reconciler';
import { CORE_TEMPLATE_VERSION } from '@/lib/agent/defaults/core-template-version';
import { getDocumentByType, updateDocument } from '@/lib/agent/services/agent-document-service';
import type {
  AgentProfile,
  BootstrapDefinition,
  IdentityDefinition,
  SoulDefinition,
  UserModel,
  IsoDateString,
  UUIDv7,
} from '@/types';

let dbCounter = 0;
const uniqueDbName = () => `test-reconciler-${Date.now()}-${++dbCounter}`;
const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
let idCounter = 0;
const idGen = (): UUIDv7 =>
  `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = (): IsoDateString => ts;

describe('reconcileCoreDocuments', () => {
  let db: AppDatabase;
  let repo: DexieAgentDocumentRepository;

  beforeEach(async () => {
    idCounter = 0;
    db = new AppDatabase(uniqueDbName());
    repo = new DexieAgentDocumentRepository(db.agentDocuments);

    // Seed fresh workspace
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await seedAgent(repo, docs);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('returns reconciled: false when coreTemplateVersion is current', async () => {
    const result = await reconcileCoreDocuments(repo);
    expect(result.reconciled).toBe(false);
    expect(result.fromVersion).toBe(CORE_TEMPLATE_VERSION);
    expect(result.toVersion).toBe(CORE_TEMPLATE_VERSION);
    expect(result.updatedDocuments).toEqual([]);
  });

  it('reconciles when coreTemplateVersion is missing (legacy workspace)', async () => {
    // Simulate legacy workspace: remove coreTemplateVersion
    const bootstrap = await getDocumentByType<BootstrapDefinition>(repo, 'bootstrap_definition');
    expect(bootstrap).not.toBeNull();
    const legacy = { ...bootstrap! } as Record<string, unknown>;
    delete legacy.coreTemplateVersion;
    await repo.put(legacy as unknown as BootstrapDefinition);

    const result = await reconcileCoreDocuments(repo);
    expect(result.reconciled).toBe(true);
    expect(result.fromVersion).toBe(0);
    expect(result.toVersion).toBe(CORE_TEMPLATE_VERSION);
  });

  it('stamps coreTemplateVersion on BootstrapDefinition after reconciliation', async () => {
    // Simulate legacy workspace
    const bootstrap = await getDocumentByType<BootstrapDefinition>(repo, 'bootstrap_definition');
    const legacy = { ...bootstrap! } as Record<string, unknown>;
    delete legacy.coreTemplateVersion;
    await repo.put(legacy as unknown as BootstrapDefinition);

    await reconcileCoreDocuments(repo);

    const updated = await getDocumentByType<BootstrapDefinition>(repo, 'bootstrap_definition');
    expect(updated!.coreTemplateVersion).toBe(CORE_TEMPLATE_VERSION);
  });

  it('does NOT touch UserModel', async () => {
    const bootstrap = await getDocumentByType<BootstrapDefinition>(repo, 'bootstrap_definition');
    const legacy = { ...bootstrap! } as Record<string, unknown>;
    delete legacy.coreTemplateVersion;
    await repo.put(legacy as unknown as BootstrapDefinition);

    const userModelBefore = await getDocumentByType<UserModel>(repo, 'user_model');
    await reconcileCoreDocuments(repo);
    const userModelAfter = await getDocumentByType<UserModel>(repo, 'user_model');

    expect(userModelAfter!.version).toBe(userModelBefore!.version);
    expect(userModelAfter!.updatedAt).toBe(userModelBefore!.updatedAt);
  });

  it('preserves user-modified AgentProfile.name when version > 1', async () => {
    // Simulate user changing their agent name
    const profile = await getDocumentByType<AgentProfile>(repo, 'agent_profile');
    await updateDocument(repo, profile!.id, { name: 'Padawan' });

    // Simulate legacy workspace
    const bootstrap = await getDocumentByType<BootstrapDefinition>(repo, 'bootstrap_definition');
    const legacy = { ...bootstrap! } as Record<string, unknown>;
    delete legacy.coreTemplateVersion;
    await repo.put(legacy as unknown as BootstrapDefinition);

    await reconcileCoreDocuments(repo);

    const updated = await getDocumentByType<AgentProfile>(repo, 'agent_profile');
    expect(updated!.name).toBe('Padawan');
  });

  it('updates core-managed roleDefinition even when identity version > 1', async () => {
    // Simulate agent modifying identity (bumps version)
    const identity = await getDocumentByType<IdentityDefinition>(repo, 'identity_definition');
    await updateDocument(repo, identity!.id, { traits: ['custom-trait'] });

    // Simulate legacy workspace with a stale roleDefinition
    const staleIdentity = await getDocumentByType<IdentityDefinition>(repo, 'identity_definition');
    await repo.put({ ...staleIdentity!, roleDefinition: 'Old stale role' });

    const bootstrap = await getDocumentByType<BootstrapDefinition>(repo, 'bootstrap_definition');
    const legacy = { ...bootstrap! } as Record<string, unknown>;
    delete legacy.coreTemplateVersion;
    await repo.put(legacy as unknown as BootstrapDefinition);

    await reconcileCoreDocuments(repo);

    const updated = await getDocumentByType<IdentityDefinition>(repo, 'identity_definition');
    expect(updated!.roleDefinition).toContain('persistent AI assistant');
    // User-managed traits preserved
    expect(updated!.traits).toEqual(['custom-trait']);
  });

  it('preserves user toneGuidelines while updating core principles', async () => {
    // User customizes tone
    const soul = await getDocumentByType<SoulDefinition>(repo, 'soul_definition');
    await updateDocument(repo, soul!.id, {
      toneGuidelines: ['friendly', 'casual', 'warm'],
    });

    // Simulate legacy workspace with stale principles
    const staleSoul = await getDocumentByType<SoulDefinition>(repo, 'soul_definition');
    await repo.put({ ...staleSoul!, principles: ['old principle'] });

    const bootstrap = await getDocumentByType<BootstrapDefinition>(repo, 'bootstrap_definition');
    const legacy = { ...bootstrap! } as Record<string, unknown>;
    delete legacy.coreTemplateVersion;
    await repo.put(legacy as unknown as BootstrapDefinition);

    await reconcileCoreDocuments(repo);

    const updated = await getDocumentByType<SoulDefinition>(repo, 'soul_definition');
    // Core-managed principles restored
    expect(updated!.principles).toContain("Act in the user's best interest");
    // User-managed tone preserved
    expect(updated!.toneGuidelines).toEqual(['friendly', 'casual', 'warm']);
  });

  it('is idempotent: second run returns reconciled: false', async () => {
    // Simulate legacy
    const bootstrap = await getDocumentByType<BootstrapDefinition>(repo, 'bootstrap_definition');
    const legacy = { ...bootstrap! } as Record<string, unknown>;
    delete legacy.coreTemplateVersion;
    await repo.put(legacy as unknown as BootstrapDefinition);

    const first = await reconcileCoreDocuments(repo);
    expect(first.reconciled).toBe(true);

    const second = await reconcileCoreDocuments(repo);
    expect(second.reconciled).toBe(false);
    expect(second.updatedDocuments).toEqual([]);
  });

  it('does not corrupt workspace when no documents have changed', async () => {
    // Simulate legacy workspace but all fields match defaults
    const bootstrap = await getDocumentByType<BootstrapDefinition>(repo, 'bootstrap_definition');
    const legacy = { ...bootstrap! } as Record<string, unknown>;
    delete legacy.coreTemplateVersion;
    await repo.put(legacy as unknown as BootstrapDefinition);

    const countBefore = await repo.count();
    await reconcileCoreDocuments(repo);
    const countAfter = await repo.count();

    expect(countAfter).toBe(countBefore);
  });
});
