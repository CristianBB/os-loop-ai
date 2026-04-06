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
import { createRunManageHandler } from '@/lib/tools/handlers/runtime/run-manage';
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

describe('run_manage tool handler', () => {
  let db: AppDatabase;
  let runRepo: DexieWorkspaceRunRepository;
  let service: WorkspaceRunLifecycleService;
  let handler: ToolHandler;

  beforeEach(() => {
    idCounter = 100;
    db = new AppDatabase(uniqueDbName());
    runRepo = new DexieWorkspaceRunRepository(db.workspaceRuns);
    const checkpointRepo = new DexieWorkspaceRunCheckpointRepository(db.workspaceRunCheckpoints);
    const eventRepo = new DexieWorkspaceRunEventRepository(db.workspaceRunEvents);
    const inputRepo = new DexieUserInputRequestRepository(db.userInputRequests);
    const bridgeJobRepo = new DexieBridgeJobRefRepository(db.bridgeJobRefs);
    service = createWorkspaceRunLifecycleService({
      runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo,
      generateId: nextId, now: () => ts,
    });
    handler = createRunManageHandler({ lifecycleService: service, runRepo });
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('list_by_workspace returns runs for a given workspace', async () => {
    await service.startRun(workspaceId, skillId);
    const result = await handler.execute({ action: 'list_by_workspace', workspaceId }, ctx) as { success: boolean; runs: unknown[] };
    expect(result.success).toBe(true);
    expect(result.runs).toHaveLength(1);
  });

  it('list_by_workspace returns error without workspaceId', async () => {
    const result = await handler.execute({ action: 'list_by_workspace' }, ctx) as { success: boolean; error: string };
    expect(result.success).toBe(false);
    expect(result.error).toContain('workspaceId');
  });

  it('get returns a single run by ID', async () => {
    const run = await service.startRun(workspaceId, skillId);
    const result = await handler.execute({ action: 'get', runId: run.id }, ctx) as { success: boolean; run: { id: string } };
    expect(result.success).toBe(true);
    expect(result.run.id).toBe(run.id);
  });

  it('get returns error when run not found', async () => {
    const result = await handler.execute({ action: 'get', runId: makeId(999) }, ctx) as { success: boolean; error: string };
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('pause transitions a running run to paused', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    const result = await handler.execute({ action: 'pause', runId: run.id }, ctx) as { success: boolean; run: { status: string } };
    expect(result.success).toBe(true);
    expect(result.run.status).toBe('paused');
  });

  it('resume transitions a paused run to running', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    await service.transitionTo(run.id, 'paused');
    const result = await handler.execute({ action: 'resume', runId: run.id }, ctx) as { success: boolean; run: { status: string } };
    expect(result.success).toBe(true);
    expect(result.run.status).toBe('running');
  });

  it('cancel marks a run as cancelled', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    const result = await handler.execute({ action: 'cancel', runId: run.id }, ctx) as { success: boolean; run: { status: string } };
    expect(result.success).toBe(true);
    expect(result.run.status).toBe('cancelled');
  });

  it('retry transitions a recovering run to running', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    await service.markRecoverable(run.id, { dirty: false });
    const result = await handler.execute({ action: 'retry', runId: run.id }, ctx) as { success: boolean; run: { status: string } };
    expect(result.success).toBe(true);
    expect(result.run.status).toBe('running');
  });

  it('retry returns error for completed runs', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    await service.markCompleted(run.id);
    const result = await handler.execute({ action: 'retry', runId: run.id }, ctx) as { success: boolean; error: string };
    expect(result.success).toBe(false);
    expect(result.error).toContain('completed');
  });

  it('retry succeeds for failed runs by starting a fresh run', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    await service.markFailed(run.id, 'something broke');
    const result = await handler.execute({ action: 'retry', runId: run.id }, ctx) as { success: boolean; run: { status: string } };
    expect(result.success).toBe(true);
    expect(result.run.status).toBe('queued');
  });

  it('returns error for unknown action', async () => {
    const result = await handler.execute({ action: 'invalid' }, ctx) as { success: boolean; error: string };
    expect(result.success).toBe(false);
    expect(result.error).toContain('Unknown action');
  });
});
