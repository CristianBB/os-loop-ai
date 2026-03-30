import { describe, it, expect } from 'vitest';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';

describe('workspace context', () => {
  it('ToolExecutionContext accepts workspaceId', () => {
    const context: ToolExecutionContext = {
      runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
      executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
      workspaceId: '01942e8f-8e3a-7000-8000-000000000003' as UUIDv7,
    };
    expect(context.workspaceId).toBe('01942e8f-8e3a-7000-8000-000000000003');
  });

  it('ToolExecutionContext accepts null workspaceId', () => {
    const context: ToolExecutionContext = {
      runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
      executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
      workspaceId: null,
    };
    expect(context.workspaceId).toBeNull();
  });

  it('ToolExecutionContext works without workspaceId (backward compatible)', () => {
    const context: ToolExecutionContext = {
      runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
      executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
    };
    expect(context.workspaceId).toBeUndefined();
  });
});
