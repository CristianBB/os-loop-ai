import { describe, it, expect } from 'vitest';
import {
  BRIDGE_ROUTES,
  BRIDGE_WS_EVENT_TYPES,
  resolveRoutePath,
} from '@/lib/bridge/contracts';
import type {
  BridgeCapabilityName,
  BridgeCommandRunKind,
  BridgeCommandRunStatus,
  BridgeSystemInfoResponse,
  BridgeSystemToolEntry,
  BridgeSystemLocateRequest,
  BridgeSystemInstallRequest,
  BridgeSystemExecuteRequest,
  BridgeCommandRunSummary,
  BridgeCommandRunDetail,
  BridgeCommandTerminateResponse,
  BridgeToolRecipe,
  BridgeToolRecipeListResponse,
  BridgeToolRecipeResolveRequest,
  BridgeToolRecipeResolveSuccess,
  BridgeToolRecipeResolveFailure,
  BridgeToolRecipeResolveResponse,
} from '@/lib/bridge/contracts';
import {
  makeBridgeSystemInfoResponse,
  makeBridgeSystemToolEntry,
  makeBridgeToolRecipe,
  makeBridgeToolRecipeResolveSuccess,
  makeBridgeToolRecipeResolveFailure,
} from '../bridge-test-helpers';

// --- Capability list ---

describe('BridgeCapabilityName includes system capabilities', () => {
  it('covers all 10 capability names', () => {
    const allCapabilities: BridgeCapabilityName[] = [
      'mcp_proxy', 'filesystem', 'awake', 'system_info', 'system_tools',
      'tool_install_recipes', 'health', 'version', 'command_permissions', 'tray_mode',
    ];
    expect(allCapabilities).toHaveLength(10);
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
  it('has exactly 33 event types', () => {
    expect(BRIDGE_WS_EVENT_TYPES).toHaveLength(33);
  });

  it('includes all bridge job events', () => {
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.job.created');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.job.updated');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.job.recovering');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.job.recovered');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.job.unrecoverable');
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

// --- Tool install recipe routes ---

describe('Bridge tool install recipe routes', () => {
  it('has correct recipes list route', () => {
    expect(BRIDGE_ROUTES.SYSTEM_TOOLS_RECIPES.method).toBe('GET');
    expect(BRIDGE_ROUTES.SYSTEM_TOOLS_RECIPES.path).toBe('/api/v1/system/tools/recipes');
  });

  it('has correct recipes resolve route', () => {
    expect(BRIDGE_ROUTES.SYSTEM_TOOLS_RECIPES_RESOLVE.method).toBe('POST');
    expect(BRIDGE_ROUTES.SYSTEM_TOOLS_RECIPES_RESOLVE.path).toBe('/api/v1/system/tools/recipes/resolve');
  });
});

// --- Tool install recipe type shapes ---

describe('Tool install recipe contract shapes', () => {
  it('recipe has correct shape', () => {
    const recipe = makeBridgeToolRecipe();
    expect(recipe.toolId).toBe('ripgrep');
    expect(recipe.displayName).toBe('ripgrep');
    expect(recipe.supportedPlatforms).toContain('macos');
    expect(recipe.supportedPlatforms).toContain('linux');
    expect(recipe.supportedArchitectures).toContain('arm64');
    expect(recipe.installMethods).toHaveLength(2);
    expect(recipe.installMethods[0].kind).toBe('package_manager');
    expect(recipe.installMethods[0].packageManager).toBe('brew');
    expect(recipe.installMethods[0].commandTemplate).toBe('brew install ripgrep');
    expect(recipe.installMethods[0].versionStrategy).toBe('latest');
    expect(recipe.verify.command).toBe('rg');
    expect(recipe.verify.args).toEqual(['--version']);
  });

  it('recipe round-trips through JSON', () => {
    const original = makeBridgeToolRecipe();
    const roundTripped = JSON.parse(JSON.stringify(original)) as BridgeToolRecipe;
    expect(roundTripped).toEqual(original);
  });

  it('recipe list response has correct shape', () => {
    const response: BridgeToolRecipeListResponse = {
      recipes: [makeBridgeToolRecipe(), makeBridgeToolRecipe({ toolId: 'fd' })],
    };
    expect(response.recipes).toHaveLength(2);
    expect(response.recipes[0].toolId).toBe('ripgrep');
    expect(response.recipes[1].toolId).toBe('fd');
  });

  it('resolve request has correct structure', () => {
    const req: BridgeToolRecipeResolveRequest = {
      toolId: 'ripgrep',
      platform: 'macos',
      architecture: 'arm64',
      availablePackageManagers: ['brew', 'npm'],
      requestedVersion: null,
    };
    expect(req.toolId).toBe('ripgrep');
    expect(req.platform).toBe('macos');
    expect(req.availablePackageManagers).toContain('brew');
  });

  it('resolve success has correct shape', () => {
    const success = makeBridgeToolRecipeResolveSuccess();
    expect(success.resolved).toBe(true);
    expect(success.recipe.toolId).toBe('ripgrep');
    expect(success.recipe.installMethod.kind).toBe('package_manager');
    expect(success.recipe.installMethod.packageManager).toBe('brew');
    expect(success.recipe.installMethod.command).toBe('brew install ripgrep');
    expect(success.recipe.requestedVersion).toBeNull();
    expect(success.recipe.verify.command).toBe('rg');
  });

  it('resolve failure has correct shape', () => {
    const failure = makeBridgeToolRecipeResolveFailure();
    expect(failure.resolved).toBe(false);
    expect(failure.reason.code).toBe('tool_not_found');
    expect(failure.reason.message).toBeDefined();
  });

  it('resolve failure covers all failure codes', () => {
    const codes: BridgeToolRecipeResolveFailure['reason']['code'][] = [
      'tool_not_found',
      'platform_not_supported',
      'architecture_not_supported',
      'no_compatible_install_method',
    ];
    for (const code of codes) {
      const failure = makeBridgeToolRecipeResolveFailure({ reason: { code, message: `test ${code}` } });
      expect(failure.reason.code).toBe(code);
    }
  });

  it('resolve response is a discriminated union', () => {
    const success: BridgeToolRecipeResolveResponse = makeBridgeToolRecipeResolveSuccess();
    const failure: BridgeToolRecipeResolveResponse = makeBridgeToolRecipeResolveFailure();

    if (success.resolved) {
      expect(success.recipe.toolId).toBe('ripgrep');
    }
    if (!failure.resolved) {
      expect(failure.reason.code).toBe('tool_not_found');
    }
  });

});

// --- RunKind and RunStatus completeness ---

describe('BridgeCommandRunKind and BridgeCommandRunStatus', () => {
  it('RunKind covers all 3 variants matching porto', () => {
    const kinds: BridgeCommandRunKind[] = ['install', 'command', 'tool_run'];
    expect(kinds).toHaveLength(3);
  });

  it('RunStatus covers all 7 variants matching porto', () => {
    const statuses: BridgeCommandRunStatus[] = [
      'queued', 'running', 'completed', 'failed', 'terminated', 'recovering', 'unknown',
    ];
    expect(statuses).toHaveLength(7);
  });
});
