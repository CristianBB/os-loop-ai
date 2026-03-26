import { describe, it, expect } from 'vitest';
import { createCapabilityFirewall } from '@/lib/mcp-server/firewall/capability-firewall';
import type { FirewallRule } from '@/lib/mcp-server/core/mcp-server-types';

describe('createCapabilityFirewall', () => {
  it('allows tools in the allowlist', () => {
    const fw = createCapabilityFirewall({
      allowedTools: new Set(['osloop.search_memory', 'osloop.run_skill']),
      allowedResources: new Set(),
    });

    const result = fw.checkToolAccess('osloop.search_memory');
    expect(result.allowed).toBe(true);
  });

  it('blocks tools not in the allowlist', () => {
    const fw = createCapabilityFirewall({
      allowedTools: new Set(['osloop.search_memory']),
      allowedResources: new Set(),
    });

    const result = fw.checkToolAccess('osloop.run_skill');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('not in allowlist');
  });

  it('blocks tools starting with mcp_ to prevent external MCP chaining', () => {
    const fw = createCapabilityFirewall({
      allowedTools: new Set(['mcp_github_list_prs']),
      allowedResources: new Set(),
    });

    const result = fw.checkToolAccess('mcp_github_list_prs');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('external MCP');
  });

  it('allows resources in the allowlist', () => {
    const fw = createCapabilityFirewall({
      allowedTools: new Set(),
      allowedResources: new Set(['memory://recent']),
    });

    const result = fw.checkResourceAccess('memory://recent');
    expect(result.allowed).toBe(true);
  });

  it('blocks resources not in the allowlist', () => {
    const fw = createCapabilityFirewall({
      allowedTools: new Set(),
      allowedResources: new Set(['memory://recent']),
    });

    const result = fw.checkResourceAccess('skills://installed');
    expect(result.allowed).toBe(false);
  });

  it('blocks vault:// resource URIs', () => {
    const fw = createCapabilityFirewall({
      allowedTools: new Set(),
      allowedResources: new Set(['vault://secrets']),
    });

    const result = fw.checkResourceAccess('vault://secrets');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('sensitive');
  });

  it('blocks credentials:// resource URIs', () => {
    const fw = createCapabilityFirewall({
      allowedTools: new Set(),
      allowedResources: new Set(['credentials://api-key']),
    });

    const result = fw.checkResourceAccess('credentials://api-key');
    expect(result.allowed).toBe(false);
  });

  it('blocks filesystem:// resource URIs', () => {
    const fw = createCapabilityFirewall({
      allowedTools: new Set(),
      allowedResources: new Set(['filesystem://home']),
    });

    const result = fw.checkResourceAccess('filesystem://home');
    expect(result.allowed).toBe(false);
  });

  it('evaluates custom rules before built-in rules', () => {
    const customRule: FirewallRule = {
      evaluate(request) {
        if (request.name === 'osloop.custom_tool') {
          return { allowed: false, reason: 'Custom rule blocked this' };
        }
        return null;
      },
    };

    const fw = createCapabilityFirewall({
      allowedTools: new Set(['osloop.custom_tool']),
      allowedResources: new Set(),
      customRules: [customRule],
    });

    const result = fw.checkToolAccess('osloop.custom_tool');
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('Custom rule blocked this');
  });

  it('falls through custom rules that return null', () => {
    const customRule: FirewallRule = {
      evaluate() { return null; },
    };

    const fw = createCapabilityFirewall({
      allowedTools: new Set(['osloop.search_memory']),
      allowedResources: new Set(),
      customRules: [customRule],
    });

    const result = fw.checkToolAccess('osloop.search_memory');
    expect(result.allowed).toBe(true);
  });

  it('empty allowlists block everything', () => {
    const fw = createCapabilityFirewall({
      allowedTools: new Set(),
      allowedResources: new Set(),
    });

    expect(fw.checkToolAccess('osloop.search_memory').allowed).toBe(false);
    expect(fw.checkResourceAccess('memory://recent').allowed).toBe(false);
  });
});
