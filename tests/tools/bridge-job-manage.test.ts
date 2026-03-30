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
import { createBridgeJobManageHandler } from '@/lib/tools/handlers/runtime/bridge-job-manage';
import type { ToolHandler, ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';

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

describe('bridge_job_manage tool handler', () => {
  let db: AppDatabase;
  let bridgeJobRepo: DexieBridgeJobRefRepository;
  let service: WorkspaceRunLifecycleService;
  let handler: ToolHandler;

  beforeEach(() => {
    idCounter = 100;
    db = new AppDatabase(uniqueDbName());
    const runRepo = new DexieWorkspaceRunRepository(db.workspaceRuns);
    const checkpointRepo = new DexieWorkspaceRunCheckpointRepository(db.workspaceRunCheckpoints);
    const eventRepo = new DexieWorkspaceRunEventRepository(db.workspaceRunEvents);
    const inputRepo = new DexieUserInputRequestRepository(db.userInputRequests);
    bridgeJobRepo = new DexieBridgeJobRefRepository(db.bridgeJobRefs);
    service = createWorkspaceRunLifecycleService({
      runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo,
      generateId: nextId, now: () => ts,
    });
    handler = createBridgeJobManageHandler({ bridgeJobRepo });
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('list returns bridge jobs for a run', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    await service.trackBridgeJob(run.id, {
      bridgeRunId: 'bridge-run-1',
      kind: 'command',
      requestId: 'req-1',
      command: 'npm test',
    });

    const result = await handler.execute({ action: 'list', runId: run.id }, ctx) as { success: boolean; jobs: unknown[] };
    expect(result.success).toBe(true);
    expect(result.jobs).toHaveLength(1);
  });

  it('get returns a single bridge job by ID', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    const ref = await service.trackBridgeJob(run.id, {
      bridgeRunId: 'bridge-run-1',
      kind: 'command',
      requestId: 'req-1',
      command: 'npm test',
    });

    const result = await handler.execute({ action: 'get', jobId: ref.id }, ctx) as { success: boolean; job: { id: string } };
    expect(result.success).toBe(true);
    expect(result.job.id).toBe(ref.id);
  });

  it('get returns error when job not found', async () => {
    const result = await handler.execute({ action: 'get', jobId: makeId(999) }, ctx) as { success: boolean; error: string };
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('list returns error without runId', async () => {
    const result = await handler.execute({ action: 'list' }, ctx) as { success: boolean; error: string };
    expect(result.success).toBe(false);
    expect(result.error).toContain('runId');
  });

  it('returns error for unknown action', async () => {
    const result = await handler.execute({ action: 'invalid' }, ctx) as { success: boolean; error: string };
    expect(result.success).toBe(false);
    expect(result.error).toContain('Unknown action');
  });
});
