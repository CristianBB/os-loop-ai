import type { ToolManifest, UUIDv7, WakeLockPreference } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import type { McpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { UnifiedPolicyEngine } from '@/lib/policy/types';
import type { EnvironmentStateStore } from '@/lib/runtime/environment-state';
import type {
  BridgeStatus,
  BridgeHealthResponse,
  BridgeCapabilityName,
  BridgeActivationState,
} from '@/lib/bridge/contracts';

export interface RuntimeGetCapabilitySnapshotDeps {
  environmentState: EnvironmentStateStore;
  toolRegistry: ToolRegistry;
  wakeLockManager: WakeLockManager;
  getWakeLockPreference: () => WakeLockPreference;
  mcpConnectionManager?: McpConnectionManager;
  policyEngine?: UnifiedPolicyEngine;
  getBridgeStatus?: () => BridgeStatus;
  getBridgeHealth?: () => BridgeHealthResponse | null;
  getBridgeCapabilities?: () => readonly BridgeCapabilityName[];
  getBridgeConnected?: () => boolean;
  getBridgePort?: () => number | null;
  getBridgeConfiguredByUser?: () => boolean;
  getBridgeAutoReconnectEnabled?: () => boolean;
  getBridgeActivationState?: () => BridgeActivationState;
}

export const RUNTIME_GET_CAPABILITY_SNAPSHOT_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-008000000001' as UUIDv7,
  name: 'runtime_get_capability_snapshot',
  description:
    'Get a comprehensive snapshot of all agent capabilities: connected MCP servers with their tools/resources/prompts, ' +
    'filesystem handles, wake lock status, scheduler tasks, registered tools, and policy constraints. ' +
    'Use skillScope to filter capabilities to what a specific skill can access.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      includeToolDetails: {
        type: 'boolean',
        description: 'Include full tool list with descriptions (default: false)',
      },
      includeSchedulerTasks: {
        type: 'boolean',
        description: 'Include active scheduled tasks (default: false)',
      },
      skillScope: {
        type: 'string',
        description: 'If set, filter capabilities to what this skill ID can access per policy',
      },
    },
    required: [],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      mcpServers: { type: 'array' },
      filesystemHandles: { type: 'array' },
      wakeLock: { type: 'object' },
      schedulerTasks: { type: 'array' },
      registeredToolCount: { type: 'number' },
      registeredToolNames: { type: 'array', items: { type: 'string' } },
      toolDetails: { type: 'array' },
      policyConstraints: { type: 'object' },
      bridge: { type: 'object' },
    },
    required: ['mcpServers', 'filesystemHandles', 'wakeLock', 'registeredToolCount'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createRuntimeGetCapabilitySnapshotHandler(
  deps: RuntimeGetCapabilitySnapshotDeps,
): ToolHandler {
  return {
    manifest: RUNTIME_GET_CAPABILITY_SNAPSHOT_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const includeToolDetails = args.includeToolDetails === true;
      const includeSchedulerTasks = args.includeSchedulerTasks === true;
      const skillScope = args.skillScope as string | undefined;

      const envState = deps.environmentState.getState();

      // --- MCP Servers ---
      const mcpServers: Array<{
        serverId: string;
        name: string;
        status: string;
        tools: Array<{ name: string; description: string }>;
        resources: Array<{ uri: string; name: string }>;
        prompts: Array<{ name: string; description: string }>;
      }> = [];

      for (const [serverId, server] of envState.mcpServers) {
        const caps = deps.mcpConnectionManager?.getCapabilities(serverId as UUIDv7);
        mcpServers.push({
          serverId,
          name: server.serverName,
          status: server.status,
          tools: caps?.tools.map(t => ({ name: t.name, description: t.description ?? '' })) ?? [],
          resources: caps?.resources.map(r => ({ uri: r.uri, name: r.name })) ?? [],
          prompts: caps?.prompts.map(p => ({ name: p.name, description: p.description ?? '' })) ?? [],
        });
      }

      // --- Filesystem Handles ---
      let filesystemHandles = [...envState.filesystemHandles.values()].map(h => ({
        handleId: h.handleId,
        name: h.name,
        kind: h.kind,
        grantedToSkillIds: h.grantedToSkillIds,
      }));

      // Skill-scoped filtering for filesystem handles
      if (skillScope) {
        filesystemHandles = filesystemHandles.filter(
          h => h.grantedToSkillIds.includes(skillScope as UUIDv7),
        );
      }

      // --- Wake Lock ---
      const wakeLock = {
        available: envState.wakeLock.available,
        active: envState.wakeLock.active,
        activeRunId: envState.wakeLock.activeRunId,
        preference: envState.wakeLock.preference,
      };

      // --- Registered Tools ---
      const tools = deps.toolRegistry.list();
      const registeredToolNames = tools.map(t => t.handler.manifest.name);

      // --- Policy Constraints ---
      const policyConstraints = {
        mcpNewServerRequiresApproval: false,
        filesystemWriteRequiresApproval: false,
        schedulerCreateRequiresApproval: false,
      };

      if (deps.policyEngine) {
        const mcpDecision = deps.policyEngine.evaluate('mcp.request_add_server', { userInitiated: false });
        policyConstraints.mcpNewServerRequiresApproval = mcpDecision.outcome !== 'allow';

        const fsDecision = deps.policyEngine.evaluate('filesystem.write', { userInitiated: false });
        policyConstraints.filesystemWriteRequiresApproval = fsDecision.outcome !== 'allow';

        const schedDecision = deps.policyEngine.evaluate('scheduler.create_task', { userInitiated: false });
        policyConstraints.schedulerCreateRequiresApproval = schedDecision.outcome !== 'allow';
      }

      // --- Bridge ---
      const bridgeActivationState = deps.getBridgeActivationState?.() ?? 'not_configured';
      const bridgeConfiguredByUser = deps.getBridgeConfiguredByUser?.() ?? false;
      const autoReconnectEnabled = deps.getBridgeAutoReconnectEnabled?.() ?? false;
      const bridgeConnected = deps.getBridgeConnected?.() ?? false;
      const bridge = {
        status: deps.getBridgeStatus?.() ?? 'unknown',
        connected: bridgeConnected,
        activationState: bridgeActivationState,
        version: deps.getBridgeHealth?.()?.bridgeVersion ?? null,
        platform: deps.getBridgeHealth?.()?.os?.platform ?? null,
        capabilities: [...(deps.getBridgeCapabilities?.() ?? [])],
        port: deps.getBridgePort?.() ?? null,
        bridgeConfiguredByUser,
        autoReconnectEnabled,
        willAutoReconnect:
          bridgeConfiguredByUser
          && autoReconnectEnabled
          && !bridgeConnected
          && bridgeActivationState !== 'manually_disconnected',
      };

      // --- Build response ---
      const result: Record<string, unknown> = {
        mcpServers,
        filesystemHandles,
        wakeLock,
        registeredToolCount: tools.length,
        registeredToolNames,
        policyConstraints,
        bridge,
      };

      if (includeToolDetails) {
        result.toolDetails = tools.map(t => ({
          name: t.handler.manifest.name,
          description: t.handler.manifest.description,
        }));
      }

      if (includeSchedulerTasks) {
        result.schedulerTasks = [...envState.schedulerTasks.values()].map(t => ({
          taskId: t.taskId,
          name: t.taskName,
          enabled: t.enabled,
          nextRunAt: t.nextRunAt,
        }));
      }

      return result;
    },
  };
}
