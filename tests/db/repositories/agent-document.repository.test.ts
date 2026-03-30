import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieAgentDocumentRepository } from '@/lib/db/repositories/agent-document.repository';
import type { AgentProfile, SoulDefinition, IsoDateString } from '@/types';

describe('DexieAgentDocumentRepository', () => {
  let db: AppDatabase;
  let repo: DexieAgentDocumentRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieAgentDocumentRepository(db.agentDocuments);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const profile: AgentProfile = {
    id: makeId(1),
    documentType: 'agent_profile',
    name: 'Loop',
    avatarUrl: null,
    bio: 'An agent',
    displayPreferences: null,
    version: 1,
    createdAt: ts,
    updatedAt: ts,
  };

  const soul: SoulDefinition = {
    id: makeId(2),
    documentType: 'soul_definition',
    principles: ['honesty'],
    values: ['clarity'],
    ethicalBoundaries: ['no harm'],
    toneGuidelines: ['professional'],
    personalityConstraints: [],
    version: 1,
    createdAt: ts,
    updatedAt: ts,
  };

  it('puts and gets an agent document', async () => {
    await repo.put(profile);
    const result = await repo.get(profile.id);
    expect(result).toBeDefined();
    expect(result!.id).toBe(profile.id);
    expect((result as AgentProfile).name).toBe('Loop');
  });

  it('returns undefined for non-existent id', async () => {
    const result = await repo.get(makeId(999));
    expect(result).toBeUndefined();
  });

  it('getAll returns all documents', async () => {
    await repo.bulkPut([profile, soul]);
    const all = await repo.getAll();
    expect(all).toHaveLength(2);
  });

  it('getByDocumentType filters correctly', async () => {
    await repo.bulkPut([profile, soul]);
    const profiles = await repo.getByDocumentType('agent_profile');
    expect(profiles).toHaveLength(1);
    expect(profiles[0].documentType).toBe('agent_profile');
  });

  it('delete removes a document', async () => {
    await repo.put(profile);
    await repo.delete(profile.id);
    const result = await repo.get(profile.id);
    expect(result).toBeUndefined();
  });

  it('count returns the number of documents', async () => {
    await repo.bulkPut([profile, soul]);
    expect(await repo.count()).toBe(2);
  });

  it('put updates an existing document', async () => {
    await repo.put(profile);
    const updated = { ...profile, name: 'Updated', updatedAt: '2025-02-01T00:00:00.000Z' as IsoDateString, version: 2 };
    await repo.put(updated);
    const result = await repo.get(profile.id) as AgentProfile;
    expect(result.name).toBe('Updated');
    expect(result.version).toBe(2);
  });

  it('clear removes all documents', async () => {
    await repo.bulkPut([profile, soul]);
    await repo.clear();
    expect(await repo.count()).toBe(0);
  });
});
