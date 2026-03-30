import { describe, it, expect } from 'vitest';
import {
  buildRuntimeCapabilitySnapshot,
  formatCapabilitySnapshotForPrompt,
} from '@/lib/runtime/runtime-capability-snapshot';
import type { RuntimeCapabilitySnapshotInput } from '@/lib/runtime/runtime-capability-snapshot';
import type { LlmProvider, LlmProviderCapabilities, LlmResponseChunk, LlmResponse, NormalizedMessage, ToolDefinition } from '@/types';
import { makeAgentSettings } from './runtime-test-helpers';

function makeMockProvider(): LlmProvider {
  return {
    id: 'openai',
    name: 'OpenAI',
    capabilities: {
      streaming: true,
      functionCalling: true,
      structuredOutput: true,
      vision: false,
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

describe('Workspace capability awareness integration', () => {
  describe('skill workspace support visibility', () => {
    it('workspace-aware skills show workspaceSupport in snapshot', () => {
      const snapshot = buildRuntimeCapabilitySnapshot(
        makeInput({
          skillSummaries: [
            { id: 's1', name: 'project-tracker', description: 'Track projects', capabilities: ['project'], workspaceSupport: 'required' },
            { id: 's2', name: 'calculator', description: 'Compute things', capabilities: ['math'], workspaceSupport: 'none' },
          ],
        }),
      );
      expect(snapshot.skills).toHaveLength(2);
      expect(snapshot.skills[0].workspaceSupport).toBe('required');
      expect(snapshot.skills[1].workspaceSupport).toBe('none');
    });

    it('formatted prompt shows workspace: required for workspace-aware skills', () => {
      const snapshot = buildRuntimeCapabilitySnapshot(
        makeInput({
          skillSummaries: [
            { id: 's1', name: 'project-tracker', description: 'Track projects', capabilities: [], workspaceSupport: 'required' },
          ],
        }),
      );
      const text = formatCapabilitySnapshotForPrompt(snapshot);
      expect(text).toContain('workspace: required');
      expect(text).toContain('project-tracker');
    });

    it('formatted prompt does not show workspace indicator for workspaceSupport=none', () => {
      const snapshot = buildRuntimeCapabilitySnapshot(
        makeInput({
          skillSummaries: [
            { id: 's1', name: 'calculator', description: 'Math', capabilities: [], workspaceSupport: 'none' },
          ],
        }),
      );
      const text = formatCapabilitySnapshotForPrompt(snapshot);
      expect(text).not.toContain('workspace:');
    });
  });

  describe('active workspace listing', () => {
    it('active workspaces appear in snapshot', () => {
      const snapshot = buildRuntimeCapabilitySnapshot(
        makeInput({
          activeWorkspaces: [
            { workspaceId: 'ws-1', skillId: 's1', skillName: 'project-tracker', name: 'Q2 Launch', status: 'active', currentPhase: 'execution' },
            { workspaceId: 'ws-2', skillId: 's1', skillName: 'project-tracker', name: 'Research', status: 'active', currentPhase: null },
          ],
        }),
      );
      expect(snapshot.activeWorkspaces).toHaveLength(2);
      expect(snapshot.activeWorkspaces[0].name).toBe('Q2 Launch');
      expect(snapshot.activeWorkspaces[0].currentPhase).toBe('execution');
    });

    it('formatted prompt includes Active Workspaces section', () => {
      const snapshot = buildRuntimeCapabilitySnapshot(
        makeInput({
          activeWorkspaces: [
            { workspaceId: 'ws-1', skillId: 's1', skillName: 'project-tracker', name: 'Q2 Launch', status: 'active', currentPhase: 'planning' },
          ],
        }),
      );
      const text = formatCapabilitySnapshotForPrompt(snapshot);
      expect(text).toContain('### Active Workspaces');
      expect(text).toContain('Q2 Launch');
      expect(text).toContain('skill: project-tracker');
      expect(text).toContain('[active]');
      expect(text).toContain('phase: planning');
    });

    it('formatted prompt omits Active Workspaces section when none exist', () => {
      const snapshot = buildRuntimeCapabilitySnapshot(makeInput());
      const text = formatCapabilitySnapshotForPrompt(snapshot);
      expect(text).not.toContain('### Active Workspaces');
    });

    it('paused workspaces are not included when only active ones are queried', () => {
      // This tests the contract: the runtime should only pass active workspaces
      // to the snapshot. Paused/archived are excluded at query time.
      const snapshot = buildRuntimeCapabilitySnapshot(
        makeInput({
          activeWorkspaces: [], // No active workspaces (paused ones filtered at query time)
        }),
      );
      expect(snapshot.activeWorkspaces).toHaveLength(0);
    });
  });

  describe('combined skill and workspace visibility', () => {
    it('shows both workspace-aware skills and their active workspaces', () => {
      const snapshot = buildRuntimeCapabilitySnapshot(
        makeInput({
          skillSummaries: [
            { id: 's1', name: 'project-tracker', description: 'Track projects', capabilities: ['project'], workspaceSupport: 'required' },
          ],
          activeWorkspaces: [
            { workspaceId: 'ws-1', skillId: 's1', skillName: 'project-tracker', name: 'Q2 Launch', status: 'active', currentPhase: 'execution' },
          ],
        }),
      );
      const text = formatCapabilitySnapshotForPrompt(snapshot);
      expect(text).toContain('### Installed Skills');
      expect(text).toContain('project-tracker');
      expect(text).toContain('workspace: required');
      expect(text).toContain('### Active Workspaces');
      expect(text).toContain('Q2 Launch');
    });
  });
});
