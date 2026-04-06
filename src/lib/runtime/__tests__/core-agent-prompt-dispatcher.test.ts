import { describe, it, expect } from 'vitest';
import { buildCoreAgentPrompt } from '../core-agent-prompt';

describe('Core agent prompt — dispatcher handoff rules', () => {
  const prompt = buildCoreAgentPrompt({ agentName: 'TestAgent', language: 'en' });

  it('contains the Skill Dispatcher Handoff section', () => {
    expect(prompt).toContain('## Skill Dispatcher Handoff');
  });

  it('contains MUST NOT continue directive', () => {
    expect(prompt).toContain('MUST NOT continue');
  });

  it('references hasViews field for handoff decision', () => {
    expect(prompt).toContain('hasViews');
  });

  it('contains navigation path pattern /skill/ for handoff', () => {
    expect(prompt).toContain('/skill/{skillId}');
  });

  it('forbids simulating skill workflow after handoff', () => {
    expect(prompt).toContain('MUST NOT simulate');
  });

  it('explains when handoff does NOT apply', () => {
    expect(prompt).toContain('hasViews: false');
  });

  it('instructs agent to check bridge requirement before install', () => {
    expect(prompt).toContain('bridgeRequirement');
  });
});
