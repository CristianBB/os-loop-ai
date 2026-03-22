import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, RuntimeEvent, UserModel, RuntimeEventType, RuntimeEventOf } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  StubAgentDocumentRepository,
  StubAgentChangeLogRepository,
  makeUserModel,
  makeAgentChangeLog,
  makeSequentialIdGen,
  makeTimestampGen,
} from './runtime-test-helpers';
import { rollbackDocument } from '@/lib/runtime/rollback-service';
import type { RollbackServiceDeps } from '@/lib/runtime/rollback-service';

function createStubEventBus(): RuntimeEventBus & { emitted: RuntimeEvent[] } {
  const emitted: RuntimeEvent[] = [];
  return {
    emitted,
    subscribe: () => () => {},
    subscribeAll: () => () => {},
    emit: <T extends RuntimeEventType>(event: RuntimeEventOf<T>) => { emitted.push(event as RuntimeEvent); },
  };
}

describe('RollbackService', () => {
  let agentDocumentRepo: StubAgentDocumentRepository;
  let changeLogRepo: StubAgentChangeLogRepository;
  let eventBus: ReturnType<typeof createStubEventBus>;
  let deps: RollbackServiceDeps;

  beforeEach(() => {
    agentDocumentRepo = new StubAgentDocumentRepository();
    changeLogRepo = new StubAgentChangeLogRepository();
    eventBus = createStubEventBus();
    deps = {
      agentDocumentRepo,
      changeLogRepo,
      eventBus,
      idGen: makeSequentialIdGen(),
      tsGen: makeTimestampGen(),
    };
  });

  it('restores previousSnapshot from the latest change log entry', async () => {
    const docId = '01942e8f-8e3a-7000-8000-000000000013' as UUIDv7;
    // Current state (after modification)
    const currentDoc = makeUserModel({
      id: docId,
      preferences: { language: 'en', theme: 'dark' },
      version: 2,
    });
    await agentDocumentRepo.put(currentDoc);

    // Change log entry
    const changeLog = makeAgentChangeLog({
      documentId: docId,
      previousSnapshot: {
        id: docId,
        documentType: 'user_model',
        preferences: { language: 'en' },
        context: { role: 'developer' },
        communicationPatterns: ['concise'],
        expertiseAreas: ['programming'],
        version: 1,
        createdAt: '2025-01-15T10:30:00.000Z',
        updatedAt: '2025-01-15T10:30:00.000Z',
      },
      previousVersion: 1,
      newVersion: 2,
    });
    await changeLogRepo.put(changeLog);

    const result = await rollbackDocument(deps, docId);
    expect(result.success).toBe(true);
    expect(result.restoredVersion).toBeDefined();

    // Verify the document was restored
    const restored = await agentDocumentRepo.get(docId);
    expect(restored).toBeDefined();
    expect((restored as UserModel).preferences).toEqual({ language: 'en' });
  });

  it('persists a rollback change log entry for audit', async () => {
    const docId = '01942e8f-8e3a-7000-8000-000000000013' as UUIDv7;
    const currentDoc = makeUserModel({ id: docId, version: 2 });
    await agentDocumentRepo.put(currentDoc);

    const changeLog = makeAgentChangeLog({
      documentId: docId,
      previousSnapshot: { ...currentDoc, version: 1 } as unknown as Record<string, unknown>,
      previousVersion: 1,
      newVersion: 2,
    });
    await changeLogRepo.put(changeLog);

    await rollbackDocument(deps, docId);

    const logs = await changeLogRepo.getAll();
    // Original change log + rollback change log
    expect(logs).toHaveLength(2);
    const rollbackLog = logs.find(l => l.initiatedBy === 'user');
    expect(rollbackLog).toBeDefined();
  });

  it('emits document.rolledback event', async () => {
    const docId = '01942e8f-8e3a-7000-8000-000000000013' as UUIDv7;
    const currentDoc = makeUserModel({ id: docId, version: 2 });
    await agentDocumentRepo.put(currentDoc);

    const changeLog = makeAgentChangeLog({
      documentId: docId,
      previousSnapshot: { ...currentDoc, version: 1 } as unknown as Record<string, unknown>,
      previousVersion: 1,
      newVersion: 2,
    });
    await changeLogRepo.put(changeLog);

    await rollbackDocument(deps, docId);

    const events = eventBus.emitted.filter(e => e.type === 'document.rolledback');
    expect(events).toHaveLength(1);
    expect(events[0].payload).toMatchObject({
      documentType: 'user_model',
      documentId: docId,
    });
  });

  it('returns error if no change log entry exists', async () => {
    const docId = '01942e8f-8e3a-7000-8000-000000000099' as UUIDv7;
    const currentDoc = makeUserModel({ id: docId });
    await agentDocumentRepo.put(currentDoc);

    const result = await rollbackDocument(deps, docId);
    expect(result.success).toBe(false);
    expect(result.error).toContain('No change log');
  });

  it('returns error if document does not exist', async () => {
    const docId = '01942e8f-8e3a-7000-8000-000000000099' as UUIDv7;
    const changeLog = makeAgentChangeLog({ documentId: docId });
    await changeLogRepo.put(changeLog);

    const result = await rollbackDocument(deps, docId);
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });
});
