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
});
