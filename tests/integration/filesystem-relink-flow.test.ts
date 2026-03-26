import { describe, it, expect, beforeEach } from 'vitest';
import type {
  UUIDv7,
  IsoDateString,
  RuntimeEvent,
  FilesystemHandleRecord,
} from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createFilesystemStore } from '@/stores/filesystem-store';
import type { FilesystemStore } from '@/stores/filesystem-store';
import { InMemoryFilesystemHandleRepository } from '@/lib/db/repositories/in-memory/in-memory-filesystem-handle.repository';
import { createFilesystemRequestRelinkHandleHandler } from '@/lib/tools/handlers/runtime/filesystem-request-relink-handle';

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;
const tsGen = () => '2026-03-26T00:00:00.000Z' as IsoDateString;

describe('Filesystem Relink Flow Integration', () => {
  let eventBus: RuntimeEventBus;
  let handleRepo: InMemoryFilesystemHandleRepository;
  let store: FilesystemStore;
  let events: RuntimeEvent[];

  const handleId = 'handle-project-dir' as UUIDv7;
  const skillId = 'skill-file-manager' as UUIDv7;

  const testHandle: FilesystemHandleRecord = {
    id: handleId,
    kind: 'directory',
    name: 'project-folder',
    handle: {} as FileSystemDirectoryHandle,
    grantedToSkillIds: [skillId],
    createdAt: '2026-03-25T00:00:00.000Z' as IsoDateString,
  };

  beforeEach(async () => {
    counter = 0;
    events = [];

    handleRepo = new InMemoryFilesystemHandleRepository();
    await handleRepo.put(testHandle);

    eventBus = createRuntimeEventBus({ idGen, tsGen });
    eventBus.subscribeAll((e) => events.push(e));

    // Create store without queryPermission → all statuses will be 'unknown'
    store = createFilesystemStore({ handleRepo, eventBus });
  });

  it('handle loads with unknown permission when no queryPermission provided', async () => {
    await store.getState().loadHandles();

    const state = store.getState();
    expect(state.handles).toHaveLength(1);
    expect(state.handles[0]!.id).toBe(handleId);
    expect(state.handles[0]!.name).toBe('project-folder');
    expect(state.handlePermissionStatuses[handleId]).toBe('unknown');
  });

  it('relink tool emits filesystem.permission_required event with correct handle ID', async () => {
    const handler = createFilesystemRequestRelinkHandleHandler({
      handleRepo,
      eventBus,
      idGen,
      tsGen,
    });

    const result = await handler.execute(
      { handleId, skillId },
      { runId: 'run-relink' as UUIDv7, executionId: 'exec-1' as UUIDv7, policySet: null },
    );

    expect(result).toEqual({ requested: true });

    // Verify the event was emitted
    const relinkEvent = events.find((e) => e.type === 'filesystem.permission_required');
    expect(relinkEvent).toBeDefined();
    expect(relinkEvent!.payload).toEqual(
      expect.objectContaining({
        handleId,
        handleName: 'project-folder',
        skillId,
        mode: 'readwrite',
      }),
    );
  });

  it('relink tool returns error for non-existent handle', async () => {
    const handler = createFilesystemRequestRelinkHandleHandler({
      handleRepo,
      eventBus,
      idGen,
      tsGen,
    });

    const result = await handler.execute(
      { handleId: 'nonexistent' as UUIDv7, skillId },
      { runId: 'run-missing' as UUIDv7, executionId: 'exec-2' as UUIDv7, policySet: null },
    );

    expect(result).toEqual({
      requested: false,
      error: 'Handle not found: nonexistent',
    });

    // No event should be emitted for missing handles
    const relinkEvents = events.filter((e) => e.type === 'filesystem.permission_required');
    expect(relinkEvents).toHaveLength(0);
  });

  it('revoking a handle removes it from store and repo', async () => {
    await store.getState().loadHandles();
    expect(store.getState().handles).toHaveLength(1);

    await store.getState().revokeHandle(handleId);

    expect(store.getState().handles).toHaveLength(0);
    expect(store.getState().handlePermissionStatuses[handleId]).toBeUndefined();

    // Verify repo is updated
    const repoHandle = await handleRepo.get(handleId);
    expect(repoHandle).toBeUndefined();
  });
});
