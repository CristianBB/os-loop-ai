import { describe, it, expect } from 'vitest';
import {
  BRIDGE_ROUTES,
  BRIDGE_WS_EVENT_TYPES,
  resolveRoutePath,
} from '@/lib/bridge/contracts';
import type {
  BridgeCapabilityName,
  BridgeSystemInfoResponse,
  BridgeSystemToolEntry,
  BridgeSystemLocateRequest,
  BridgeSystemInstallRequest,
  BridgeSystemExecuteRequest,
  BridgeCommandRunSummary,
  BridgeCommandRunDetail,
  BridgeCommandTerminateResponse,
} from '@/lib/bridge/contracts';
import { makeBridgeSystemInfoResponse, makeBridgeSystemToolEntry } from '../bridge-test-helpers';

// --- Capability list ---

describe('BridgeCapabilityName includes system capabilities', () => {
  it('covers all 7 capability names', () => {
    const allCapabilities: BridgeCapabilityName[] = [
      'mcp_proxy', 'filesystem', 'awake', 'system_info', 'system_tools', 'health', 'version',
    ];
    expect(allCapabilities).toHaveLength(7);
  });
});

// --- System routes ---

describe('Bridge system routes', () => {
  it('has correct system info route', () => {
    expect(BRIDGE_ROUTES.SYSTEM_INFO.method).toBe('GET');
    expect(BRIDGE_ROUTES.SYSTEM_INFO.path).toBe('/api/v1/system/info');
  });

  it('has correct system tools routes', () => {
    expect(BRIDGE_ROUTES.SYSTEM_TOOLS_LIST.method).toBe('GET');
    expect(BRIDGE_ROUTES.SYSTEM_TOOLS_LIST.path).toBe('/api/v1/system/tools');

    expect(BRIDGE_ROUTES.SYSTEM_TOOLS_LOCATE.method).toBe('POST');
    expect(BRIDGE_ROUTES.SYSTEM_TOOLS_LOCATE.path).toBe('/api/v1/system/tools/locate');

    expect(BRIDGE_ROUTES.SYSTEM_TOOLS_INSTALL.method).toBe('POST');
    expect(BRIDGE_ROUTES.SYSTEM_TOOLS_INSTALL.path).toBe('/api/v1/system/tools/install');
  });

  it('has correct system commands routes', () => {
    expect(BRIDGE_ROUTES.SYSTEM_COMMANDS_EXECUTE.method).toBe('POST');
    expect(BRIDGE_ROUTES.SYSTEM_COMMANDS_EXECUTE.path).toBe('/api/v1/system/commands/execute');

    expect(BRIDGE_ROUTES.SYSTEM_COMMANDS_RUNS.method).toBe('GET');
    expect(BRIDGE_ROUTES.SYSTEM_COMMANDS_RUNS.path).toBe('/api/v1/system/commands/runs');

    expect(BRIDGE_ROUTES.SYSTEM_COMMAND_RUN.method).toBe('GET');
    expect(BRIDGE_ROUTES.SYSTEM_COMMAND_RUN.path).toBe('/api/v1/system/commands/runs/:runId');

    expect(BRIDGE_ROUTES.SYSTEM_COMMAND_TERMINATE.method).toBe('POST');
    expect(BRIDGE_ROUTES.SYSTEM_COMMAND_TERMINATE.path).toBe('/api/v1/system/commands/runs/:runId/terminate');
  });

  it('resolves runId param in system command routes', () => {
    const resolved = resolveRoutePath(BRIDGE_ROUTES.SYSTEM_COMMAND_RUN, { runId: 'run-abc' });
    expect(resolved).toBe('/api/v1/system/commands/runs/run-abc');

    const terminateResolved = resolveRoutePath(BRIDGE_ROUTES.SYSTEM_COMMAND_TERMINATE, { runId: 'run-xyz' });
    expect(terminateResolved).toBe('/api/v1/system/commands/runs/run-xyz/terminate');
  });
});

// --- WebSocket event types ---

describe('Bridge system WebSocket event types', () => {
  it('has exactly 22 event types', () => {
    expect(BRIDGE_WS_EVENT_TYPES).toHaveLength(22);
  });

  it('includes all system tool events', () => {
    expect(BRIDGE_WS_EVENT_TYPES).toContain('system.tool.inventory.updated');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('system.tool.install.started');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('system.tool.install.progress');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('system.tool.install.completed');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('system.tool.install.failed');
  });

  it('includes all system command events', () => {
    expect(BRIDGE_WS_EVENT_TYPES).toContain('system.command.started');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('system.command.stdout');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('system.command.stderr');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('system.command.completed');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('system.command.failed');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('system.command.terminated');
  });
});

// --- Contract type shapes ---

describe('System contract type shapes', () => {
  it('system info response has correct shape', () => {
    const info = makeBridgeSystemInfoResponse();
    expect(info.os.platform).toBe('macos');
    expect(info.os.arch).toBe('arm64');
    expect(info.os.version).toBe('14.2.1');
    expect(info.shell.defaultShell).toBe('/bin/zsh');
    expect(info.packageManagers).toHaveLength(2);
    expect(info.packageManagers[0].name).toBe('brew');
    expect(info.packageManagers[0].available).toBe(true);
  });

  it('system info response round-trips through JSON', () => {
    const original = makeBridgeSystemInfoResponse();
    const roundTripped = JSON.parse(JSON.stringify(original)) as BridgeSystemInfoResponse;
    expect(roundTripped).toEqual(original);
  });

  it('system tool entry has correct shape', () => {
    const tool = makeBridgeSystemToolEntry();
    expect(tool.id).toBe('git');
    expect(tool.displayName).toBe('Git');
    expect(tool.status).toBe('installed');
    expect(tool.version).toBe('2.43.0');
    expect(tool.path).toBe('/usr/bin/git');
    expect(tool.source).toBe('path');
  });

  it('locate request has toolNames array', () => {
    const req: BridgeSystemLocateRequest = { toolNames: ['git', 'node'] };
    expect(req.toolNames).toHaveLength(2);
  });

  it('install request has correct structure', () => {
    const req: BridgeSystemInstallRequest = {
      toolId: 'ripgrep',
      displayName: 'ripgrep',
      installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ripgrep' },
      requestedVersion: null,
      reason: 'needed for search',
      requestId: 'req-001',
    };
    expect(req.installMethod.kind).toBe('package_manager');
    expect(req.installMethod.packageManager).toBe('brew');
  });

  it('execute request has correct structure', () => {
    const req: BridgeSystemExecuteRequest = {
      command: 'ls',
      args: ['-la'],
      workingDirectory: '/tmp',
      env: { PATH: '/usr/bin' },
      reason: 'list files',
      requestId: 'req-002',
      timeoutMs: 300000,
    };
    expect(req.command).toBe('ls');
    expect(req.args).toEqual(['-la']);
    expect(req.timeoutMs).toBe(300000);
  });

  it('command run summary has correct structure', () => {
    const run: BridgeCommandRunSummary = {
      runId: 'run-001',
      kind: 'command',
      status: 'completed',
      startedAt: '2026-03-26T12:00:00.000Z',
      finishedAt: '2026-03-26T12:00:01.000Z',
      requestId: 'req-001',
      summary: { command: 'ls', toolId: null },
    };
    expect(run.kind).toBe('command');
    expect(run.summary.command).toBe('ls');
  });

  it('command run detail has stdout/stderr', () => {
    const detail: BridgeCommandRunDetail = {
      runId: 'run-001',
      kind: 'command',
      status: 'completed',
      startedAt: '2026-03-26T12:00:00.000Z',
      finishedAt: '2026-03-26T12:00:01.000Z',
      requestId: 'req-001',
      command: { command: 'echo', args: ['hello'] },
      exitCode: 0,
      stdout: 'hello\n',
      stderr: '',
      toolId: null,
    };
    expect(detail.stdout).toBe('hello\n');
    expect(detail.exitCode).toBe(0);
  });

  it('terminate response has terminated flag', () => {
    const resp: BridgeCommandTerminateResponse = { terminated: true };
    expect(resp.terminated).toBe(true);
  });
});
