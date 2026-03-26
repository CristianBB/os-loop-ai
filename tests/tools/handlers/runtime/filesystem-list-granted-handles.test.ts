import { describe, it, expect, vi } from 'vitest';
import {
  createFilesystemListGrantedHandlesHandler,
  FILESYSTEM_LIST_GRANTED_HANDLES_MANIFEST,
} from '@/lib/tools/handlers/runtime/filesystem-list-granted-handles';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000098' as UUIDv7,
  policySet: null,
};

describe('filesystem_list_granted_handles tool', () => {
  it('has a valid manifest name', () => {
    expect(FILESYSTEM_LIST_GRANTED_HANDLES_MANIFEST.name).toBe('filesystem_list_granted_handles');
  });

  it('returns all handles across skills', async () => {
    const handler = createFilesystemListGrantedHandlesHandler({
      handleRepo: {
        getAll: vi.fn().mockResolvedValue([
          {
            id: 'h-1' as UUIDv7,
            kind: 'file',
            name: 'notes.txt',
            grantedToSkillIds: ['skill-a', 'skill-b'],
          },
          {
            id: 'h-2' as UUIDv7,
            kind: 'directory',
            name: 'project',
            grantedToSkillIds: ['skill-a'],
          },
        ]),
      } as never,
    });

    const result = (await handler.execute({}, context)) as { handles: unknown[] };

    expect(result.handles).toHaveLength(2);
    expect(result.handles).toEqual([
      {
        id: 'h-1',
        kind: 'file',
        name: 'notes.txt',
        grantedToSkillIds: ['skill-a', 'skill-b'],
      },
      {
        id: 'h-2',
        kind: 'directory',
        name: 'project',
        grantedToSkillIds: ['skill-a'],
      },
    ]);
  });

  it('returns empty array when no handles', async () => {
    const handler = createFilesystemListGrantedHandlesHandler({
      handleRepo: {
        getAll: vi.fn().mockResolvedValue([]),
      } as never,
    });

    const result = (await handler.execute({}, context)) as { handles: unknown[] };

    expect(result.handles).toEqual([]);
  });
});
