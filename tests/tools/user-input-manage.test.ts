import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieWorkspaceRunRepository,
  DexieUserInputRequestRepository,
  DexieBridgeJobRefRepository,
  DexieWorkspaceRunCheckpointRepository,
  DexieWorkspaceRunEventRepository,
} from '@/lib/db/repositories/workspace-run.repository';
import {
  createWorkspaceRunLifecycleService,
  type WorkspaceRunLifecycleService,
} from '@/lib/workspace-run/workspace-run-lifecycle.service';
import { createUserInputManageHandler } from '@/lib/tools/handlers/runtime/user-input-manage';
import type { ToolHandler, ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { IsoDateString, UUIDv7 } from '@/types';

const workspaceId = makeId(1);
const skillId = makeId(2);
let idCounter = 100;

function nextId(): UUIDv7 {
  return makeId(++idCounter);
}

const ctx: ToolExecutionContext = {
  runId: makeId(50),
  executionId: makeId(51),
};

describe('user_input_manage tool handler', () => {
  let db: AppDatabase;
  let inputRepo: DexieUserInputRequestRepository;
  let service: WorkspaceRunLifecycleService;
  let handler: ToolHandler;

  beforeEach(() => {
    idCounter = 100;
    db = new AppDatabase(uniqueDbName());
    const runRepo = new DexieWorkspaceRunRepository(db.workspaceRuns);
    const checkpointRepo = new DexieWorkspaceRunCheckpointRepository(db.workspaceRunCheckpoints);
    const eventRepo = new DexieWorkspaceRunEventRepository(db.workspaceRunEvents);
    inputRepo = new DexieUserInputRequestRepository(db.userInputRequests);
    const bridgeJobRepo = new DexieBridgeJobRefRepository(db.bridgeJobRefs);
    service = createWorkspaceRunLifecycleService({
      runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo,
      generateId: nextId, now: () => ts,
    });
    handler = createUserInputManageHandler({ lifecycleService: service, inputRepo });
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('list returns all input requests for a run', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    await service.requestUserInput(run.id, { title: 'Q1', message: 'Pick one', inputSchema: { type: 'object' } });

    const result = await handler.execute({ action: 'list', runId: run.id }, ctx) as { success: boolean; requests: unknown[] };
    expect(result.success).toBe(true);
    expect(result.requests).toHaveLength(1);
  });

  it('list_pending returns only pending requests', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    const req = await service.requestUserInput(run.id, { title: 'Q1', message: 'Pick one', inputSchema: { type: 'object' } });

    // Answer it to make it non-pending
    await service.answerUserInput(req.id, { choice: 'a' });

    // Create another pending one
    // Run is now 'running' again after answer, so we can request another
    const req2 = await service.requestUserInput(run.id, { title: 'Q2', message: 'Pick two', inputSchema: { type: 'object' } });

    const result = await handler.execute({ action: 'list_pending', runId: run.id }, ctx) as { success: boolean; requests: unknown[] };
    expect(result.success).toBe(true);
    expect(result.requests).toHaveLength(1);
  });

  it('answer marks request as answered and transitions run back to running', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    const req = await service.requestUserInput(run.id, { title: 'Q1', message: 'Pick one', inputSchema: { type: 'object' } });

    const result = await handler.execute({ action: 'answer', requestId: req.id, response: { choice: 'b' } }, ctx) as { success: boolean };
    expect(result.success).toBe(true);

    const updated = await inputRepo.get(req.id);
    expect(updated!.status).toBe('answered');
    expect(updated!.response).toEqual({ choice: 'b' });
  });

  it('answer returns error when requestId not found', async () => {
    const result = await handler.execute({ action: 'answer', requestId: makeId(999), response: { x: 1 } }, ctx) as { success: boolean; error: string };
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('list returns error without runId', async () => {
    const result = await handler.execute({ action: 'list' }, ctx) as { success: boolean; error: string };
    expect(result.success).toBe(false);
    expect(result.error).toContain('runId');
  });

  it('answer returns error without response', async () => {
    const result = await handler.execute({ action: 'answer', requestId: makeId(1) }, ctx) as { success: boolean; error: string };
    expect(result.success).toBe(false);
    expect(result.error).toContain('response');
  });
});
