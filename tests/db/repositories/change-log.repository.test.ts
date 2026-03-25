import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { AppDatabase } from '@/lib/db/database';
import { DexieAgentChangeLogRepository } from '@/lib/db/repositories/change-log.repository';
import { uniqueDbName, ts, ts2, makeId } from '../db-test-helpers';
import type { AgentChangeLog, UUIDv7 } from '@/types';

function makeChangeLog(id: UUIDv7, overrides: Partial<AgentChangeLog> = {}): AgentChangeLog {
  return {
    id,
    runId: makeId(1),
    documentType: 'user_model',
    documentId: makeId(10),
    initiatedBy: 'agent',
    previousSnapshot: { preferences: {} },
    newSnapshot: { preferences: { theme: 'dark' } },
    patch: { preferences: { theme: 'dark' } },
    previousVersion: 1,
    newVersion: 2,
    createdAt: ts,
    ...overrides,
  };
}

describe('DexieAgentChangeLogRepository', () => {
  let db: AppDatabase;
  let repo: DexieAgentChangeLogRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieAgentChangeLogRepository(db.agentChangeLogs);
  });

  it('put and get a change log entry', async () => {
    const entry = makeChangeLog(makeId(100));
    await repo.put(entry);
    const fetched = await repo.get(makeId(100));
    expect(fetched).toBeDefined();
    expect(fetched!.documentType).toBe('user_model');
  });

  it('getByDocumentId returns matching entries', async () => {
    const docId = makeId(10);
    await repo.put(makeChangeLog(makeId(101), { documentId: docId }));
    await repo.put(makeChangeLog(makeId(102), { documentId: makeId(20) }));
    const results = await repo.getByDocumentId(docId);
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe(makeId(101));
  });

  it('getByRunId returns matching entries', async () => {
    const runId = makeId(50);
    await repo.put(makeChangeLog(makeId(103), { runId }));
    await repo.put(makeChangeLog(makeId(104), { runId: makeId(51) }));
    const results = await repo.getByRunId(runId);
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe(makeId(103));
  });

  it('getByDocumentType filters correctly', async () => {
    await repo.put(makeChangeLog(makeId(105), { documentType: 'user_model' }));
    await repo.put(makeChangeLog(makeId(106), { documentType: 'agent_settings' }));
    const results = await repo.getByDocumentType('user_model');
    expect(results).toHaveLength(1);
    expect(results[0].documentType).toBe('user_model');
  });

  it('getLatestByDocumentId returns the most recent', async () => {
    const docId = makeId(10);
    await repo.put(makeChangeLog(makeId(107), { documentId: docId, createdAt: ts }));
    await repo.put(makeChangeLog(makeId(108), { documentId: docId, createdAt: ts2 }));
    const latest = await repo.getLatestByDocumentId(docId);
    expect(latest).toBeDefined();
    expect(latest!.id).toBe(makeId(108));
  });

  it('getLatestByDocumentId returns undefined for unknown document', async () => {
    const result = await repo.getLatestByDocumentId(makeId(999));
    expect(result).toBeUndefined();
  });
});
