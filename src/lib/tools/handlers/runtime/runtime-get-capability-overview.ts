import type { ToolManifest, UUIDv7, McpServerConnectionStatus } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import type { FilesystemHandleRepository } from '@/lib/db/repositories/interfaces';
import type { ScheduledTaskRepository } from '@/lib/db/repositories/interfaces';

export interface McpServerSummary {
  serverId: string;
  name: string;
  status: McpServerConnectionStatus;
  toolCount: number;
}

export interface RuntimeGetCapabilityOverviewDeps {
  toolRegistry: ToolRegistry;
  listMcpServers: () => McpServerSummary[];
  wakeLockManager: WakeLockManager;
  taskRepo: ScheduledTaskRepository;
  handleRepo: FilesystemHandleRepository;
}

export const RUNTIME_GET_CAPABILITY_OVERVIEW_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-008000000002' as UUIDv7,
  name: 'runtime_get_capability_overview',
  description:
    'Get a unified overview of all agent capabilities: registered tools, connected MCP servers, filesystem handles, wake lock status, and scheduled tasks.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      registeredToolCount: { type: 'number' },
      registeredToolNames: { type: 'array', items: { type: 'string' } },
      mcpServers: { type: 'array' },
      wakeLock: { type: 'object' },
      filesystemHandleCount: { type: 'number' },
      scheduledTaskCount: { type: 'number' },
    },
    required: ['registeredToolCount'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createRuntimeGetCapabilityOverviewHandler(
  deps: RuntimeGetCapabilityOverviewDeps,
): ToolHandler {
  return {
    manifest: RUNTIME_GET_CAPABILITY_OVERVIEW_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const tools = deps.toolRegistry.list();
      const mcpServers = deps.listMcpServers();
      const handles = await deps.handleRepo.getAll();
      const tasks = await deps.taskRepo.getAll();

      return {
        registeredToolCount: tools.length,
        registeredToolNames: tools.map((t) => t.handler.manifest.name),
        mcpServers: mcpServers.map((s) => ({
          serverId: s.serverId,
          name: s.name,
          status: s.status,
          toolCount: s.toolCount,
        })),
        wakeLock: {
          active: deps.wakeLockManager.isActive(),
          activeRunId: deps.wakeLockManager.activeRunId(),
        },
        filesystemHandleCount: handles.length,
        scheduledTaskCount: tasks.length,
      };
    },
  };
}
