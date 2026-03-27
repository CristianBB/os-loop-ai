import { describe, it, expect } from 'vitest';
import { buildCoreAgentPrompt } from '@/lib/runtime/core-agent-prompt';

const BASE_PARAMS = {
  agentName: 'TestAgent',
  language: 'en',
};

describe('buildCoreAgentPrompt — bridge recipe awareness', () => {
  it('includes Install Recipes section when bridge connected with tool_install_recipes capability', () => {
    const prompt = buildCoreAgentPrompt({
      ...BASE_PARAMS,
      bridgeConnected: true,
      bridgeCapabilities: ['system_tools', 'system_info', 'tool_install_recipes'],
    });

    expect(prompt).toContain('Install Recipes');
    expect(prompt).toContain('system_list_install_recipes');
    expect(prompt).toContain('system_resolve_install_recipe');
    expect(prompt).toContain('installSource');
  });

  it('mentions recipe-first flow when tool_install_recipes is available', () => {
    const prompt = buildCoreAgentPrompt({
      ...BASE_PARAMS,
      bridgeConnected: true,
      bridgeCapabilities: ['system_tools', 'system_info', 'tool_install_recipes'],
    });

    expect(prompt).toMatch(/recipe/i);
    expect(prompt).toMatch(/curated/i);
  });

  it('mentions custom-only when system_tools present but tool_install_recipes absent', () => {
    const prompt = buildCoreAgentPrompt({
      ...BASE_PARAMS,
      bridgeConnected: true,
      bridgeCapabilities: ['system_tools', 'system_info'],
    });

    expect(prompt).toMatch(/custom/i);
    expect(prompt).not.toContain('system_list_install_recipes');
    expect(prompt).not.toContain('system_resolve_install_recipe');
  });

  it('mentions install recipes in Bridge Required section when bridge not connected', () => {
    const prompt = buildCoreAgentPrompt({
      ...BASE_PARAMS,
      bridgeConnected: false,
    });

    expect(prompt).toContain('Bridge Required');
    expect(prompt).toMatch(/recipe/i);
  });

  it('does not include install or recipe content when system_tools is absent', () => {
    const prompt = buildCoreAgentPrompt({
      ...BASE_PARAMS,
      bridgeConnected: true,
      bridgeCapabilities: ['mcp_proxy', 'filesystem'],
    });

    expect(prompt).not.toContain('system_list_install_recipes');
    expect(prompt).not.toContain('system_resolve_install_recipe');
    expect(prompt).not.toContain('Install Recipes');
    expect(prompt).not.toContain('Tool Installation');
  });

  it('explains the fixed configured port and reconnect model', () => {
    const prompt = buildCoreAgentPrompt({
      ...BASE_PARAMS,
      bridgeConnected: false,
    });

    expect(prompt).toMatch(/configured port/i);
    expect(prompt).toMatch(/47832/);
    expect(prompt).toMatch(/no port scanning/i);
    expect(prompt).toMatch(/auto reconnect/i);
    expect(prompt).toMatch(/manual disconnect/i);
  });
});
