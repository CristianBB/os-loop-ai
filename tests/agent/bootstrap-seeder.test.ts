import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AppDatabase } from '@/lib/db/database';
import { DexieAgentDocumentRepository } from '@/lib/db/repositories/agent-document.repository';
import { seedAgent } from '@/lib/agent/services/bootstrap-seeder';
import { createDefaultBootstrapDocuments } from '@/lib/agent/defaults/default-bootstrap-definition';
import type { BootstrapDefinition, IsoDateString, UUIDv7 } from '@/types';

let dbCounter = 0;
const uniqueDbName = () => `test-bootstrap-${Date.now()}-${++dbCounter}`;
const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
let idCounter = 0;
const idGen = (): UUIDv7 =>
  `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = (): IsoDateString => ts;

describe('seedAgent', () => {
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

  it('seeds all 8 documents on a fresh database', async () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    const result = await seedAgent(repo, docs);

    expect(result.seeded).toBe(true);
    expect(await repo.count()).toBe(8);
  });

  it('marks bootstrap definition as completed with timestamp', async () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await seedAgent(repo, docs);

    const bootstrapDocs = await repo.getByDocumentType('bootstrap_definition');
    expect(bootstrapDocs).toHaveLength(1);
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    expect(bootstrap.completed).toBe(true);
    expect(bootstrap.completedAt).toBeTruthy();
  });

  it('returns seeded: false when documents already exist', async () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await seedAgent(repo, docs);

    idCounter = 0;
    const docs2 = createDefaultBootstrapDocuments(idGen, tsGen);
    const result = await seedAgent(repo, docs2);

    expect(result.seeded).toBe(false);
    expect(await repo.count()).toBe(8);
  });

  it('preserves original documents on idempotent second call', async () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await seedAgent(repo, docs);

    const beforeDocs = await repo.getAll();

    idCounter = 0;
    const docs2 = createDefaultBootstrapDocuments(idGen, tsGen);
    await seedAgent(repo, docs2);

    const afterDocs = await repo.getAll();
    expect(afterDocs).toEqual(beforeDocs);
  });
});
