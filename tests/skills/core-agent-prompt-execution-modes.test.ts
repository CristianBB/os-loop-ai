import { describe, it, expect } from 'vitest';
import { buildCoreAgentPrompt } from '@/lib/runtime/core-agent-prompt';

describe('Core Agent Prompt — Skill Execution Modes', () => {
  const prompt = buildCoreAgentPrompt({
    agentName: 'TestAgent',
    language: 'en',
  });

  it('contains the Skill Execution Modes section', () => {
    expect(prompt).toContain('## Skill Execution Modes');
  });

  it('describes all three execution modes', () => {
    expect(prompt).toContain('declarative');
    expect(prompt).toContain('flow');
    expect(prompt).toContain('agentic');
  });

  it('explains declarative skills expose tools/capabilities', () => {
    expect(prompt).toMatch(/declarative.*tools|capabilities/is);
  });

  it('explains flow skills execute structured deterministic flows', () => {
    expect(prompt).toMatch(/flow.*deterministic|structured/is);
  });

  it('explains agentic skills run supervised skill-level loops', () => {
    expect(prompt).toMatch(/agentic.*supervised/is);
  });

  it('includes ownership model — runtime owns workspace state', () => {
    expect(prompt).toContain('workspace state');
    expect(prompt).toContain('run state');
    expect(prompt).toContain('checkpoints');
    expect(prompt).toContain('event logs');
    expect(prompt).toContain('approvals');
  });

  it('includes supervision language — not giving away control', () => {
    expect(prompt).toMatch(/not.*giving away control/i);
  });

  it('includes safe operation framing — not uncontrolled autonomous systems', () => {
    expect(prompt).toMatch(/not.*uncontrolled/i);
    expect(prompt).toContain('checkpointed');
    expect(prompt).toContain('resumable');
  });

  it('includes client-first language for agentic skills', () => {
    expect(prompt).toMatch(/client.first.*agentic|agentic.*client.first/is);
  });

  it('includes bridge-aware language for agentic skills', () => {
    expect(prompt).toMatch(/bridge.*agentic|agentic.*bridge/is);
  });

  it('mentions background execution support', () => {
    expect(prompt).toContain('background');
  });

  it('mentions workspace/inbox surfaces for user management', () => {
    expect(prompt).toContain('workspace');
    expect(prompt).toContain('inbox');
  });

  it('updates the Subsystems Skills bullet to reference execution modes', () => {
    // The Subsystems section should now mention execution modes
    const subsystemsIdx = prompt.indexOf('## Subsystems');
    const nextSectionIdx = prompt.indexOf('## ', subsystemsIdx + 1);
    const subsystemsSection = prompt.slice(subsystemsIdx, nextSectionIdx);
    expect(subsystemsSection).toContain('executionMode');
  });

  describe('Skill Execution Result States guidance', () => {
    it('contains guidance for budget_exceeded result state', () => {
      expect(prompt).toContain('budget_exceeded');
    });

    it('contains guidance for paused result state', () => {
      // Must mention paused in the context of skill result communication
      expect(prompt).toMatch(/paused.*checkpoint|checkpoint.*paused/is);
    });

    it('contains guidance for waiting_input result state', () => {
      expect(prompt).toContain('waiting_input');
    });

    it('contains guidance for failed with dirty/recovery state', () => {
      expect(prompt).toMatch(/failed.*recovery|recovery.*failed|dirty.*checkpoint/is);
    });

    it('contains guidance for timeout result state', () => {
      expect(prompt).toMatch(/timeout.*execution|execution.*timeout/is);
    });
  });

  describe('Workspace and Run Semantics guidance', () => {
    it('explains workspace as persistent state container', () => {
      expect(prompt).toMatch(/workspace.*persistent.*state|persistent.*state.*container/is);
    });

    it('explains WorkspaceRun as single execution attempt', () => {
      expect(prompt).toMatch(/WorkspaceRun.*execution.*attempt|run.*single.*execution/is);
    });

    it('mentions checkpoint-based resume creates new run', () => {
      expect(prompt).toMatch(/checkpoint.*new run|retry.*checkpoint.*new/is);
    });
  });

  describe('Timeout Awareness guidance', () => {
    it('mentions sandbox maxExecutionMs timeout for skills', () => {
      expect(prompt).toContain('maxExecutionMs');
    });

    it('cross-references bridge command timeouts', () => {
      expect(prompt).toMatch(/timeout.*bridge|bridge.*timeout/is);
    });
  });

  describe('Role-Based Agentic Skill Behavior guidance', () => {
    it('explains roles as internal phases not separate agents', () => {
      expect(prompt).toMatch(/roles.*not.*separate.*agents|roles.*internal.*phases/is);
    });

    it('mentions supportsRoleBasedExecution flag', () => {
      expect(prompt).toContain('supportsRoleBasedExecution');
    });
  });

  describe('Secret Placeholder Rules in Skill Context', () => {
    it('mentions __OSL_SECRET placeholder for skill bindings', () => {
      // The skill context section should reference the placeholder syntax
      expect(prompt).toMatch(/skill.*__OSL_SECRET|requiredBindings.*vault/is);
    });

    it('mentions missing binding guidance', () => {
      expect(prompt).toMatch(/missing.*binding.*vault|binding.*fails.*vault/is);
    });
  });
});
