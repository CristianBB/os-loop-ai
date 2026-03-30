import { describe, it, expect } from 'vitest';
import { buildGatedAction } from '@/lib/runtime/agent-runtime-engine';

describe('buildGatedAction', () => {
  it('includes installSource recipe in systemInstallProposal', () => {
    const result = buildGatedAction('call-1', 'system_install_tool', {
      toolId: 'ripgrep',
      displayName: 'ripgrep',
      installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ripgrep' },
      requestedVersion: null,
      reason: 'search tool',
      installSource: 'recipe',
    });

    const proposal = result.systemInstallProposal as Record<string, unknown>;
    expect(proposal).toBeDefined();
    expect(proposal.installSource).toBe('recipe');
    expect(proposal.toolId).toBe('ripgrep');
  });

  it('includes installSource custom in systemInstallProposal', () => {
    const result = buildGatedAction('call-2', 'system_install_tool', {
      toolId: 'my-tool',
      displayName: 'My Tool',
      installMethod: { kind: 'shell_command', command: 'curl install.sh | sh' },
      reason: 'needed',
      installSource: 'custom',
    });

    const proposal = result.systemInstallProposal as Record<string, unknown>;
    expect(proposal).toBeDefined();
    expect(proposal.installSource).toBe('custom');
  });

  it('sets installSource to null when absent from args', () => {
    const result = buildGatedAction('call-3', 'system_install_tool', {
      toolId: 'ripgrep',
      displayName: 'ripgrep',
      installMethod: { kind: 'package_manager', command: 'brew install ripgrep' },
      reason: 'search tool',
    });

    const proposal = result.systemInstallProposal as Record<string, unknown>;
    expect(proposal).toBeDefined();
    expect(proposal.installSource).toBeNull();
  });

  it('does not add systemInstallProposal for non-install tools', () => {
    const result = buildGatedAction('call-4', 'system_execute_command', {
      command: 'ls',
      args: ['-la'],
      reason: 'list files',
    });

    expect(result.systemInstallProposal).toBeUndefined();
    expect(result.systemCommandProposal).toBeDefined();
  });
});
