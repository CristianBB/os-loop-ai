import { describe, it, expect } from 'vitest';
import {
  buildRuntimeCapabilitySnapshot,
  formatCapabilitySnapshotForPrompt,
  resolveOnboardingStage,
} from '@/lib/runtime/runtime-capability-snapshot';
import type { RuntimeCapabilitySnapshotInput } from '@/lib/runtime/runtime-capability-snapshot';
import type { LlmProvider, LlmProviderCapabilities, LlmResponseChunk, LlmResponse, NormalizedMessage, ToolDefinition } from '@/types';
import { makeAgentSettings } from './runtime-test-helpers';

function makeMockProvider(overrides: Partial<Omit<LlmProvider, 'capabilities'>> & { capabilities?: Partial<LlmProviderCapabilities> } = {}): LlmProvider {
  const { capabilities: capOverrides, ...rest } = overrides;
  return {
    id: 'openai',
    name: 'OpenAI',
    capabilities: {
      streaming: true,
      functionCalling: true,
      structuredOutput: true,
      vision: true,
      maxContextTokens: 128000,
      ...capOverrides,
    },
    async generateResponse(
      _systemPrompt: string,
      _messages: NormalizedMessage[],
      _tools: ToolDefinition[],
    ): Promise<LlmResponse> {
      return { textContent: '', toolCalls: [], stopReason: 'end_turn' };
    },
    async generateStructuredResponse(): Promise<Record<string, unknown>> {
      return {};
    },
    async *generateResponseStream(
      _systemPrompt: string,
      _messages: NormalizedMessage[],
      _tools: ToolDefinition[],
    ): AsyncGenerator<LlmResponseChunk> {
      yield { type: 'done', stopReason: 'end_turn' };
    },
    ...rest,
  };
}

function makeInput(overrides: Partial<RuntimeCapabilitySnapshotInput> = {}): RuntimeCapabilitySnapshotInput {
  return {
    llmProvider: makeMockProvider(),
    settings: makeAgentSettings(),
    toolSummaries: [
      { id: 't1', name: 'local_datetime', description: 'Returns current date/time' },
    ],
    skillSummaries: [],
    memoryCount: 10,
    hasApiKey: true,
    vaultHasSecrets: true,
    onboardingStage: 'onboarding_complete',
    locale: 'en',
    pendingApprovalCount: 0,
    ...overrides,
  };
}

describe('buildRuntimeCapabilitySnapshot', () => {
  it('marks llmProvider as active when provider is configured with API key', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.llmProvider.state).toBe('active');
    expect(snapshot.llmProvider.detail).toContain('OpenAI');
  });

  it('marks llmProvider as not_configured when using local fallback', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        llmProvider: makeMockProvider({ id: 'local-fallback', name: 'Local fallback' }),
        hasApiKey: false,
      }),
    );
    expect(snapshot.llmProvider.state).toBe('not_configured');
  });

  it('marks voice as active when provider has voice capabilities', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        llmProvider: makeMockProvider({
          capabilities: {
            voiceInput: { supportedFormats: ['audio/webm'], transcribe: async () => '' },
            voiceOutput: { supportedVoices: ['alloy'], synthesize: async () => new Blob() },
          },
        }),
      }),
    );
    expect(snapshot.voice.state).toBe('active');
    expect(snapshot.voice.detail).toMatch(/input|output/i);
  });

  it('marks voice as not_configured when provider lacks voice capabilities', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.voice.state).toBe('not_configured');
  });

  it('marks memory as active regardless of count (system always exists)', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ memoryCount: 0 }));
    expect(snapshot.memory.state).toBe('active');
  });

  it('includes memory count in detail when entries exist', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ memoryCount: 42 }));
    expect(snapshot.memory.detail).toContain('42');
  });

  it('marks vault as active when secrets are stored', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ vaultHasSecrets: true }));
    expect(snapshot.vault.state).toBe('active');
  });

  it('marks vault as active even without secrets (system always exists)', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ vaultHasSecrets: false }));
    expect(snapshot.vault.state).toBe('active');
  });

  it('marks scheduler as active (always available)', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.scheduler.state).toBe('active');
  });

  it('marks marketplace as active (always available)', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.marketplace.state).toBe('active');
  });

  it('marks sync as active when enabled in settings', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        settings: makeAgentSettings({
          syncPreferences: { enabled: true, secretSyncPolicy: 'never', syncIntervalMs: 300000, deviceName: null },
        }),
      }),
    );
    expect(snapshot.sync.state).toBe('active');
  });

  it('marks sync as not_configured when disabled in settings', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.sync.state).toBe('not_configured');
  });

  it('passes tools through correctly', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.tools).toHaveLength(1);
    expect(snapshot.tools[0].name).toBe('local_datetime');
  });

  it('passes skills through correctly', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        skillSummaries: [{ id: 's1', name: 'summarize', description: 'Summarize text', capabilities: ['text'], workspaceSupport: 'none' }],
      }),
    );
    expect(snapshot.skills).toHaveLength(1);
    expect(snapshot.skills[0].name).toBe('summarize');
  });

  it('includes workspaceSupport in skill entries', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        skillSummaries: [
          { id: 's1', name: 'ws-skill', description: 'Workspace skill', capabilities: [], workspaceSupport: 'required' },
          { id: 's2', name: 'no-ws', description: 'No workspace', capabilities: [], workspaceSupport: 'none' },
        ],
      }),
    );
    expect(snapshot.skills[0].workspaceSupport).toBe('required');
    expect(snapshot.skills[1].workspaceSupport).toBe('none');
  });

  it('includes activeWorkspaces when provided', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        activeWorkspaces: [
          { workspaceId: 'ws-1', skillId: 's1', skillName: 'project-tracker', name: 'My Project', status: 'active', currentPhase: 'planning' },
        ],
      }),
    );
    expect(snapshot.activeWorkspaces).toHaveLength(1);
    expect(snapshot.activeWorkspaces[0].name).toBe('My Project');
    expect(snapshot.activeWorkspaces[0].currentPhase).toBe('planning');
  });

  it('defaults activeWorkspaces to empty array', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.activeWorkspaces).toEqual([]);
  });

  it('includes activeWorkspaceRuns when provided', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        activeWorkspaceRuns: [
          {
            runId: 'run-1', workspaceId: 'ws-1', skillId: 's1', status: 'running',
            currentPhase: 'build', currentStep: 'compile',
            waitingFor: { kind: 'none', prompt: null },
            recovery: { recoverable: false, dirty: false },
          },
        ],
      }),
    );
    expect(snapshot.activeWorkspaceRuns).toHaveLength(1);
    expect(snapshot.activeWorkspaceRuns[0].runId).toBe('run-1');
    expect(snapshot.activeWorkspaceRuns[0].status).toBe('running');
  });

  it('defaults activeWorkspaceRuns to empty array', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.activeWorkspaceRuns).toEqual([]);
  });

  it('includes pendingUserInputRequestCount when provided', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ pendingUserInputRequestCount: 3 }));
    expect(snapshot.pendingUserInputRequestCount).toBe(3);
  });

  it('defaults pendingUserInputRequestCount to 0', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.pendingUserInputRequestCount).toBe(0);
  });

  it('includes activeBridgeJobCount when provided', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ activeBridgeJobCount: 2 }));
    expect(snapshot.activeBridgeJobCount).toBe(2);
  });

  it('defaults activeBridgeJobCount to 0', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.activeBridgeJobCount).toBe(0);
  });

  it('includes onboardingStage from input', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ onboardingStage: 'environment_ready' }));
    expect(snapshot.onboardingStage).toBe('environment_ready');
  });

  it('includes locale from input', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ locale: 'es' }));
    expect(snapshot.locale).toBe('es');
  });

  it('includes pendingApprovalCount from input', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ pendingApprovalCount: 3 }));
    expect(snapshot.pendingApprovalCount).toBe(3);
  });

  it('passes through zero pendingApprovalCount', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ pendingApprovalCount: 0 }));
    expect(snapshot.pendingApprovalCount).toBe(0);
  });

  it('includes MCP servers when provided', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      mcpServers: [
        { serverId: 'srv-1', serverName: 'GitHub', status: 'connected', toolCount: 5 },
      ],
    }));
    expect(snapshot.mcpServers).toHaveLength(1);
    expect(snapshot.mcpServers[0].serverName).toBe('GitHub');
    expect(snapshot.mcpServers[0].toolCount).toBe(5);
  });

  it('defaults to empty MCP servers when not provided', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.mcpServers).toHaveLength(0);
  });

  it('includes filesystem handle count when provided', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ filesystemHandleCount: 3 }));
    expect(snapshot.filesystemHandleCount).toBe(3);
  });

  it('defaults to zero filesystem handle count', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.filesystemHandleCount).toBe(0);
  });

  it('includes scheduler task count when provided', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ schedulerTaskCount: 2 }));
    expect(snapshot.schedulerTaskCount).toBe(2);
  });

  it('defaults to zero scheduler task count', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.schedulerTaskCount).toBe(0);
  });

  it('marks bridge as active when bridge is available and connected', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeVersion: '1.2.0',
      bridgeCapabilities: ['mcp_proxy', 'filesystem', 'awake'],
      bridgePort: 47832,
      bridgeSessionValid: true,
    }));
    expect(snapshot.bridge.state).toBe('active');
    expect(snapshot.bridge.detail).toContain('1.2.0');
    expect(snapshot.bridgeVersion).toBe('1.2.0');
    expect(snapshot.bridgeCapabilities).toHaveLength(3);
    expect(snapshot.discoveryPort).toBe(47832);
    expect(snapshot.sessionValid).toBe(true);
    expect(snapshot.bridgeConnected).toBe(true);
  });

  it('marks bridge as not_configured when status is not_installed', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'not_installed',
    }));
    expect(snapshot.bridge.state).toBe('not_configured');
  });

  it('marks bridge as not_configured when status is unknown', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'unknown',
    }));
    expect(snapshot.bridge.state).toBe('not_configured');
  });

  it('marks bridge as not_configured when status is not_running', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'not_running',
    }));
    expect(snapshot.bridge.state).toBe('not_configured');
  });

  it('marks bridge as unavailable when status is outdated', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'outdated',
    }));
    expect(snapshot.bridge.state).toBe('unavailable');
  });

  it('marks bridge as unavailable when handshake_failed', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'handshake_failed',
    }));
    expect(snapshot.bridge.state).toBe('unavailable');
  });

  it('marks bridge as unavailable when session_expired', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'session_expired',
    }));
    expect(snapshot.bridge.state).toBe('unavailable');
  });

  it('defaults bridge fields when no bridge input provided', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.bridge.state).toBe('not_configured');
    expect(snapshot.bridgeVersion).toBeNull();
    expect(snapshot.bridgeCapabilities).toHaveLength(0);
    expect(snapshot.discoveryPort).toBeNull();
    expect(snapshot.sessionValid).toBe(false);
    expect(snapshot.bridgeConnected).toBe(false);
  });

  it('marks systemInfo as active with bridge detail when bridge has system_info capability', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info', 'system_tools'],
    }));
    expect(snapshot.systemInfo.state).toBe('active');
    expect(snapshot.systemInfo.detail).toContain('bridge');
  });

  it('marks systemInfo as active with browser fallback detail when bridge not connected', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.systemInfo.state).toBe('active');
    expect(snapshot.systemInfo.detail).toContain('Browser detection');
  });

  it('marks systemTools as active when bridge has system_tools capability', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info', 'system_tools'],
    }));
    expect(snapshot.systemTools.state).toBe('active');
  });

  it('marks systemTools as unavailable when bridge not connected', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.systemTools.state).toBe('unavailable');
    expect(snapshot.systemTools.detail).toContain('Bridge');
  });

  it('includes system tool count in detail when provided', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info', 'system_tools'],
      systemToolCount: 15,
    }));
    expect(snapshot.systemTools.detail).toContain('15');
  });

  it('sets toolInstallationPossible true when bridge connected with system_tools', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info', 'system_tools'],
    }));
    expect(snapshot.toolInstallationPossible).toBe(true);
  });

  it('sets toolInstallationPossible false when bridge not connected', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.toolInstallationPossible).toBe(false);
  });

  it('sets commandExecutionPossible true when bridge connected with system_tools', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info', 'system_tools'],
    }));
    expect(snapshot.commandExecutionPossible).toBe(true);
  });

  it('sets commandExecutionPossible false when bridge not connected', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.commandExecutionPossible).toBe(false);
  });

  it('sets osInfoSource to bridge when bridge has system_info capability', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info'],
    }));
    expect(snapshot.osInfoSource).toBe('bridge');
  });

  it('sets osInfoSource to browser_fallback when bridge not connected', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    expect(snapshot.osInfoSource).toBe('browser_fallback');
  });

  it('sets osInfoSource to browser_fallback when bridge connected but lacks system_info', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['mcp_proxy'],
    }));
    expect(snapshot.osInfoSource).toBe('browser_fallback');
  });
});

describe('formatCapabilitySnapshotForPrompt', () => {
  it('produces a markdown string with Runtime Status header', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('## Runtime Status');
  });

  it('includes capability state labels in brackets', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('[active]');
  });

  it('lists registered tools', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('local_datetime');
  });

  it('shows (none) when no skills are installed', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ skillSummaries: [] }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toMatch(/\(none\)/i);
  });

  it('lists installed skills with capabilities', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        skillSummaries: [{ id: 's1', name: 'summarize', description: 'Summarize text', capabilities: ['text', 'analysis'], workspaceSupport: 'none' }],
      }),
    );
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('summarize');
    expect(text).toContain('text, analysis');
  });

  it('includes Active Workspaces section when workspaces exist', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        activeWorkspaces: [
          { workspaceId: 'ws-1', skillId: 's1', skillName: 'project-tracker', name: 'My Project', status: 'active', currentPhase: 'planning' },
        ],
      }),
    );
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('### Active Workspaces');
    expect(text).toContain('My Project');
    expect(text).toContain('project-tracker');
    expect(text).toContain('phase: planning');
  });

  it('omits Active Workspaces section when no workspaces', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('### Active Workspaces');
  });

  it('includes Active Workspace Runs section when runs exist', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        activeWorkspaceRuns: [
          {
            runId: 'run-1', workspaceId: 'ws-1', skillId: 's1', status: 'running',
            currentPhase: 'build', currentStep: 'compile',
            waitingFor: { kind: 'none', prompt: null },
            recovery: { recoverable: false, dirty: false },
          },
        ],
      }),
    );
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('### Active Workspace Runs');
    expect(text).toContain('run-1');
    expect(text).toContain('[running]');
    expect(text).toContain('phase:build');
    expect(text).toContain('step:compile');
  });

  it('omits Active Workspace Runs section when no runs', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('### Active Workspace Runs');
  });

  it('shows distinct waiting states in run section', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        activeWorkspaceRuns: [
          {
            runId: 'r1', workspaceId: 'ws-1', skillId: 's1', status: 'waiting_user_input',
            currentPhase: null, currentStep: null,
            waitingFor: { kind: 'user_input', prompt: 'Choose option' },
            recovery: { recoverable: false, dirty: false },
          },
          {
            runId: 'r2', workspaceId: 'ws-2', skillId: 's2', status: 'waiting_approval',
            currentPhase: null, currentStep: null,
            waitingFor: { kind: 'approval', prompt: null },
            recovery: { recoverable: false, dirty: false },
          },
          {
            runId: 'r3', workspaceId: 'ws-3', skillId: 's3', status: 'waiting_bridge_job',
            currentPhase: null, currentStep: null,
            waitingFor: { kind: 'bridge_job', prompt: null },
            recovery: { recoverable: false, dirty: false },
          },
        ],
      }),
    );
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('waiting:user_input');
    expect(text).toContain('"Choose option"');
    expect(text).toContain('waiting:approval');
    expect(text).toContain('waiting:bridge_job');
  });

  it('shows recoverable and dirty indicators in run section', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        activeWorkspaceRuns: [
          {
            runId: 'r1', workspaceId: 'ws-1', skillId: 's1', status: 'recovering',
            currentPhase: null, currentStep: null,
            waitingFor: { kind: 'none', prompt: null },
            recovery: { recoverable: true, dirty: true },
          },
        ],
      }),
    );
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('(recoverable)');
    expect(text).toContain('(dirty)');
    expect(text).toContain('Recoverable Runs: 1');
  });

  it('includes pending user input request count when non-zero', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ pendingUserInputRequestCount: 2 }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('Pending User Input Requests: 2');
  });

  it('omits pending user input line when count is zero', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('Pending User Input Requests');
  });

  it('includes active bridge job count when non-zero', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ activeBridgeJobCount: 4 }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('Active Bridge Jobs: 4');
  });

  it('omits active bridge jobs line when count is zero', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('Active Bridge Jobs');
  });

  it('includes workspace support indicator for skills', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        skillSummaries: [
          { id: 's1', name: 'ws-skill', description: 'WS skill', capabilities: ['test'], workspaceSupport: 'required' },
        ],
      }),
    );
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('workspace: required');
  });

  it('omits workspace indicator for skills with workspaceSupport=none', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(
      makeInput({
        skillSummaries: [
          { id: 's1', name: 'simple', description: 'Simple skill', capabilities: ['test'], workspaceSupport: 'none' },
        ],
      }),
    );
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('workspace:');
  });

  it('shows not_configured state for sync when disabled', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toMatch(/Sync.*not_configured/i);
  });

  it('includes onboarding stage in formatted output', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ onboardingStage: 'environment_ready' }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('Onboarding: environment_ready');
  });

  it('includes locale in formatted output', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ locale: 'es' }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('Language: es');
  });

  it('includes pending approval count when non-zero in formatted output', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ pendingApprovalCount: 3 }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('Pending Approvals: 3');
  });

  it('omits pending approvals line when count is zero', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ pendingApprovalCount: 0 }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('Pending Approvals');
  });

  it('includes Connected MCP Servers section when servers are present', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      mcpServers: [
        { serverId: 'srv-1', serverName: 'GitHub', status: 'connected', toolCount: 3 },
      ],
    }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('### Connected MCP Servers');
    expect(text).toContain('GitHub [connected] (3 tools)');
  });

  it('omits MCP Servers section when no servers connected', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('### Connected MCP Servers');
  });

  it('includes filesystem handle count in formatted output', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ filesystemHandleCount: 5 }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('Filesystem Handles: 5 granted');
  });

  it('omits filesystem handles line when count is zero', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('Filesystem Handles');
  });

  it('includes scheduled task count in formatted output', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({ schedulerTaskCount: 2 }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('Scheduled Tasks: 2 active');
  });

  it('omits scheduled tasks line when count is zero', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('Scheduled Tasks');
  });

  it('includes Bridge entry in formatted output', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('Bridge:');
  });

  it('includes bridge version and capabilities when connected', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeVersion: '1.2.0',
      bridgeCapabilities: ['mcp_proxy', 'filesystem'],
      bridgePort: 47832,
      bridgeSessionValid: true,
    }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('Bridge:');
    expect(text).toContain('[active]');
    expect(text).toContain('1.2.0');
    expect(text).toContain('Bridge Port: 47832');
    expect(text).toContain('mcp_proxy');
  });

  it('does not include bridge port line when bridge is not connected', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'not_installed',
    }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('Bridge Port');
    expect(text).not.toContain('Bridge Capabilities');
  });

  it('includes tool installation and command execution lines when bridge connected with system_tools', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeVersion: '2.0.0',
      bridgeCapabilities: ['system_info', 'system_tools'],
      bridgePort: 47832,
      bridgeSessionValid: true,
    }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('Tool Installation: available (requires authorization)');
    expect(text).toContain('Command Execution: available (requires authorization)');
  });

  it('does not include tool installation line when bridge not connected', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('Tool Installation');
    expect(text).not.toContain('Command Execution');
  });

  it('includes OS info source as bridge when bridge has system_info', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info'],
      bridgePort: 47832,
      bridgeSessionValid: true,
    }));
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('OS Info Source: bridge');
  });

  it('includes OS info source as browser_fallback when no bridge', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('OS Info Source: browser_fallback');
  });
});

describe('resolveOnboardingStage', () => {
  it('returns onboarding_complete when completed is true', () => {
    expect(
      resolveOnboardingStage({ completed: true, onboardingFlow: { stage: 'provider_configured' } }),
    ).toBe('onboarding_complete');
  });

  it('returns environment_ready from onboardingFlow.stage', () => {
    expect(
      resolveOnboardingStage({ completed: false, onboardingFlow: { stage: 'environment_ready' } }),
    ).toBe('environment_ready');
  });

  it('returns provider_configured from onboardingFlow.stage', () => {
    expect(
      resolveOnboardingStage({ completed: false, onboardingFlow: { stage: 'provider_configured' } }),
    ).toBe('provider_configured');
  });

  it('returns environment_initializing from onboardingFlow.stage', () => {
    expect(
      resolveOnboardingStage({ completed: false, onboardingFlow: { stage: 'environment_initializing' } }),
    ).toBe('environment_initializing');
  });

  it('returns not_started when flow is empty object', () => {
    expect(resolveOnboardingStage({ completed: false, onboardingFlow: {} })).toBe('not_started');
  });

  it('returns not_started when bootstrapDefinition is null', () => {
    expect(resolveOnboardingStage(null)).toBe('not_started');
  });

  it('returns not_started when bootstrapDefinition is undefined', () => {
    expect(resolveOnboardingStage(undefined)).toBe('not_started');
  });

  it('returns not_started when onboardingFlow is missing', () => {
    expect(resolveOnboardingStage({ completed: false })).toBe('not_started');
  });
});
