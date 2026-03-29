import { describe, it, expect } from 'vitest';
import { buildCoreAgentPrompt } from '@/lib/runtime/core-agent-prompt';

/**
 * Tests that the core agent prompt accurately reflects the runtime's agentic
 * execution model. Every result status the runtime can produce must be
 * mentioned in the prompt so the agent knows how to communicate it.
 */
describe('Core Agent Prompt — Agentic Hardening', () => {
  const prompt = buildCoreAgentPrompt({
    agentName: 'TestAgent',
    language: 'en',
    bridgeStatus: 'available',
    bridgeConnected: true,
    bridgeCapabilities: ['system_tools', 'system_info', 'tool_install_recipes'],
  });

  describe('runtime result states are documented', () => {
    it('mentions budget_exceeded as a possible result', () => {
      expect(prompt).toContain('budget_exceeded');
    });

    it('mentions waiting_input as a possible result', () => {
      expect(prompt).toContain('waiting_input');
    });

    it('mentions paused as a skill run state', () => {
      expect(prompt).toMatch(/paused.*skill|skill.*paused/is);
    });

    it('mentions timeout as a possible failure', () => {
      expect(prompt).toMatch(/timeout.*skill|skill.*timeout|execution.*timeout/is);
    });

    it('mentions recovery and dirty state for failed runs', () => {
      expect(prompt).toMatch(/recovery|recoverable|dirty/i);
    });
  });

  describe('workspace vs run distinction', () => {
    it('explains workspace as persistent container', () => {
      expect(prompt).toMatch(/workspace.*persistent/is);
    });

    it('explains run as single execution attempt', () => {
      expect(prompt).toMatch(/run.*execution.*attempt|single.*execution/is);
    });
  });

  describe('timeout awareness cross-reference', () => {
    it('mentions maxExecutionMs', () => {
      expect(prompt).toContain('maxExecutionMs');
    });
  });

  describe('role-based execution framing', () => {
    it('frames roles as internal phases, not separate agents', () => {
      expect(prompt).toMatch(/roles.*not.*separate.*agents|roles.*internal/is);
    });
  });

  describe('secret placeholder in skill context', () => {
    it('connects skill requiredBindings to secret placeholders', () => {
      expect(prompt).toMatch(/requiredBindings|skill.*binding.*vault/is);
    });
  });
});
