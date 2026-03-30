import { describe, it, expect, vi } from 'vitest';
import {
  createFilesystemRequestRelinkHandleHandler,
  FILESYSTEM_REQUEST_RELINK_HANDLE_MANIFEST,
} from '@/lib/tools/handlers/runtime/filesystem-request-relink-handle';
import type { UUIDv7, IsoDateString } from '@/types';

const context = {
  runId: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000098' as UUIDv7,
  policySet: null,
};

function createDeps(handleExists: boolean) {
  return {
    handleRepo: {
      get: vi.fn().mockResolvedValue(
        handleExists
          ? { id: 'h-1' as UUIDv7, kind: 'file', name: 'data.csv', grantedToSkillIds: [] }
          : null,
      ),
    } as never,
    eventBus: {
      subscribe: vi.fn(),
      subscribeAll: vi.fn(),
      emit: vi.fn(),
    },
    idGen: () => '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
    tsGen: () => '2025-03-01T00:00:00.000Z' as IsoDateString,
  };
}

describe('filesystem_request_relink_handle tool', () => {
  it('has a valid manifest name', () => {
    expect(FILESYSTEM_REQUEST_RELINK_HANDLE_MANIFEST.name).toBe(
      'filesystem_request_relink_handle',
    );
  });

  it('emits filesystem.permission_required event when handle exists', async () => {
    const deps = createDeps(true);
    const handler = createFilesystemRequestRelinkHandleHandler(deps);

    const result = (await handler.execute(
      { handleId: 'h-1', skillId: 'skill-x' },
      context,
    )) as { requested: boolean };

    expect(result.requested).toBe(true);
    expect(deps.eventBus.emit).toHaveBeenCalledOnce();
    expect(deps.eventBus.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'filesystem.permission_required',
        runId: context.runId,
        payload: {
          handleId: 'h-1',
          handleName: 'data.csv',
          skillId: 'skill-x',
          mode: 'readwrite',
        },
      }),
    );
  });

  it('returns error when handle not found', async () => {
    const deps = createDeps(false);
    const handler = createFilesystemRequestRelinkHandleHandler(deps);

    const result = (await handler.execute(
      { handleId: 'missing', skillId: 'skill-x' },
      context,
    )) as { requested: boolean; error: string };

    expect(result.requested).toBe(false);
    expect(result.error).toContain('missing');
    expect(deps.eventBus.emit).not.toHaveBeenCalled();
  });
});
