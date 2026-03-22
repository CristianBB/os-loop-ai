import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AppDatabase } from '@/lib/db/database';
import { DexieAgentDocumentRepository } from '@/lib/db/repositories/agent-document.repository';
import { createDefaultBootstrapDocuments } from '@/lib/agent/defaults/default-bootstrap-definition';
import { seedAgent } from '@/lib/agent/services/bootstrap-seeder';
import { getDocumentByType, updateDocument } from '@/lib/agent/services/agent-document-service';
import { DocumentNotFoundError } from '@/lib/agent/types';
import type { AgentProfile, IsoDateString, UUIDv7 } from '@/types';

let dbCounter = 0;
const uniqueDbName = () => `test-doc-svc-${Date.now()}-${++dbCounter}`;
const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
let idCounter = 0;
const idGen = (): UUIDv7 =>
  `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = (): IsoDateString => ts;

describe('agent document service', () => {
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

  describe('getDocumentByType', () => {
    it('returns the correct document for a given type', async () => {
      const profile = await getDocumentByType<AgentProfile>(repo, 'agent_profile');
      expect(profile).not.toBeNull();
      expect(profile!.documentType).toBe('agent_profile');
      expect(profile!.name).toBe('Loop');
    });

    it('returns null when no documents exist for the type', async () => {
      await repo.clear();
      const result = await getDocumentByType(repo, 'agent_profile');
      expect(result).toBeNull();
    });
  });

  describe('updateDocument', () => {
    it('bumps version from 1 to 2', async () => {
      const profile = await getDocumentByType<AgentProfile>(repo, 'agent_profile');
      const updated = await updateDocument(repo, profile!.id, { name: 'Updated' });
      expect(updated.version).toBe(2);
    });

    it('updates the updatedAt timestamp', async () => {
      const profile = await getDocumentByType<AgentProfile>(repo, 'agent_profile');
      const updated = await updateDocument(repo, profile!.id, { name: 'Updated' });
      expect(updated.updatedAt).not.toBe(ts);
    });

    it('applies the provided field changes', async () => {
      const profile = await getDocumentByType<AgentProfile>(repo, 'agent_profile');
      const updated = await updateDocument(repo, profile!.id, { name: 'New Name' });
      expect((updated as AgentProfile).name).toBe('New Name');
    });

    it('persists changes to the database', async () => {
      const profile = await getDocumentByType<AgentProfile>(repo, 'agent_profile');
      await updateDocument(repo, profile!.id, { name: 'Persisted' });
      const reloaded = await getDocumentByType<AgentProfile>(repo, 'agent_profile');
      expect(reloaded!.name).toBe('Persisted');
    });

    it('preserves id, documentType, and createdAt', async () => {
      const profile = await getDocumentByType<AgentProfile>(repo, 'agent_profile');
      const updated = await updateDocument(repo, profile!.id, { name: 'Updated' });
      expect(updated.id).toBe(profile!.id);
      expect(updated.documentType).toBe('agent_profile');
      expect(updated.createdAt).toBe(profile!.createdAt);
    });

    it('throws DocumentNotFoundError for non-existent ID', async () => {
      const badId = '01942e8f-8e3a-7000-8000-999999999999' as UUIDv7;
      await expect(updateDocument(repo, badId, { name: 'Nope' })).rejects.toThrow(
        DocumentNotFoundError,
      );
    });
  });
});
