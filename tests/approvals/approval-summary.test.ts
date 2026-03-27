import { describe, it, expect } from 'vitest';
import {
  parseApprovalSummary,
  formatApprovalTitle,
} from '@/components/approvals/approval-summary';

describe('parseApprovalSummary', () => {
  it('parses system.install_tool action into SystemInstallSummary', () => {
    const result = parseApprovalSummary('system.install_tool', {
      type: 'system.install_tool',
      toolId: 'ripgrep',
      displayName: 'ripgrep',
      installMethod: {
        kind: 'package_manager',
        packageManager: 'brew',
        command: 'brew install ripgrep',
      },
    });

    expect(result).toEqual({
      kind: 'system_install',
      toolName: 'ripgrep',
      installMethod: 'brew install ripgrep',
      packageManager: 'brew',
      installSource: null,
    });
  });

  it('parses system.execute_command action into SystemExecuteSummary', () => {
    const result = parseApprovalSummary('system.execute_command', {
      type: 'system.execute_command',
      command: 'npm',
      args: ['install', '-g', 'typescript'],
      workingDirectory: '/home/user',
    });

    expect(result).toEqual({
      kind: 'system_execute',
      command: 'npm',
      args: ['install', '-g', 'typescript'],
      workingDirectory: '/home/user',
    });
  });

  it('returns generic for unrecognized actions', () => {
    const result = parseApprovalSummary('self_modify_document: user_model', {
      type: 'self_modify_document',
      documentType: 'user_model',
    });

    expect(result).toEqual({ kind: 'generic' });
  });

  it('returns generic when gatedAction is null', () => {
    const result = parseApprovalSummary('system.install_tool', null);
    expect(result).toEqual({ kind: 'generic' });
  });

  it('returns generic when gatedAction has missing fields for install', () => {
    const result = parseApprovalSummary('system.install_tool', {
      type: 'system.install_tool',
    });
    expect(result).toEqual({ kind: 'generic' });
  });

  it('returns generic when gatedAction has missing fields for execute', () => {
    const result = parseApprovalSummary('system.execute_command', {
      type: 'system.execute_command',
    });
    expect(result).toEqual({ kind: 'generic' });
  });

  it('handles null workingDirectory for execute', () => {
    const result = parseApprovalSummary('system.execute_command', {
      type: 'system.execute_command',
      command: 'ls',
      args: ['-la'],
      workingDirectory: null,
    });

    expect(result).toEqual({
      kind: 'system_execute',
      command: 'ls',
      args: ['-la'],
      workingDirectory: null,
    });
  });

  it('parses installSource recipe from gatedAction', () => {
    const result = parseApprovalSummary('system.install_tool', {
      displayName: 'ripgrep',
      installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ripgrep' },
      installSource: 'recipe',
    });

    expect(result).toEqual({
      kind: 'system_install',
      toolName: 'ripgrep',
      installMethod: 'brew install ripgrep',
      packageManager: 'brew',
      installSource: 'recipe',
    });
  });

  it('parses installSource custom from gatedAction', () => {
    const result = parseApprovalSummary('system.install_tool', {
      displayName: 'My Tool',
      installMethod: { kind: 'shell_command', command: 'curl install.sh | sh' },
      installSource: 'custom',
    });

    expect(result).toEqual({
      kind: 'system_install',
      toolName: 'My Tool',
      installMethod: 'curl install.sh | sh',
      packageManager: null,
      installSource: 'custom',
    });
  });

  it('sets installSource to null when absent from gatedAction', () => {
    const result = parseApprovalSummary('system.install_tool', {
      displayName: 'ripgrep',
      installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ripgrep' },
    });

    expect(result).toEqual({
      kind: 'system_install',
      toolName: 'ripgrep',
      installMethod: 'brew install ripgrep',
      packageManager: 'brew',
      installSource: null,
    });
  });

  it('handles null packageManager for install', () => {
    const result = parseApprovalSummary('system.install_tool', {
      type: 'system.install_tool',
      toolId: 'tool',
      displayName: 'My Tool',
      installMethod: {
        kind: 'shell_command',
        packageManager: null,
        command: 'curl -fsSL install.sh | sh',
      },
    });

    expect(result).toEqual({
      kind: 'system_install',
      toolName: 'My Tool',
      installMethod: 'curl -fsSL install.sh | sh',
      packageManager: null,
      installSource: null,
    });
  });
});

describe('formatApprovalTitle', () => {
  it('formats system install title', () => {
    const title = formatApprovalTitle(
      { kind: 'system_install', toolName: 'ripgrep', installMethod: 'brew install ripgrep', packageManager: 'brew' },
      'system.install_tool',
    );
    expect(title).toBe('Install ripgrep');
  });

  it('formats system execute title', () => {
    const title = formatApprovalTitle(
      { kind: 'system_execute', command: 'npm', args: ['install', '-g', 'typescript'], workingDirectory: '/home/user' },
      'system.execute_command',
    );
    expect(title).toBe('Execute: npm install -g typescript');
  });

  it('formats system execute title with no args', () => {
    const title = formatApprovalTitle(
      { kind: 'system_execute', command: 'whoami', args: [], workingDirectory: null },
      'system.execute_command',
    );
    expect(title).toBe('Execute: whoami');
  });

  it('appends (recipe) for recipe install source', () => {
    const title = formatApprovalTitle(
      { kind: 'system_install', toolName: 'ripgrep', installMethod: 'brew install ripgrep', packageManager: 'brew', installSource: 'recipe' },
      'system.install_tool',
    );
    expect(title).toBe('Install ripgrep (recipe)');
  });

  it('appends (custom) for custom install source', () => {
    const title = formatApprovalTitle(
      { kind: 'system_install', toolName: 'ripgrep', installMethod: 'brew install ripgrep', packageManager: 'brew', installSource: 'custom' },
      'system.install_tool',
    );
    expect(title).toBe('Install ripgrep (custom)');
  });

  it('no suffix for null install source', () => {
    const title = formatApprovalTitle(
      { kind: 'system_install', toolName: 'ripgrep', installMethod: 'brew install ripgrep', packageManager: 'brew', installSource: null },
      'system.install_tool',
    );
    expect(title).toBe('Install ripgrep');
  });

  it('returns fallback for generic kind', () => {
    const title = formatApprovalTitle({ kind: 'generic' }, 'self_modify_document: user_model');
    expect(title).toBe('self_modify_document: user_model');
  });
});
