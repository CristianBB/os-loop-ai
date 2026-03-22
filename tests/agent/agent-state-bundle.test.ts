import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AppDatabase } from '@/lib/db/database';
import { DexieAgentDocumentRepository } from '@/lib/db/repositories/agent-document.repository';
import { createDefaultBootstrapDocuments } from '@/lib/agent/defaults/default-bootstrap-definition';
import { seedAgent } from '@/lib/agent/services/bootstrap-seeder';
import { loadAgentStateBundle } from '@/lib/agent/services/agent-state-bundle';
import type { IsoDateString, UUIDv7 } from '@/types';

let dbCounter = 0;
const uniqueDbName = () => `test-bundle-${Date.now()}-${++dbCounter}`;
const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
let idCounter = 0;
const idGen = (): UUIDv7 =>
  `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = (): IsoDateString => ts;

describe('loadAgentStateBundle', () => {
  let db: AppDatabase;
  let repo: DexieAgentDocumentRepository;

  beforeEach(() => {
    idCounter = 0;
    db = new AppDatabase(uniqueDbName());
    repo = new DexieAgentDocumentRepository(db.agentDocuments);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('returns all 8 fields populated after seeding', async () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await seedAgent(repo, docs);

    const bundle = await loadAgentStateBundle(repo);

    expect(bundle.profile).not.toBeNull();
    expect(bundle.profile!.documentType).toBe('agent_profile');
    expect(bundle.identity).not.toBeNull();
    expect(bundle.identity!.documentType).toBe('identity_definition');
    expect(bundle.soul).not.toBeNull();
    expect(bundle.soul!.documentType).toBe('soul_definition');
    expect(bundle.userModel).not.toBeNull();
    expect(bundle.userModel!.documentType).toBe('user_model');
    expect(bundle.policySet).not.toBeNull();
    expect(bundle.policySet!.documentType).toBe('policy_set');
    expect(bundle.settings).not.toBeNull();
    expect(bundle.settings!.documentType).toBe('agent_settings');
    expect(bundle.bootDefinition).not.toBeNull();
    expect(bundle.bootDefinition!.documentType).toBe('boot_definition');
    expect(bundle.bootstrapDefinition).not.toBeNull();
    expect(bundle.bootstrapDefinition!.documentType).toBe('bootstrap_definition');
  });

  it('returns all null fields on an empty database', async () => {
    const bundle = await loadAgentStateBundle(repo);

    expect(bundle.profile).toBeNull();
    expect(bundle.identity).toBeNull();
    expect(bundle.soul).toBeNull();
    expect(bundle.userModel).toBeNull();
    expect(bundle.policySet).toBeNull();
    expect(bundle.settings).toBeNull();
    expect(bundle.bootDefinition).toBeNull();
    expect(bundle.bootstrapDefinition).toBeNull();
  });

  it('returns null for a deleted document, populated for the rest', async () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await seedAgent(repo, docs);

    // Delete the profile document
    const profiles = await repo.getByDocumentType('agent_profile');
    await repo.delete(profiles[0].id);

    const bundle = await loadAgentStateBundle(repo);

    expect(bundle.profile).toBeNull();
    expect(bundle.identity).not.toBeNull();
    expect(bundle.soul).not.toBeNull();
    expect(bundle.userModel).not.toBeNull();
    expect(bundle.policySet).not.toBeNull();
    expect(bundle.settings).not.toBeNull();
    expect(bundle.bootDefinition).not.toBeNull();
    expect(bundle.bootstrapDefinition).not.toBeNull();
  });
});
