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
        skillSummaries: [{ id: 's1', name: 'summarize', description: 'Summarize text', capabilities: ['text'] }],
      }),
    );
    expect(snapshot.skills).toHaveLength(1);
    expect(snapshot.skills[0].name).toBe('summarize');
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
        skillSummaries: [{ id: 's1', name: 'summarize', description: 'Summarize text', capabilities: ['text', 'analysis'] }],
      }),
    );
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('summarize');
    expect(text).toContain('text, analysis');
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
