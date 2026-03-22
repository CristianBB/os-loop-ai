import type { ToolManifest, ToolExecutionRequest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '@/lib/tools/tool-handler';

let idCounter = 0;

export function makeToolId(): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function resetToolIdCounter(): void {
  idCounter = 0;
}

export function makeToolManifest(overrides: Partial<ToolManifest> = {}): ToolManifest {
  return {
    id: makeToolId(),
    name: 'test_tool',
    description: 'A test tool for unit testing.',
    version: '1.0.0',
    inputSchema: { type: 'object', properties: {}, required: [] },
    outputSchema: {
      type: 'object',
      properties: { ok: { type: 'boolean' } },
      required: ['ok'],
    },
    permissions: [],
    requiredBindings: [],
    networkRequirements: [],
    ...overrides,
  };
}

export function makeToolExecutionRequest(
  overrides: Partial<ToolExecutionRequest> = {},
): ToolExecutionRequest {
  return {
    executionId: makeToolId(),
    runId: makeToolId(),
    toolId: 'test_tool',
    args: {},
    ...overrides,
  };
}

export function makeStubToolHandler(
  manifest?: ToolManifest,
  result: unknown = { ok: true },
): ToolHandler {
  const m = manifest ?? makeToolManifest();
  return {
    manifest: m,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      return result;
    },
  };
}

export function makeFailingToolHandler(
  manifest?: ToolManifest,
  error = 'Tool execution failed',
): ToolHandler {
  const m = manifest ?? makeToolManifest();
  return {
    manifest: m,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      throw new Error(error);
    },
  };
}
