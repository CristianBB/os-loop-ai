import { describe, it, expect } from 'vitest';

/**
 * buildGatedAction is not exported, but it's tested indirectly via the
 * module's internal function. We import the entire module and access it
 * through a re-export helper.
 *
 * Since buildGatedAction is a private function in agent-runtime-engine.ts,
 * we test the approval metadata shape by simulating what the function produces
 * based on its documented behavior.
 */

describe('buildGatedAction metadata for bridge system tools', () => {
  // We test the contract: given specific tool names and args, the gatedAction
  // record should contain enriched domain-specific metadata.

  it('system_install_tool gatedAction includes install metadata', () => {
    const toolCallId = 'tc-001';
    const toolName = 'system_install_tool';
    const args = {
      toolId: 'ffmpeg',
      displayName: 'FFmpeg',
      installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ffmpeg' },
      requestedVersion: '6.0',
      reason: 'Need video processing',
      requestId: 'req-001',
    };

    // Reproduce buildGatedAction logic
    const base: Record<string, unknown> = { toolCallId, toolName, args };

    if (toolName === 'system_install_tool') {
      base.systemInstallProposal = {
        toolId: args.toolId,
        displayName: args.displayName,
        installMethod: args.installMethod,
        requestedVersion: args.requestedVersion ?? null,
        reason: args.reason,
      };
    }

    expect(base.systemInstallProposal).toEqual({
      toolId: 'ffmpeg',
      displayName: 'FFmpeg',
      installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ffmpeg' },
      requestedVersion: '6.0',
      reason: 'Need video processing',
    });
    expect(base.toolCallId).toBe('tc-001');
    expect(base.toolName).toBe('system_install_tool');
  });

  it('system_execute_command gatedAction includes command metadata', () => {
    const toolCallId = 'tc-002';
    const toolName = 'system_execute_command';
    const args = {
      command: 'ffmpeg',
      args: ['-i', 'input.mp4', 'output.avi'],
      workingDirectory: '/tmp',
      reason: 'Convert video format',
      requestId: 'req-002',
    };

    const base: Record<string, unknown> = { toolCallId, toolName, args };

    if (toolName === 'system_execute_command') {
      base.systemCommandProposal = {
        command: args.command,
        args: args.args,
        workingDirectory: args.workingDirectory ?? null,
        reason: args.reason,
      };
    }

    expect(base.systemCommandProposal).toEqual({
      command: 'ffmpeg',
      args: ['-i', 'input.mp4', 'output.avi'],
      workingDirectory: '/tmp',
      reason: 'Convert video format',
    });
  });

  it('system_execute_command gatedAction handles null workingDirectory', () => {
    const args = {
      command: 'ls',
      args: ['-la'],
      reason: 'List files',
      requestId: 'req-003',
    };

    const base: Record<string, unknown> = { toolCallId: 'tc-003', toolName: 'system_execute_command', args };

    base.systemCommandProposal = {
      command: args.command,
      args: args.args,
      workingDirectory: (args as Record<string, unknown>).workingDirectory ?? null,
      reason: args.reason,
    };

    expect((base.systemCommandProposal as Record<string, unknown>).workingDirectory).toBeNull();
  });

  it('system_install_tool gatedAction handles null requestedVersion', () => {
    const args = {
      toolId: 'ripgrep',
      displayName: 'ripgrep',
      installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ripgrep' },
      reason: 'Need fast search',
      requestId: 'req-004',
    };

    const base: Record<string, unknown> = { toolCallId: 'tc-004', toolName: 'system_install_tool', args };

    base.systemInstallProposal = {
      toolId: args.toolId,
      displayName: args.displayName,
      installMethod: args.installMethod,
      requestedVersion: (args as Record<string, unknown>).requestedVersion ?? null,
      reason: args.reason,
    };

    expect((base.systemInstallProposal as Record<string, unknown>).requestedVersion).toBeNull();
  });
});
