import { describe, it, expect } from 'vitest';
import {
  buildRuntimeCapabilitySnapshot,
  formatCapabilitySnapshotForPrompt,
} from '@/lib/runtime/runtime-capability-snapshot';
import type { RuntimeCapabilitySnapshotInput } from '@/lib/runtime/runtime-capability-snapshot';
import type { LlmProvider, LlmProviderCapabilities, LlmResponseChunk, LlmResponse, NormalizedMessage, ToolDefinition } from '@/types';
import { buildCoreAgentPrompt } from '@/lib/runtime/core-agent-prompt';
import { computeBridgeRecommendation } from '@/lib/bridge/recommendation/bridge-recommendation';
import { BRIDGE_DOWNLOAD_URLS } from '@/lib/bridge/contracts/protocol';
import { makeAgentSettings } from '../../runtime/runtime-test-helpers';

function makeMockProvider(): LlmProvider {
  return {
    id: 'openai',
    name: 'OpenAI',
    capabilities: {
      streaming: true,
      functionCalling: true,
      structuredOutput: true,
      vision: true,
      maxContextTokens: 128000,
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
  };
}

function makeInput(overrides: Partial<RuntimeCapabilitySnapshotInput> = {}): RuntimeCapabilitySnapshotInput {
  return {
    llmProvider: makeMockProvider(),
    settings: makeAgentSettings(),
    toolSummaries: [],
    skillSummaries: [],
    memoryCount: 0,
    hasApiKey: true,
    vaultHasSecrets: false,
    onboardingStage: 'onboarding_complete',
    locale: 'en',
    pendingApprovalCount: 0,
    ...overrides,
  };
}

describe('Bridge Agent Awareness Integration', () => {
  it('capability snapshot includes bridge state when bridge is connected', () => {
    const snapshot = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeVersion: '2.0.0',
      bridgeCapabilities: ['mcp_proxy', 'awake', 'filesystem'],
      bridgePort: 47832,
      bridgeSessionValid: true,
    }));

    expect(snapshot.bridge.state).toBe('active');
    expect(snapshot.bridgeConnected).toBe(true);
    expect(snapshot.bridgeVersion).toBe('2.0.0');
    expect(snapshot.bridgeCapabilities).toEqual(['mcp_proxy', 'awake', 'filesystem']);
    expect(snapshot.discoveryPort).toBe(47832);

    const prompt = formatCapabilitySnapshotForPrompt(snapshot);
    expect(prompt).toContain('Bridge: [active]');
    expect(prompt).toContain('2.0.0');
    expect(prompt).toContain('Bridge Port: 47832');
  });

  it('recommendation returns required for incompatible MCP server with no bridge', () => {
    const result = computeBridgeRecommendation({
      bridgeStatus: 'not_installed',
      bridgeConnected: false,
      bridgeCapabilities: [],
      mcpServersWithIncompatibility: ['srv-stdio-server'],
      taskRequiresFilesystem: false,
      taskIsLongRunning: false,
      hasFilesystemHandlesGranted: false,
    });

    expect(result.level).toBe('required');
    expect(result.reason).toContain('srv-stdio-server');
    expect(result.reason).toContain('incompatible');
  });

  it('agent prompt includes bridge section', () => {
    const prompt = buildCoreAgentPrompt({
      agentName: 'Loop',
      language: 'en',
      bridgeStatus: 'not_installed',
      bridgeConnected: false,
    });

    expect(prompt).toContain('## OS Loop Bridge');
    expect(prompt).toContain('bridge_get_status');
    expect(prompt).toContain('bridge_get_download_link');
    expect(prompt).toContain('bridge_open_app');
    expect(prompt).toContain('bridge_get_recommendation_for_task');
    expect(prompt).toContain('Not installed on this device');
  });

  it('agent prompt shows connected status when bridge is active', () => {
    const prompt = buildCoreAgentPrompt({
      agentName: 'Loop',
      language: 'en',
      bridgeStatus: 'available',
      bridgeConnected: true,
    });

    expect(prompt).toContain('Connected and active');
  });

  it('OS download links are selected correctly per platform', () => {
    expect(BRIDGE_DOWNLOAD_URLS.macos).toBe(
      'https://downloads.osloop.ai/bridge/latest/osloop-bridge-macos-universal.dmg',
    );
    expect(BRIDGE_DOWNLOAD_URLS.windows).toBe(
      'https://downloads.osloop.ai/bridge/latest/osloop-bridge-windows-x64.msi',
    );
    expect(BRIDGE_DOWNLOAD_URLS.linux).toBe(
      'https://downloads.osloop.ai/bridge/latest/osloop-bridge-linux-x64.AppImage',
    );
  });

  it('agent prompt includes system capabilities section when bridge connected with system_tools', () => {
    const prompt = buildCoreAgentPrompt({
      agentName: 'Loop',
      language: 'en',
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info', 'system_tools'],
    });

    expect(prompt).toContain('### System Capabilities');
    expect(prompt).toContain('system_install_tool');
    expect(prompt).toContain('system_execute_command');
    expect(prompt).toContain('system_list_tools');
    expect(prompt).toContain('system_locate_tools');
    expect(prompt).toContain('system_get_os_info');
  });

  it('agent prompt mentions authorization requirement for system tools', () => {
    const prompt = buildCoreAgentPrompt({
      agentName: 'Loop',
      language: 'en',
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info', 'system_tools'],
    });

    expect(prompt).toContain('authorization');
    expect(prompt).toContain('approval');
  });

  it('agent prompt mentions periodic task approval for system tools', () => {
    const prompt = buildCoreAgentPrompt({
      agentName: 'Loop',
      language: 'en',
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info', 'system_tools'],
    });

    expect(prompt).toContain('Periodic Tasks');
    expect(prompt).toContain('creation or modification');
  });

  it('agent prompt includes bridge-required guidance when bridge not connected', () => {
    const prompt = buildCoreAgentPrompt({
      agentName: 'Loop',
      language: 'en',
      bridgeStatus: 'not_installed',
      bridgeConnected: false,
    });

    expect(prompt).toContain('Bridge Required');
    expect(prompt).toContain('Tool Discovery');
    expect(prompt).toContain('Tool Installation');
    expect(prompt).toContain('Command Execution');
    expect(prompt).toContain('bridge_get_download_link');
  });

  it('agent prompt mentions OS reasoning guidance when bridge connected', () => {
    const prompt = buildCoreAgentPrompt({
      agentName: 'Loop',
      language: 'en',
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info', 'system_tools'],
    });

    expect(prompt).toContain('OS Reasoning');
    expect(prompt).toContain('system_get_os_info');
  });

  it('capability snapshot osInfoSource is reflected in formatted prompt', () => {
    const snapshotBridge = buildRuntimeCapabilitySnapshot(makeInput({
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeCapabilities: ['system_info'],
      bridgePort: 47832,
      bridgeSessionValid: true,
    }));
    const textBridge = formatCapabilitySnapshotForPrompt(snapshotBridge);
    expect(textBridge).toContain('OS Info Source: bridge');

    const snapshotBrowser = buildRuntimeCapabilitySnapshot(makeInput());
    const textBrowser = formatCapabilitySnapshotForPrompt(snapshotBrowser);
    expect(textBrowser).toContain('OS Info Source: browser_fallback');
  });

  it('recommendation returns required for tool install without bridge', () => {
    const result = computeBridgeRecommendation({
      bridgeStatus: 'not_installed',
      bridgeConnected: false,
      bridgeCapabilities: [],
      mcpServersWithIncompatibility: [],
      taskRequiresFilesystem: false,
      taskIsLongRunning: false,
      hasFilesystemHandlesGranted: false,
      taskRequiresToolInstall: true,
      taskRequiresCommandExecution: false,
      taskRequiresLocalToolDiscovery: false,
      taskRequiresOsDetection: false,
    });
    expect(result.level).toBe('required');
  });

  it('recommendation returns required for local tool discovery without bridge', () => {
    const result = computeBridgeRecommendation({
      bridgeStatus: 'not_installed',
      bridgeConnected: false,
      bridgeCapabilities: [],
      mcpServersWithIncompatibility: [],
      taskRequiresFilesystem: false,
      taskIsLongRunning: false,
      hasFilesystemHandlesGranted: false,
      taskRequiresToolInstall: false,
      taskRequiresCommandExecution: false,
      taskRequiresLocalToolDiscovery: true,
      taskRequiresOsDetection: false,
    });
    expect(result.level).toBe('required');
  });

  it('bridge guidance is grounded in runtime state not hardcoded', () => {
    // When bridge is unknown, prompt should not claim it's connected
    const promptUnknown = buildCoreAgentPrompt({
      agentName: 'Loop',
      language: 'en',
      bridgeStatus: 'unknown',
      bridgeConnected: false,
    });
    expect(promptUnknown).not.toContain('Connected and active');
    expect(promptUnknown).not.toContain('Not installed');

    // When bridge is not_running, prompt should say installed but not running
    const promptNotRunning = buildCoreAgentPrompt({
      agentName: 'Loop',
      language: 'en',
      bridgeStatus: 'not_running',
      bridgeConnected: false,
    });
    expect(promptNotRunning).toContain('Installed but not running');
    expect(promptNotRunning).toContain('bridge_open_app');
  });
});
