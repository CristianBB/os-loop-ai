import { describe, it, expect } from 'vitest';
import type { UUIDv7, IsoDateString, McpServerConnectionStatus, WakeLockPreference } from '@/types';
import type { McpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { FilesystemHandleRepository, ScheduledTaskRepository } from '@/lib/db/repositories/interfaces';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import type { UnifiedPolicyEngine, PolicyDecision, PolicyAction, PolicyEvaluationContext } from '@/lib/policy/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createEnvironmentStateStore } from '@/lib/runtime/environment-state';
import { createRuntimeGetCapabilitySnapshotHandler } from '@/lib/tools/handlers/runtime/runtime-get-capability-snapshot';
import { createRuntimeAssessLongRunningRiskHandler } from '@/lib/tools/handlers/runtime/runtime-assess-long-running-risk';
import { createStubToolRegistry, makeStubToolHandler, makeSequentialIdGen, makeTimestampGen } from './runtime-test-helpers';

const idGen = makeSequentialIdGen();
const tsGen = makeTimestampGen();

const context = { runId: 'run-1' as UUIDv7, executionId: 'exec-1' as UUIDv7, policySet: null };

function makeEventBus() {
  return createRuntimeEventBus({ idGen, tsGen });
}

function makeMcpConnectionManager(
  servers: Map<UUIDv7, { serverName: string; capabilities: { tools: Array<{ name: string; description: string }>; resources: unknown[]; prompts: unknown[] } }> = new Map(),
  statuses: Map<UUIDv7, McpServerConnectionStatus> = new Map(),
): McpConnectionManager {
  return {
    async connect() { return { tools: [], resources: [], prompts: [] }; },
    async disconnect() {},
    async disconnectAll() {},
    getStatus(serverId: UUIDv7) { return statuses.get(serverId) ?? 'disconnected'; },
    getCapabilities(serverId: UUIDv7) { return servers.get(serverId)?.capabilities ?? null; },
    getAllConnectedCapabilities() { return servers; },
    async connectEnabledServers() {},
    async callTool() { return {}; },
  };
}

function makeFilesystemHandleRepo(
  handles: Array<{ id: UUIDv7; kind: 'file' | 'directory'; name: string; grantedToSkillIds: UUIDv7[]; createdAt: IsoDateString }> = [],
): FilesystemHandleRepository {
  return {
    async get(id: string) { return handles.find(h => h.id === id) as never; },
    async getAll() { return handles as never[]; },
    async put() { return ''; },
    async bulkPut() { return []; },
    async delete() {},
    async count() { return handles.length; },
    async clear() {},
    async getBySkillId(skillId: UUIDv7) { return handles.filter(h => h.grantedToSkillIds.includes(skillId)) as never[]; },
    async grantToSkill() {},
    async revokeFromSkill() {},
    async deleteBySkillId() {},
  };
}

function makeScheduledTaskRepo(): ScheduledTaskRepository {
  return {
    async get() { return undefined; },
    async getAll() { return []; },
    async put() { return ''; },
    async bulkPut() { return []; },
    async delete() {},
    async count() { return 0; },
    async clear() {},
    async getEnabled() { return []; },
    async getDueBy() { return []; },
  };
}

function makeWakeLockManager(active = false, runId: UUIDv7 | null = null): WakeLockManager {
  return {
    async acquire() { return true; },
    async release() {},
    isActive() { return active; },
    activeRunId() { return runId; },
    dispose() {},
  };
}

function makeSkillFilteringPolicyEngine(): UnifiedPolicyEngine {
  return {
    evaluate(action: PolicyAction, ctx: PolicyEvaluationContext): PolicyDecision {
      // Deny mcp.call_tool for skill-2 on server srv-restricted
      if (action === 'mcp.call_tool' && ctx.skillId === 'skill-2') {
        return { outcome: 'deny', reasonCode: 'skill_not_allowed', message: 'Skill not allowed', matchedRule: 'skill_deny' };
      }
      return { outcome: 'allow', reasonCode: 'allowed', message: 'Allowed', matchedRule: 'default' };
    },
  };
}

describe('Capability Awareness Integration', () => {
  it('newly connected MCP server becomes discoverable without manual prompt edits', async () => {
    const eventBus = makeEventBus();
    const envStore = await createEnvironmentStateStore({
      eventBus,
      mcpConnectionManager: makeMcpConnectionManager(),
      filesystemHandleRepo: makeFilesystemHandleRepo(),
      scheduledTaskRepo: makeScheduledTaskRepo(),
      wakeLockManager: makeWakeLockManager(),
      getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
      tsGen,
    });

    // Initially no servers
    expect(envStore.getState().mcpServers.size).toBe(0);

    // Simulate MCP server connection
    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server.connected',
      payload: {
        serverId: 'srv-new',
        serverName: 'Jira',
        toolCount: 4,
        resourceCount: 2,
        promptCount: 0,
      },
    });

    // Server is now discoverable
    const state = envStore.getState();
    expect(state.mcpServers.size).toBe(1);
    expect(state.mcpServers.get('srv-new')?.serverName).toBe('Jira');
    expect(state.mcpServers.get('srv-new')?.toolCount).toBe(4);

    // Query via snapshot tool
    const mcpCaps = new Map<UUIDv7, { serverName: string; capabilities: { tools: Array<{ name: string; description: string }>; resources: unknown[]; prompts: unknown[] } }>([
      ['srv-new' as UUIDv7, {
        serverName: 'Jira',
        capabilities: {
          tools: [{ name: 'create_issue', description: 'Create Jira issue' }],
          resources: [],
          prompts: [],
        },
      }],
    ]);

    const toolRegistry = createStubToolRegistry();
    toolRegistry.register(makeStubToolHandler('memory_write'));

    const snapshotHandler = createRuntimeGetCapabilitySnapshotHandler({
      environmentState: envStore,
      toolRegistry,
      wakeLockManager: makeWakeLockManager(),
      getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
      mcpConnectionManager: makeMcpConnectionManager(mcpCaps),
    });

    const result = await snapshotHandler.execute({}, context) as Record<string, unknown>;
    const servers = result.mcpServers as Array<Record<string, unknown>>;
    expect(servers).toHaveLength(1);
    expect(servers[0].name).toBe('Jira');
    expect((servers[0].tools as unknown[]).length).toBe(1);

    envStore.dispose();
  });

  it('agent can see granted filesystem handles and use them correctly', async () => {
    const eventBus = makeEventBus();
    const handles = [
      { id: 'h-1' as UUIDv7, kind: 'file' as const, name: 'data.csv', handle: {} as never, grantedToSkillIds: ['skill-1' as UUIDv7], createdAt: tsGen() },
      { id: 'h-2' as UUIDv7, kind: 'directory' as const, name: 'output', handle: {} as never, grantedToSkillIds: ['skill-1' as UUIDv7, 'skill-2' as UUIDv7], createdAt: tsGen() },
    ];

    const envStore = await createEnvironmentStateStore({
      eventBus,
      mcpConnectionManager: makeMcpConnectionManager(),
      filesystemHandleRepo: makeFilesystemHandleRepo(handles),
      scheduledTaskRepo: makeScheduledTaskRepo(),
      wakeLockManager: makeWakeLockManager(),
      getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
      tsGen,
    });

    const toolRegistry = createStubToolRegistry();
    const snapshotHandler = createRuntimeGetCapabilitySnapshotHandler({
      environmentState: envStore,
      toolRegistry,
      wakeLockManager: makeWakeLockManager(),
      getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
    });

    const result = await snapshotHandler.execute({}, context) as Record<string, unknown>;
    const fsHandles = result.filesystemHandles as Array<Record<string, unknown>>;
    expect(fsHandles).toHaveLength(2);
    expect(fsHandles.map(h => h.name)).toContain('data.csv');
    expect(fsHandles.map(h => h.name)).toContain('output');

    envStore.dispose();
  });


  it('capability snapshot tool exposes bridge reconnect management state', async () => {
    const envStore = await createEnvironmentStateStore({
      eventBus: makeEventBus(),
      mcpConnectionManager: makeMcpConnectionManager(),
      filesystemHandleRepo: makeFilesystemHandleRepo(),
      scheduledTaskRepo: makeScheduledTaskRepo(),
      wakeLockManager: makeWakeLockManager(),
      getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
      tsGen,
    });

    const toolRegistry = createStubToolRegistry();
    const snapshotHandler = createRuntimeGetCapabilitySnapshotHandler({
      environmentState: envStore,
      toolRegistry,
      wakeLockManager: makeWakeLockManager(),
      getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
      getBridgeStatus: () => 'not_installed',
      getBridgeConnected: () => false,
      getBridgeHealth: () => null,
      getBridgeCapabilities: () => [],
      getBridgePort: () => 49001,
      getBridgeConfiguredByUser: () => true,
      getBridgeAutoReconnectEnabled: () => true,
      getBridgeActivationState: () => 'reconnecting',
    });

    const result = await snapshotHandler.execute({}, context) as Record<string, unknown>;
    expect(result.bridge).toEqual({
      status: 'not_installed',
      connected: false,
      activationState: 'reconnecting',
      version: null,
      platform: null,
      capabilities: [],
      port: 49001,
      bridgeConfiguredByUser: true,
      autoReconnectEnabled: true,
      willAutoReconnect: true,
    });

    envStore.dispose();
  });

  it('agent can assess long-running task risk and get wake lock recommendation', async () => {
    const riskHandler = createRuntimeAssessLongRunningRiskHandler({
      wakeLockManager: makeWakeLockManager(),
      getWakeLockPreference: () => 'allow_agent' as WakeLockPreference,
      wakeLockAvailable: true,
    });

    const result = await riskHandler.execute(
      { expectedDurationMinutes: 15, taskType: 'data_processing', interruptionSensitivity: 'high' },
      context,
    ) as Record<string, unknown>;

    expect(result.riskLevel).toBe('critical');
    expect(result.wakeLockRecommendation).toBe('acquire');
    expect(result.wakeLockAvailable).toBe(true);
    expect((result.mitigations as string[]).length).toBeGreaterThan(0);
  });

  it('skill-scoped execution only exposes allowed capabilities', async () => {
    const eventBus = makeEventBus();
    const skill1 = 'skill-1' as UUIDv7;
    const skill2 = 'skill-2' as UUIDv7;

    const handles = [
      { id: 'h-1' as UUIDv7, kind: 'file' as const, name: 'shared.txt', handle: {} as never, grantedToSkillIds: [skill1, skill2], createdAt: tsGen() },
      { id: 'h-2' as UUIDv7, kind: 'file' as const, name: 'private.txt', handle: {} as never, grantedToSkillIds: [skill1], createdAt: tsGen() },
    ];

    const envStore = await createEnvironmentStateStore({
      eventBus,
      mcpConnectionManager: makeMcpConnectionManager(),
      filesystemHandleRepo: makeFilesystemHandleRepo(handles),
      scheduledTaskRepo: makeScheduledTaskRepo(),
      wakeLockManager: makeWakeLockManager(),
      getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
      tsGen,
    });

    const toolRegistry = createStubToolRegistry();
    const snapshotHandler = createRuntimeGetCapabilitySnapshotHandler({
      environmentState: envStore,
      toolRegistry,
      wakeLockManager: makeWakeLockManager(),
      getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
    });

    // skill-2 should only see the shared handle
    const result = await snapshotHandler.execute({ skillScope: skill2 }, context) as Record<string, unknown>;
    const fsHandles = result.filesystemHandles as Array<Record<string, unknown>>;
    expect(fsHandles).toHaveLength(1);
    expect(fsHandles[0].name).toBe('shared.txt');

    // skill-1 should see both
    const result2 = await snapshotHandler.execute({ skillScope: skill1 }, context) as Record<string, unknown>;
    const fsHandles2 = result2.filesystemHandles as Array<Record<string, unknown>>;
    expect(fsHandles2).toHaveLength(2);

    envStore.dispose();
  });

  it('MCP server disconnection is reflected in environment state', async () => {
    const eventBus = makeEventBus();
    const serverCaps = new Map<UUIDv7, { serverName: string; capabilities: { tools: unknown[]; resources: unknown[]; prompts: unknown[] } }>([
      ['srv-1' as UUIDv7, { serverName: 'GitHub', capabilities: { tools: [], resources: [], prompts: [] } }],
    ]);
    const statuses = new Map<UUIDv7, McpServerConnectionStatus>([
      ['srv-1' as UUIDv7, 'connected'],
    ]);

    const envStore = await createEnvironmentStateStore({
      eventBus,
      mcpConnectionManager: makeMcpConnectionManager(serverCaps, statuses),
      filesystemHandleRepo: makeFilesystemHandleRepo(),
      scheduledTaskRepo: makeScheduledTaskRepo(),
      wakeLockManager: makeWakeLockManager(),
      getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
      tsGen,
    });

    expect(envStore.getState().mcpServers.size).toBe(1);

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server.disconnected',
      payload: { serverId: 'srv-1', serverName: 'GitHub', reason: 'manual' },
    });

    expect(envStore.getState().mcpServers.size).toBe(0);

    envStore.dispose();
  });

  it('wake lock state tracks acquire and release lifecycle', async () => {
    const eventBus = makeEventBus();
    const envStore = await createEnvironmentStateStore({
      eventBus,
      mcpConnectionManager: makeMcpConnectionManager(),
      filesystemHandleRepo: makeFilesystemHandleRepo(),
      scheduledTaskRepo: makeScheduledTaskRepo(),
      wakeLockManager: makeWakeLockManager(),
      getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
      tsGen,
    });

    expect(envStore.getState().wakeLock.active).toBe(false);

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'wake_lock.acquired',
      payload: { runId: 'run-long' },
    });

    expect(envStore.getState().wakeLock.active).toBe(true);

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'wake_lock.released',
      payload: { runId: 'run-long', reason: 'run_completed' },
    });

    expect(envStore.getState().wakeLock.active).toBe(false);

    envStore.dispose();
  });
});
