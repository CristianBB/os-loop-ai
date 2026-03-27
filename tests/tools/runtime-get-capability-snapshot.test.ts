import { describe, it, expect } from 'vitest';
import type { UUIDv7, IsoDateString, McpServerConnectionStatus, WakeLockPreference } from '@/types';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import type { EnvironmentStateStore, EnvironmentState } from '@/lib/runtime/environment-state';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { McpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { UnifiedPolicyEngine, PolicyDecision } from '@/lib/policy/types';
import {
  createRuntimeGetCapabilitySnapshotHandler,
  type RuntimeGetCapabilitySnapshotDeps,
} from '@/lib/tools/handlers/runtime/runtime-get-capability-snapshot';
import { createStubToolRegistry, makeStubToolHandler } from '../runtime/runtime-test-helpers';

const DEFAULT_TS = '2025-01-15T10:30:00.000Z' as IsoDateString;

function makeEnvState(overrides: Partial<EnvironmentState> = {}): EnvironmentState {
  return {
    mcpServers: overrides.mcpServers ?? new Map(),
    filesystemHandles: overrides.filesystemHandles ?? new Map(),
    schedulerTasks: overrides.schedulerTasks ?? new Map(),
    wakeLock: overrides.wakeLock ?? {
      available: true,
      active: false,
      activeRunId: null,
      preference: 'ask_every_time' as WakeLockPreference,
    },
    lastUpdatedAt: DEFAULT_TS,
  };
}

function makeEnvStore(state: EnvironmentState): EnvironmentStateStore {
  return {
    getState: () => state,
    dispose: () => {},
  };
}

function makeStubMcpConnectionManager(
  capabilities: Map<UUIDv7, {
    serverName: string;
    capabilities: { tools: Array<{ name: string; description: string }>; resources: Array<{ uri: string; name: string }>; prompts: Array<{ name: string; description: string }> };
  }> = new Map(),
): McpConnectionManager {
  return {
    async connect() { return { tools: [], resources: [], prompts: [] }; },
    async disconnect() {},
    async disconnectAll() {},
    getStatus() { return 'connected' as McpServerConnectionStatus; },
    getCapabilities(serverId: UUIDv7) { return capabilities.get(serverId)?.capabilities ?? null; },
    getAllConnectedCapabilities() { return capabilities; },
    async connectEnabledServers() {},
    async callTool() { return {}; },
  };
}

function makeStubWakeLockManager(active = false, runId: UUIDv7 | null = null): WakeLockManager {
  return {
    async acquire() { return true; },
    async release() {},
    isActive() { return active; },
    activeRunId() { return runId; },
    dispose() {},
  };
}

function makeAllowPolicyEngine(): UnifiedPolicyEngine {
  return {
    evaluate(): PolicyDecision {
      return { outcome: 'allow', reasonCode: 'allowed', message: 'Allowed', matchedRule: 'default_allow' };
    },
  };
}

function makeDenyPolicyEngine(): UnifiedPolicyEngine {
  return {
    evaluate(): PolicyDecision {
      return { outcome: 'deny', reasonCode: 'denied', message: 'Denied', matchedRule: 'deny_all' };
    },
  };
}

function makeApprovalPolicyEngine(): UnifiedPolicyEngine {
  return {
    evaluate(): PolicyDecision {
      return { outcome: 'require_user_approval', reasonCode: 'approval_needed', message: 'Needs approval', matchedRule: 'approval_rule' };
    },
  };
}

function makeDeps(overrides: Partial<RuntimeGetCapabilitySnapshotDeps> = {}): RuntimeGetCapabilitySnapshotDeps {
  const toolRegistry = createStubToolRegistry();
  toolRegistry.register(makeStubToolHandler('local_datetime'));
  toolRegistry.register(makeStubToolHandler('memory_write'));

  return {
    environmentState: makeEnvStore(makeEnvState()),
    toolRegistry,
    wakeLockManager: makeStubWakeLockManager(),
    getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
    policyEngine: makeAllowPolicyEngine(),
    ...overrides,
  };
}

const context = { runId: 'run-1' as UUIDv7, executionId: 'exec-1' as UUIDv7, policySet: null };

describe('runtime_get_capability_snapshot', () => {
  it('returns comprehensive snapshot with all sections', async () => {
    const mcpServers = new Map([
      ['srv-1', {
        serverId: 'srv-1',
        serverName: 'GitHub',
        status: 'connected' as McpServerConnectionStatus,
        toolCount: 3,
        resourceCount: 1,
        promptCount: 0,
        connectedAt: DEFAULT_TS,
      }],
    ]);

    const filesystemHandles = new Map([
      ['h-1', {
        handleId: 'h-1' as UUIDv7,
        name: 'project',
        kind: 'directory' as const,
        grantedToSkillIds: [],
        grantedAt: DEFAULT_TS,
      }],
    ]);

    const schedulerTasks = new Map([
      ['t-1', {
        taskId: 't-1' as UUIDv7,
        taskName: 'daily-sync',
        enabled: true,
        nextRunAt: '2025-01-16T00:00:00.000Z' as IsoDateString,
      }],
    ]);

    const mcpCapabilities = new Map<UUIDv7, {
      serverName: string;
      capabilities: { tools: Array<{ name: string; description: string }>; resources: Array<{ uri: string; name: string }>; prompts: Array<{ name: string; description: string }> };
    }>([
      ['srv-1' as UUIDv7, {
        serverName: 'GitHub',
        capabilities: {
          tools: [{ name: 'search_repos', description: 'Search repositories' }],
          resources: [{ uri: 'github://repos', name: 'Repositories' }],
          prompts: [],
        },
      }],
    ]);

    const handler = createRuntimeGetCapabilitySnapshotHandler(makeDeps({
      environmentState: makeEnvStore(makeEnvState({
        mcpServers,
        filesystemHandles,
        schedulerTasks,
        wakeLock: { available: true, active: true, activeRunId: 'run-42' as UUIDv7, preference: 'allow_agent' as WakeLockPreference },
      })),
      mcpConnectionManager: makeStubMcpConnectionManager(mcpCapabilities),
    }));

    const result = await handler.execute({ includeSchedulerTasks: true }, context) as Record<string, unknown>;

    expect((result.mcpServers as unknown[]).length).toBe(1);
    const srv = (result.mcpServers as Array<Record<string, unknown>>)[0];
    expect(srv.name).toBe('GitHub');
    expect((srv.tools as unknown[]).length).toBe(1);

    expect((result.filesystemHandles as unknown[]).length).toBe(1);

    expect((result.wakeLock as Record<string, unknown>).active).toBe(true);
    expect((result.wakeLock as Record<string, unknown>).preference).toBe('allow_agent');

    expect((result.schedulerTasks as unknown[]).length).toBe(1);

    expect(result.registeredToolCount).toBe(2);
    expect((result.registeredToolNames as string[])).toContain('local_datetime');
  });

  it('returns empty arrays when environment is empty', async () => {
    const handler = createRuntimeGetCapabilitySnapshotHandler(makeDeps());
    const result = await handler.execute({}, context) as Record<string, unknown>;

    expect((result.mcpServers as unknown[]).length).toBe(0);
    expect((result.filesystemHandles as unknown[]).length).toBe(0);
    expect(result.registeredToolCount).toBe(2); // 2 stub tools registered
  });

  it('includes tool details when includeToolDetails is true', async () => {
    const handler = createRuntimeGetCapabilitySnapshotHandler(makeDeps());
    const result = await handler.execute({ includeToolDetails: true }, context) as Record<string, unknown>;

    expect(result.toolDetails).toBeDefined();
    expect((result.toolDetails as unknown[]).length).toBe(2);
  });

  it('omits tool details by default', async () => {
    const handler = createRuntimeGetCapabilitySnapshotHandler(makeDeps());
    const result = await handler.execute({}, context) as Record<string, unknown>;

    expect(result.toolDetails).toBeUndefined();
  });

  it('omits scheduler tasks by default', async () => {
    const schedulerTasks = new Map([
      ['t-1', { taskId: 't-1' as UUIDv7, taskName: 'daily', enabled: true, nextRunAt: null }],
    ]);
    const handler = createRuntimeGetCapabilitySnapshotHandler(makeDeps({
      environmentState: makeEnvStore(makeEnvState({ schedulerTasks })),
    }));

    const result = await handler.execute({}, context) as Record<string, unknown>;
    expect(result.schedulerTasks).toBeUndefined();
  });

  it('filters filesystem handles by skillScope', async () => {
    const skill1 = 'skill-1' as UUIDv7;
    const skill2 = 'skill-2' as UUIDv7;

    const filesystemHandles = new Map([
      ['h-1', { handleId: 'h-1' as UUIDv7, name: 'shared', kind: 'file' as const, grantedToSkillIds: [skill1, skill2], grantedAt: DEFAULT_TS }],
      ['h-2', { handleId: 'h-2' as UUIDv7, name: 'private', kind: 'directory' as const, grantedToSkillIds: [skill2], grantedAt: DEFAULT_TS }],
    ]);

    const handler = createRuntimeGetCapabilitySnapshotHandler(makeDeps({
      environmentState: makeEnvStore(makeEnvState({ filesystemHandles })),
    }));

    const result = await handler.execute({ skillScope: skill1 }, context) as Record<string, unknown>;
    const handles = result.filesystemHandles as Array<Record<string, unknown>>;
    expect(handles.length).toBe(1);
    expect(handles[0].name).toBe('shared');
  });

  it('includes policy constraints', async () => {
    const handler = createRuntimeGetCapabilitySnapshotHandler(makeDeps({
      policyEngine: makeApprovalPolicyEngine(),
    }));

    const result = await handler.execute({}, context) as Record<string, unknown>;
    const constraints = result.policyConstraints as Record<string, unknown>;
    expect(constraints.mcpNewServerRequiresApproval).toBe(true);
    expect(constraints.filesystemWriteRequiresApproval).toBe(true);
    expect(constraints.schedulerCreateRequiresApproval).toBe(true);
  });

  it('shows policy constraints as false when all allowed', async () => {
    const handler = createRuntimeGetCapabilitySnapshotHandler(makeDeps());
    const result = await handler.execute({}, context) as Record<string, unknown>;
    const constraints = result.policyConstraints as Record<string, unknown>;
    expect(constraints.mcpNewServerRequiresApproval).toBe(false);
    expect(constraints.filesystemWriteRequiresApproval).toBe(false);
    expect(constraints.schedulerCreateRequiresApproval).toBe(false);
  });

  it('has correct manifest name', () => {
    const handler = createRuntimeGetCapabilitySnapshotHandler(makeDeps());
    expect(handler.manifest.name).toBe('runtime_get_capability_snapshot');
  });

  it('reports bridge connected when bridge getters return active state', async () => {
    const handler = createRuntimeGetCapabilitySnapshotHandler(makeDeps({
      getBridgeStatus: () => 'available',
      getBridgeHealth: () => ({
        bridgeVersion: '1.2.0',
        protocolVersion: '1.0.0',
        capabilities: ['system_info', 'system_tools'] as import('@/lib/bridge/contracts').BridgeCapabilityName[],
        os: { platform: 'darwin', arch: 'arm64', release: '24.0.0' },
        uptime: 1200,
        memory: { total: 16_000_000_000, free: 8_000_000_000 },
      }),
      getBridgeCapabilities: () => ['system_info', 'system_tools'] as import('@/lib/bridge/contracts').BridgeCapabilityName[],
      getBridgeConnected: () => true,
      getBridgePort: () => 45777,
      getBridgeConfiguredByUser: () => true,
      getBridgeAutoReconnectEnabled: () => true,
      getBridgeActivationState: () => 'connected',
    }));

    const result = await handler.execute({}, context) as Record<string, unknown>;
    const bridge = result.bridge as Record<string, unknown>;

    expect(bridge.connected).toBe(true);
    expect(bridge.status).toBe('available');
    expect(bridge.activationState).toBe('connected');
    expect(bridge.version).toBe('1.2.0');
    expect(bridge.platform).toBe('darwin');
    expect(bridge.port).toBe(45777);
    expect((bridge.capabilities as string[])).toContain('system_info');
    expect((bridge.capabilities as string[])).toContain('system_tools');
    expect(bridge.bridgeConfiguredByUser).toBe(true);
    expect(bridge.autoReconnectEnabled).toBe(true);
    expect(bridge.willAutoReconnect).toBe(false); // already connected
  });

  it('reports bridge disconnected when no bridge getters are provided', async () => {
    const handler = createRuntimeGetCapabilitySnapshotHandler(makeDeps());
    const result = await handler.execute({}, context) as Record<string, unknown>;
    const bridge = result.bridge as Record<string, unknown>;

    expect(bridge.connected).toBe(false);
    expect(bridge.status).toBe('unknown');
    expect(bridge.activationState).toBe('not_configured');
    expect(bridge.version).toBeNull();
    expect(bridge.capabilities).toEqual([]);
  });
});
