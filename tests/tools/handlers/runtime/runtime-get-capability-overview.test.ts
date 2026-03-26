import { describe, it, expect, vi } from 'vitest';
import {
  createRuntimeGetCapabilityOverviewHandler,
  RUNTIME_GET_CAPABILITY_OVERVIEW_MANIFEST,
} from '@/lib/tools/handlers/runtime/runtime-get-capability-overview';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000098' as UUIDv7,
  policySet: null,
};

describe('runtime_get_capability_overview tool', () => {
  it('has a valid manifest name', () => {
    expect(RUNTIME_GET_CAPABILITY_OVERVIEW_MANIFEST.name).toBe('runtime_get_capability_overview');
  });

  it('aggregates all capability data correctly', async () => {
    const handler = createRuntimeGetCapabilityOverviewHandler({
      toolRegistry: {
        list: vi.fn().mockReturnValue([
          { handler: { manifest: { name: 'test_tool' } } },
          { handler: { manifest: { name: 'another_tool' } } },
        ]),
      } as never,
      listMcpServers: vi.fn().mockReturnValue([
        { serverId: 'srv-1', name: 'GitHub', status: 'connected', toolCount: 5 },
      ]),
      wakeLockManager: {
        isActive: vi.fn().mockReturnValue(true),
        activeRunId: vi.fn().mockReturnValue('01942e8f-0000-7000-8000-000000000099' as UUIDv7),
      } as never,
      taskRepo: {
        getAll: vi.fn().mockResolvedValue([{ id: 't-1' }, { id: 't-2' }]),
      } as never,
      handleRepo: {
        getAll: vi.fn().mockResolvedValue([{ id: 'h-1' }]),
      } as never,
    });

    const result = (await handler.execute({}, context)) as Record<string, unknown>;

    expect(result.registeredToolCount).toBe(2);
    expect(result.registeredToolNames).toEqual(['test_tool', 'another_tool']);
    expect(result.mcpServers).toEqual([
      { serverId: 'srv-1', name: 'GitHub', status: 'connected', toolCount: 5 },
    ]);
    expect(result.wakeLock).toEqual({
      active: true,
      activeRunId: '01942e8f-0000-7000-8000-000000000099',
    });
    expect(result.filesystemHandleCount).toBe(1);
    expect(result.scheduledTaskCount).toBe(2);
  });
});
