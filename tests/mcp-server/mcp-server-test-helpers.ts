import { vi } from 'vitest';
import type { UUIDv7, IsoDateString, RunStatus } from '@/types';
import type {
  McpServerTransport,
  McpJsonRpcRequest,
  McpJsonRpcResponse,
  CapabilityFirewall,
  FirewallDecision,
} from '@/lib/mcp-server/core/mcp-server-types';
import type { MemorySearchDeps } from '@/lib/tools/handlers/runtime/memory-search';
import type { SkillRegistry, SkillRegistration } from '@/lib/skills/skill-registry';
import type { RunRuntimeManager, ActiveRunHandle } from '@/lib/runtime/run-runtime-manager';

// --- ID generation ---

let idCounter = 0;

export function makeMcpServerId(): UUIDv7 {
  return `01942e8f-dd00-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function resetMcpServerIdCounter(): void {
  idCounter = 0;
}

export function makeTimestamp(): IsoDateString {
  return '2025-07-01T00:00:00.000Z' as IsoDateString;
}

// --- JSON-RPC helpers ---

let rpcIdCounter = 0;

export function makeJsonRpcRequest(method: string, params?: Record<string, unknown>): McpJsonRpcRequest {
  return {
    jsonrpc: '2.0',
    id: ++rpcIdCounter,
    method,
    ...(params !== undefined ? { params } : {}),
  };
}

export function resetRpcIdCounter(): void {
  rpcIdCounter = 0;
}

// --- Mock transport ---

export function makeMockTransport(): McpServerTransport & {
  sentMessages: McpJsonRpcResponse[];
  simulateMessage: (req: McpJsonRpcRequest) => void;
} {
  let handler: ((message: McpJsonRpcRequest) => void) | null = null;
  const sentMessages: McpJsonRpcResponse[] = [];

  return {
    sentMessages,
    onMessage(h) {
      handler = h;
    },
    send(message: McpJsonRpcResponse) {
      sentMessages.push(message);
    },
    close() {
      handler = null;
    },
    simulateMessage(req: McpJsonRpcRequest) {
      if (handler) handler(req);
    },
  };
}

// --- Mock firewall ---

export function makeMockFirewall(overrides?: {
  toolDecisions?: Map<string, FirewallDecision>;
  resourceDecisions?: Map<string, FirewallDecision>;
}): CapabilityFirewall {
  const toolDecisions = overrides?.toolDecisions ?? new Map();
  const resourceDecisions = overrides?.resourceDecisions ?? new Map();

  const defaultAllow: FirewallDecision = { allowed: true, reason: '' };

  return {
    checkToolAccess(toolName: string): FirewallDecision {
      return toolDecisions.get(toolName) ?? defaultAllow;
    },
    checkResourceAccess(uri: string): FirewallDecision {
      return resourceDecisions.get(uri) ?? defaultAllow;
    },
  };
}

// --- Mock memory search ---

export function makeMockMemorySearch(results?: { results: Array<{ id: string; category: string; content: string; confidence: number; importance: number; tags: string[]; createdAt: string }>; scores: number[] }): MemorySearchDeps['search'] {
  const defaultResults = {
    results: [
      {
        id: 'mem-1',
        category: 'episodic',
        content: 'User prefers dark mode',
        confidence: 0.9,
        importance: 0.7,
        tags: ['preference'],
        createdAt: '2025-06-01T00:00:00.000Z',
      },
    ],
    scores: [0.92],
  };

  return vi.fn().mockResolvedValue(results ?? defaultResults);
}

// --- Mock skill registry ---

export function makeMockSkillRegistration(overrides?: Partial<{
  id: string;
  slug: string;
  description: string;
  moduleSource: string;
}>): SkillRegistration {
  const id = overrides?.id ?? makeMcpServerId();
  const slug = overrides?.slug ?? 'test-skill';
  const now = makeTimestamp();

  return {
    definition: {
      id: id as UUIDv7,
      workspaceId: 'default',
      slug: overrides?.slug ?? slug,
      displayName: slug,
      description: overrides?.description ?? 'A test skill',
      sourceType: 'local',
      lifecycleStatus: 'ready',
      latestVersionId: id as UUIDv7,
      defaultInstanceId: id as UUIDv7,
      tags: [],
      archivedAt: null,
      metadata: {},
      createdAt: now,
      updatedAt: now,
    },
    version: {
      id: id as UUIDv7,
      workspaceId: 'default',
      skillDefinitionId: id as UUIDv7,
      version: '1.0.0',
      status: 'ready',
      manifest: {
        capabilities: [],
        inputSchema: { type: 'object', properties: {}, required: [] },
        outputSchema: { type: 'object', properties: {} },
        permissions: [],
        requiredBindings: [],
        networkRequirements: [],
      },
      moduleSource: overrides?.moduleSource ?? 'module.exports.execute = async (ctx) => ({ ok: true });',
      compiledModule: null,
      configSchema: null,
      secretRequirements: [],
      capabilitySummary: [],
      changelog: null,
      compatibilityHash: 'empty',
      runtimeDependencies: [],
      requiredTools: [],
      docs: null,
      createdBy: 'user',
      metadata: {},
      createdAt: now,
      updatedAt: now,
    },
    instance: {
      id: id as UUIDv7,
      workspaceId: 'default',
      skillDefinitionId: id as UUIDv7,
      selectedVersionId: id as UUIDv7,
      instanceKey: slug,
      displayName: slug,
      purpose: null,
      status: 'ready',
      isDefault: true,
      configValues: {},
      lastValidationAt: null,
      lastUsedAt: null,
      archivedAt: null,
      metadata: {},
      createdAt: now,
      updatedAt: now,
    },
    package: {} as SkillRegistration['package'],
  };
}

export function makeMockSkillRegistry(registrations?: SkillRegistration[]): SkillRegistry {
  const regs = registrations ?? [makeMockSkillRegistration()];
  const byId = new Map(regs.map(r => [r.instance.id, r]));
  const bySlug = new Map(regs.map(r => [r.definition.slug, r]));

  return {
    register: vi.fn(),
    registerLegacy: vi.fn(),
    unregister: vi.fn(),
    resolve: vi.fn((id: string) => byId.get(id)),
    resolveFlexible: vi.fn((idOrName: string) => byId.get(idOrName) ?? bySlug.get(idOrName)),
    resolveBySlug: vi.fn((slug: string) => bySlug.get(slug)),
    resolveByName: vi.fn((name: string) => bySlug.get(name)),
    resolveByCapability: vi.fn(() => []),
    list: vi.fn(() => regs),
    summaries: vi.fn(() => regs.map(r => ({
      id: r.definition.id,
      name: r.definition.slug,
      description: r.definition.description,
      capabilities: r.version.manifest.capabilities ?? [],
      inputSchema: r.version.manifest.inputSchema,
    }))),
  };
}

// --- Mock run manager ---

export function makeMockActiveRunHandle(overrides?: Partial<{
  runId: UUIDv7;
  sessionId: UUIDv7;
  status: RunStatus;
}>): ActiveRunHandle {
  return {
    runId: overrides?.runId ?? makeMcpServerId(),
    sessionId: overrides?.sessionId ?? makeMcpServerId(),
    status: overrides?.status ?? 'running',
    abortController: new AbortController(),
    eventBuffer: [],
    bufferEvictedCount: 0,
    pendingAssistantText: '',
  };
}

export function makeMockRunManager(activeRuns?: ActiveRunHandle[]): Pick<RunRuntimeManager, 'getAllActiveRuns' | 'getActiveRunById'> {
  const runs = activeRuns ?? [];
  const byId = new Map(runs.map(r => [r.runId, r]));

  return {
    getAllActiveRuns: vi.fn(() => runs),
    getActiveRunById: vi.fn((runId: UUIDv7) => byId.get(runId) ?? null),
  };
}
