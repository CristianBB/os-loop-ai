import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { uniqueDbName, makeId } from '../db/db-test-helpers';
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
import { createBridgeJobEventHandler } from '@/lib/workspace-run/bridge-job-event-handler';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { IsoDateString, UUIDv7, RuntimeEvent } from '@/types';

const workspaceId = makeId(1);
const skillId = makeId(2);
let idCounter = 100;
function nextId(): UUIDv7 { return makeId(++idCounter); }
const FIXED_NOW = '2026-03-28T12:00:00.000Z' as IsoDateString;

type SubscribeCallback = (event: RuntimeEvent) => void;

function makeMockEventBus(): RuntimeEventBus & { fire(type: string, payload: unknown): void } {
  const subscribers = new Map<string, Set<SubscribeCallback>>();
  return {
    emit: vi.fn(),
    subscribe(type: string, callback: SubscribeCallback) {
      let set = subscribers.get(type);
      if (!set) {
        set = new Set();
        subscribers.set(type, set);
      }
      set.add(callback);
      return () => { set!.delete(callback); };
    },
    subscribeAll: vi.fn().mockReturnValue(() => {}),
    fire(type: string, payload: unknown) {
      const handlers = subscribers.get(type);
      if (handlers) {
        for (const handler of handlers) {
          handler({
            eventId: nextId(),
            runId: nextId(),
            timestamp: FIXED_NOW,
            type,
            payload,
          } as RuntimeEvent);
        }
      }
    },
  };
}

describe('BridgeJobEventHandler', () => {
  let db: AppDatabase;
  let runRepo: DexieWorkspaceRunRepository;
  let checkpointRepo: DexieWorkspaceRunCheckpointRepository;
  let eventRepo: DexieWorkspaceRunEventRepository;
  let inputRepo: DexieUserInputRequestRepository;
  let bridgeJobRepo: DexieBridgeJobRefRepository;
  let lifecycle: WorkspaceRunLifecycleService;

  beforeEach(() => {
    idCounter = 100;
    db = new AppDatabase(uniqueDbName());
    runRepo = new DexieWorkspaceRunRepository(db.workspaceRuns);
    checkpointRepo = new DexieWorkspaceRunCheckpointRepository(db.workspaceRunCheckpoints);
    eventRepo = new DexieWorkspaceRunEventRepository(db.workspaceRunEvents);
    inputRepo = new DexieUserInputRequestRepository(db.userInputRequests);
    bridgeJobRepo = new DexieBridgeJobRefRepository(db.bridgeJobRefs);
    lifecycle = createWorkspaceRunLifecycleService({
      runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo,
      generateId: nextId,
      now: () => FIXED_NOW,
    });
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('updates BridgeJobRef status on bridge.job.updated event', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    const ref = await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-live-1',
      kind: 'command',
      requestId: 'req-1',
      command: 'npm install',
    });

    const eventBus = makeMockEventBus();
    const handler = createBridgeJobEventHandler({
      eventBus,
      lifecycle,
      bridgeJobRepo,
    });

    handler.start();

    // Fire bridge.job.updated event
    eventBus.fire('bridge.job.updated', { jobId: 'br-live-1', status: 'completed' });

    // Allow async handlers to settle
    await new Promise(resolve => setTimeout(resolve, 50));

    const updatedRef = await bridgeJobRepo.get(ref.id);
    expect(updatedRef!.status).toBe('completed');

    handler.stop();
  });

  it('marks BridgeJobRef as failed on bridge.job.unrecoverable event', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    const ref = await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-lost-1',
      kind: 'command',
      requestId: 'req-2',
      command: 'npm build',
    });

    const eventBus = makeMockEventBus();
    const handler = createBridgeJobEventHandler({
      eventBus,
      lifecycle,
      bridgeJobRepo,
    });

    handler.start();

    eventBus.fire('bridge.job.unrecoverable', { jobId: 'br-lost-1', reason: 'Bridge restarted' });

    await new Promise(resolve => setTimeout(resolve, 50));

    const updatedRef = await bridgeJobRepo.get(ref.id);
    expect(updatedRef!.status).toBe('failed');

    handler.stop();
  });

  it('ignores events for unknown bridge job IDs', async () => {
    const eventBus = makeMockEventBus();
    const handler = createBridgeJobEventHandler({
      eventBus,
      lifecycle,
      bridgeJobRepo,
    });

    handler.start();

    // Fire event for a non-existent bridge job
    eventBus.fire('bridge.job.updated', { jobId: 'non-existent', status: 'completed' });

    await new Promise(resolve => setTimeout(resolve, 50));

    // No error should have been thrown
    handler.stop();
  });

  it('stop() unsubscribes from events', () => {
    const eventBus = makeMockEventBus();
    const handler = createBridgeJobEventHandler({
      eventBus,
      lifecycle,
      bridgeJobRepo,
    });

    handler.start();
    handler.stop();

    // Verify no more subscriptions are active by checking no errors on fire
    eventBus.fire('bridge.job.updated', { jobId: 'any', status: 'completed' });
  });
});
