import { describe, it, expect } from 'vitest';
import { BRIDGE_EXPLANATION } from '@/lib/bridge/bridge-explanation';
import { BRIDGE_ROUTES, BRIDGE_WS_EVENT_TYPES } from '@/lib/bridge/contracts';
import {
  computeBridgeRecommendation,
  type BridgeRecommendationInput,
} from '@/lib/bridge/recommendation/bridge-recommendation';
import {
  buildRuntimeCapabilitySnapshot,
  formatCapabilitySnapshotForPrompt,
} from '@/lib/runtime/runtime-capability-snapshot';
import { buildCoreAgentPrompt } from '@/lib/runtime/core-agent-prompt';
import type { LlmProvider, LlmResponse, LlmResponseChunk, NormalizedMessage, ToolDefinition } from '@/types';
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
    async generateResponse(): Promise<LlmResponse> {
      return { textContent: '', toolCalls: [], stopReason: 'end_turn' };
    },
    async generateStructuredResponse(): Promise<Record<string, unknown>> {
      return {};
    },
    async *generateResponseStream(): AsyncGenerator<LlmResponseChunk> {
      yield { type: 'done', stopReason: 'end_turn' };
    },
  };
}

describe('Bridge scheduler exclusion (post-removal verification)', () => {
  it('bridge explanation copy excludes scheduler', () => {
    const serialized = JSON.stringify(BRIDGE_EXPLANATION).toLowerCase();
    expect(serialized).not.toContain('scheduler');
    expect(serialized).not.toContain('scheduling');
    expect(serialized).not.toContain('scheduled task');
  });

  it('agent prompt bridge section excludes scheduler', () => {
    const prompt = buildCoreAgentPrompt({
      agentName: 'Loop',
      language: 'en',
      bridgeStatus: 'available',
      bridgeConnected: true,
    });

    const bridgeSectionStart = prompt.indexOf('## OS Loop Bridge');
    const bridgeSectionEnd = prompt.indexOf('\n## ', bridgeSectionStart + 1);
    const bridgeSection = prompt.slice(
      bridgeSectionStart,
      bridgeSectionEnd === -1 ? undefined : bridgeSectionEnd,
    );

    expect(bridgeSection).not.toContain('scheduler');
    expect(bridgeSection).not.toContain('scheduling');
  });

  it('recommendation model returns no scheduler-based reasons', () => {
    const boolCombos = [false, true];
    for (const fs of boolCombos) {
      for (const lr of boolCombos) {
        for (const fh of boolCombos) {
          const input: BridgeRecommendationInput = {
            bridgeStatus: 'unknown',
            bridgeConnected: false,
            bridgeCapabilities: [],
            mcpServersWithIncompatibility: [],
            taskRequiresFilesystem: fs,
            taskIsLongRunning: lr,
            hasFilesystemHandlesGranted: fh,
          };
          const result = computeBridgeRecommendation(input);
          expect(result.reason.toLowerCase()).not.toContain('schedul');
        }
      }
    }
  });

  it('capability snapshot excludes scheduler from bridge capabilities', () => {
    const snapshot = buildRuntimeCapabilitySnapshot({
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
      bridgeStatus: 'available',
      bridgeConnected: true,
      bridgeVersion: '2.0.0',
      bridgeCapabilities: ['mcp_proxy', 'awake', 'filesystem', 'health', 'version'],
      bridgePort: 47832,
      bridgeSessionValid: true,
    });

    for (const cap of snapshot.bridgeCapabilities) {
      expect(cap).not.toBe('scheduler');
    }
    expect(snapshot.bridge.detail.toLowerCase()).not.toContain('scheduler');

    const formatted = formatCapabilitySnapshotForPrompt(snapshot);
    const bridgeLines = formatted
      .split('\n')
      .filter((l) => l.toLowerCase().includes('bridge'));
    for (const line of bridgeLines) {
      expect(line.toLowerCase()).not.toContain('scheduler');
    }
  });

  it('bridge contract types exclude scheduler routes and events', () => {
    const routeKeys = Object.keys(BRIDGE_ROUTES);
    for (const key of routeKeys) {
      expect(key.startsWith('SCHEDULER_')).toBe(false);
    }

    expect(BRIDGE_WS_EVENT_TYPES).toHaveLength(22);
    for (const eventType of BRIDGE_WS_EVENT_TYPES) {
      expect(eventType.startsWith('scheduler.')).toBe(false);
    }
  });
});
