import { describe, it, expect, beforeEach } from 'vitest';
import type { SelfModifyDocumentDecision, UUIDv7, RuntimeEvent, RuntimeEventType, RuntimeEventOf } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  StubAgentDocumentRepository,
  StubAgentChangeLogRepository,
  makeUserModel,
  makeAgentSettings,
  makeBootDefinition,
  makeSequentialIdGen,
  makeTimestampGen,
} from './runtime-test-helpers';
import { applySelfModification } from '@/lib/runtime/self-modification-service';
import type { SelfModificationServiceDeps } from '@/lib/runtime/self-modification-service';

function createStubEventBus(): RuntimeEventBus & { emitted: RuntimeEvent[] } {
  const emitted: RuntimeEvent[] = [];
  return {
    emitted,
    subscribe: () => () => {},
    subscribeAll: () => () => {},
    emit: <T extends RuntimeEventType>(event: RuntimeEventOf<T>) => { emitted.push(event as RuntimeEvent); },
  };
}

describe('SelfModificationService', () => {
  let agentDocumentRepo: StubAgentDocumentRepository;
  let changeLogRepo: StubAgentChangeLogRepository;
  let eventBus: ReturnType<typeof createStubEventBus>;
  let deps: SelfModificationServiceDeps;
  const runId = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;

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

  it('successfully applies a valid patch to user_model', async () => {
    const userModel = makeUserModel();
    await agentDocumentRepo.put(userModel);

    const decision: SelfModifyDocumentDecision = {
      type: 'self_modify_document',
      documentType: 'user_model',
      patch: { preferences: { theme: 'dark' } },
    };

    const result = await applySelfModification(deps, decision, runId);
    expect(result.success).toBe(true);
    expect(result.newVersion).toBe(2);

    // Verify document was updated
    const docs = await agentDocumentRepo.getByDocumentType('user_model');
    expect(docs[0].version).toBe(2);
  });

  it('persists an AgentChangeLog entry with correct snapshots', async () => {
    const userModel = makeUserModel();
    await agentDocumentRepo.put(userModel);

    const decision: SelfModifyDocumentDecision = {
      type: 'self_modify_document',
      documentType: 'user_model',
      patch: { preferences: { theme: 'dark' } },
    };

    const result = await applySelfModification(deps, decision, runId);
    expect(result.changeLogId).toBeDefined();

    const logs = await changeLogRepo.getAll();
    expect(logs).toHaveLength(1);
    expect(logs[0].documentType).toBe('user_model');
    expect(logs[0].previousVersion).toBe(1);
    expect(logs[0].newVersion).toBe(2);
    expect(logs[0].patch).toEqual({ preferences: { theme: 'dark' } });
    expect(logs[0].initiatedBy).toBe('agent');
    expect(logs[0].runId).toBe(runId);
  });

  it('rejects a patch that targets forbidden fields', async () => {
    const settings = makeAgentSettings();
    await agentDocumentRepo.put(settings);

    const decision: SelfModifyDocumentDecision = {
      type: 'self_modify_document',
      documentType: 'agent_settings',
      patch: { syncPreferences: { enabled: true } },
    };

    const result = await applySelfModification(deps, decision, runId);
    expect(result.success).toBe(false);
    expect(result.error).toContain('forbidden');

    // Verify no change log was created
    const logs = await changeLogRepo.getAll();
    expect(logs).toHaveLength(0);
  });

  it('rejects a patch on a fully locked document type', async () => {
    const bootDef = makeBootDefinition();
    await agentDocumentRepo.put(bootDef);

    const decision: SelfModifyDocumentDecision = {
      type: 'self_modify_document',
      documentType: 'boot_definition',
      patch: { systemPromptPreamble: 'hacked' },
    };

    const result = await applySelfModification(deps, decision, runId);
    expect(result.success).toBe(false);
  });

  it('emits document.changed event on success', async () => {
    const userModel = makeUserModel();
    await agentDocumentRepo.put(userModel);

    const decision: SelfModifyDocumentDecision = {
      type: 'self_modify_document',
      documentType: 'user_model',
      patch: { preferences: { theme: 'dark' } },
    };

    await applySelfModification(deps, decision, runId);

    const docChangedEvents = eventBus.emitted.filter(e => e.type === 'document.changed');
    expect(docChangedEvents).toHaveLength(1);
    expect(docChangedEvents[0].payload).toMatchObject({
      documentType: 'user_model',
      initiatedBy: 'agent',
    });
  });

  it('increments document version', async () => {
    const userModel = makeUserModel({ version: 3 });
    await agentDocumentRepo.put(userModel);

    const decision: SelfModifyDocumentDecision = {
      type: 'self_modify_document',
      documentType: 'user_model',
      patch: { context: { role: 'admin' } },
    };

    const result = await applySelfModification(deps, decision, runId);
    expect(result.newVersion).toBe(4);
  });

  it('returns error if document does not exist', async () => {
    const decision: SelfModifyDocumentDecision = {
      type: 'self_modify_document',
      documentType: 'user_model',
      patch: { preferences: {} },
    };

    const result = await applySelfModification(deps, decision, runId);
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });
});
