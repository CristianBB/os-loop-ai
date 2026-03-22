import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AppDatabase } from '@/lib/db/database';
import { DexieAgentDocumentRepository } from '@/lib/db/repositories/agent-document.repository';
import { createDefaultBootstrapDocuments } from '@/lib/agent/defaults/default-bootstrap-definition';
import { seedAgent } from '@/lib/agent/services/bootstrap-seeder';
import { updateDocument } from '@/lib/agent/services/agent-document-service';
import { resetAgent } from '@/lib/agent/services/agent-reset';
import type { AgentProfile, BootstrapDefinition, IsoDateString, UUIDv7 } from '@/types';

let dbCounter = 0;
const uniqueDbName = () => `test-reset-${Date.now()}-${++dbCounter}`;
const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
let idCounter = 0;
const idGen = (): UUIDv7 =>
  `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = (): IsoDateString => ts;

describe('resetAgent', () => {
  let db: AppDatabase;
  let repo: DexieAgentDocumentRepository;

  beforeEach(async () => {
    idCounter = 0;
    db = new AppDatabase(uniqueDbName());
    repo = new DexieAgentDocumentRepository(db.agentDocuments);
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await seedAgent(repo, docs);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('restores default profile name after modification', async () => {
    const profiles = await repo.getByDocumentType('agent_profile');
    await updateDocument(repo, profiles[0].id, { name: 'Modified' });

    const modifiedProfile = (await repo.getByDocumentType('agent_profile'))[0] as AgentProfile;
    expect(modifiedProfile.name).toBe('Modified');

    idCounter = 0;
    const freshDocs = createDefaultBootstrapDocuments(idGen, tsGen);
    await resetAgent(repo, freshDocs);

    const resetProfile = (await repo.getByDocumentType('agent_profile'))[0] as AgentProfile;
    expect(resetProfile.name).toBe('Loop');
  });

  it('has exactly 8 documents after reset', async () => {
    idCounter = 0;
    const freshDocs = createDefaultBootstrapDocuments(idGen, tsGen);
    await resetAgent(repo, freshDocs);

    expect(await repo.count()).toBe(8);
  });

  it('marks bootstrap as completed after reset', async () => {
    idCounter = 0;
    const freshDocs = createDefaultBootstrapDocuments(idGen, tsGen);
    await resetAgent(repo, freshDocs);

    const bootstrapDocs = await repo.getByDocumentType('bootstrap_definition');
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    expect(bootstrap.completed).toBe(true);
    expect(bootstrap.completedAt).toBeTruthy();
  });
});
