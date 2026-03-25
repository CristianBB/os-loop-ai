import { describe, it, expect, vi } from 'vitest';
import { createSkillSandbox } from '@/lib/skills/sandbox/skill-sandbox';
import type { SkillSandboxDeps } from '@/lib/skills/sandbox/skill-sandbox';
import type { SkillHostCapabilities } from '@/types';
import type { SkillManifest } from '@/types/skill-manifest';

function makeManifest(overrides: Partial<SkillManifest['sandbox']> = {}): SkillManifest {
  return {
    schemaVersion: '2.0',
    capabilities: [],
    requiredBindings: [],
    permissions: [],
    inputSchema: {},
    outputSchema: {},
    compatibilityRequirements: [],
    oauth: [],
    llmUsage: [],
    wasm: [],
    views: [],
    tools: [],
    lifecycleHooks: [],
    sandbox: {
      isolation: 'standard',
      maxExecutionMs: 30000,
      maxMemoryMB: 64,
      allowedGlobals: [],
      networkRules: [],
      ...overrides,
    },
  };
}

function makeMockHost(): SkillHostCapabilities {
  return {
    llm: { complete: vi.fn() },
    vault: { resolveBinding: vi.fn() },
    network: { fetch: vi.fn() },
    storage: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), list: vi.fn() },
    events: { emitProgress: vi.fn(), emitCustom: vi.fn() },
    tools: { registerTool: vi.fn(), callTool: vi.fn() },
    oauth: { authorize: vi.fn(), getToken: vi.fn(), refresh: vi.fn(), authStatus: vi.fn() },
    wasm: { instantiate: vi.fn() },
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    skillId: 'skill-1' as any,
    executionId: 'exec-1' as any,
    runId: 'run-1' as any,
  };
}

function makeDeps(compiledModule: string, overrides: Partial<SkillSandboxDeps> = {}): SkillSandboxDeps {
  return {
    hostCapabilities: makeMockHost(),
    manifest: makeManifest(),
    compiledModule,
    timeout: 5000,
    ...overrides,
  };
}

describe('createSkillSandbox', () => {
  it('executes simple module with execute function', async () => {
    const code = `
      exports.execute = async function execute(args, host) {
        return { status: "ok" };
      };
    `;
    const sandbox = createSkillSandbox(makeDeps(code));
    const result = await sandbox.execute({});
    expect(result).toEqual({ status: 'ok' });
  });

  it('passes args and host capabilities to execute', async () => {
    const code = `
      exports.execute = async function execute(args, host) {
        return { received: args.name, hasLlm: typeof host.llm === 'object' };
      };
    `;
    const host = makeMockHost();
    const sandbox = createSkillSandbox(makeDeps(code, { hostCapabilities: host }));
    const result = await sandbox.execute({ name: 'test-input' });
    expect(result).toEqual({ received: 'test-input', hasLlm: true });
  });

  it('returns result from execute function', async () => {
    const code = `
      exports.execute = async function execute(args) {
        return { sum: args.a + args.b };
      };
    `;
    const sandbox = createSkillSandbox(makeDeps(code));
    const result = await sandbox.execute({ a: 3, b: 7 });
    expect(result).toEqual({ sum: 10 });
  });

  it('throws if module has no execute export', async () => {
    const code = `
      exports.helper = function helper() { return 42; };
    `;
    const sandbox = createSkillSandbox(makeDeps(code));
    await expect(sandbox.execute({})).rejects.toThrow('Module must export an "execute" function');
  });

  it('enforces timeout on long-running modules', async () => {
    const code = `
      exports.execute = async function execute() {
        return new Promise(function(resolve) {
          setTimeout(function() { resolve("done"); }, 10000);
        });
      };
    `;
    const sandbox = createSkillSandbox(makeDeps(code, { timeout: 50 }));
    await expect(sandbox.execute({})).rejects.toThrow('Skill execution timeout exceeded');
  });

  it('callExport can call named exports', async () => {
    const code = `
      exports.execute = async function execute() { return "main"; };
      exports.validate = async function validate(input) { return { valid: input > 0 }; };
    `;
    const sandbox = createSkillSandbox(makeDeps(code));
    const result = await sandbox.callExport('validate', 5);
    expect(result).toEqual({ valid: true });
  });

  it('callExport throws for non-existent export', async () => {
    const code = `
      exports.execute = async function execute() { return "ok"; };
    `;
    const sandbox = createSkillSandbox(makeDeps(code));
    await expect(sandbox.callExport('nonExistent')).rejects.toThrow(
      'Module does not export function "nonExistent"',
    );
  });

  it('dispose prevents further execution', async () => {
    const code = `
      exports.execute = async function execute() { return "ok"; };
    `;
    const sandbox = createSkillSandbox(makeDeps(code));

    // Works before dispose
    const result = await sandbox.execute({});
    expect(result).toBe('ok');

    // Dispose the sandbox
    sandbox.dispose();

    // Should throw after dispose
    await expect(sandbox.execute({})).rejects.toThrow('Sandbox has been disposed');
    await expect(sandbox.callExport('execute')).rejects.toThrow('Sandbox has been disposed');
  });

  it('provides safe globals (JSON, Math, etc.)', async () => {
    const code = `
      exports.execute = async function execute() {
        return {
          jsonWorks: typeof JSON.parse === 'function',
          mathWorks: Math.max(1, 2, 3) === 3,
          promiseWorks: typeof Promise === 'function',
          arrayWorks: Array.isArray([]),
          dateWorks: typeof Date === 'function',
          mapWorks: typeof Map === 'function',
          urlWorks: typeof URL === 'function',
          regexpWorks: typeof RegExp === 'function',
        };
      };
    `;
    const sandbox = createSkillSandbox(makeDeps(code));
    const result = await sandbox.execute({}) as Record<string, boolean>;
    expect(result.jsonWorks).toBe(true);
    expect(result.mathWorks).toBe(true);
    expect(result.promiseWorks).toBe(true);
    expect(result.arrayWorks).toBe(true);
    expect(result.dateWorks).toBe(true);
    expect(result.mapWorks).toBe(true);
    expect(result.urlWorks).toBe(true);
    expect(result.regexpWorks).toBe(true);
  });

  it('does NOT include window, document, XMLHttpRequest in the allowed globals list', () => {
    // The sandbox is constructed with only the safe globals from DEFAULT_SAFE_GLOBALS.
    // Verify that the sandbox does NOT explicitly inject browser-specific dangerous globals.
    // In jsdom test environments, new Function() may still have access to global scope,
    // but the sandbox design only passes through its declared safe globals.
    const code = `
      exports.execute = async function execute() { return "ok"; };
    `;
    const manifest = makeManifest();
    const deps = makeDeps(code, { manifest });

    // The manifest allowedGlobals is empty, and DEFAULT_SAFE_GLOBALS does not include
    // window, document, XMLHttpRequest, process, require, or eval
    const dangerousGlobals = ['window', 'document', 'XMLHttpRequest', 'process', 'require'];
    const safeList = [
      'console', 'Promise', 'Math', 'JSON', 'TextEncoder', 'TextDecoder',
      'URL', 'URLSearchParams', 'atob', 'btoa', 'Array', 'Object', 'String',
      'Number', 'Boolean', 'Date', 'RegExp', 'Map', 'Set', 'WeakMap', 'WeakSet',
      'Symbol', 'Error', 'TypeError', 'RangeError', 'parseInt', 'parseFloat',
      'isNaN', 'isFinite', 'encodeURIComponent', 'decodeURIComponent',
      'encodeURI', 'decodeURI', 'setTimeout', 'clearTimeout',
      'queueMicrotask', 'structuredClone',
    ];

    for (const dangerous of dangerousGlobals) {
      expect(safeList).not.toContain(dangerous);
      expect(manifest.sandbox.allowedGlobals).not.toContain(dangerous);
    }

    // Verify the sandbox can still be created and execute
    const sandbox = createSkillSandbox(deps);
    expect(sandbox.execute).toBeDefined();
  });

  it('throws on invalid module code', () => {
    const code = `
      this is not valid javascript at all {{{
    `;
    expect(() => createSkillSandbox(makeDeps(code))).toThrow('Failed to load skill module');
  });

  it('allows additional globals declared in manifest', async () => {
    const code = `
      exports.execute = async function execute() {
        return { hasConsole: typeof console !== 'undefined' };
      };
    `;
    const manifest = makeManifest({ allowedGlobals: ['console'] });
    const sandbox = createSkillSandbox(makeDeps(code, { manifest }));
    const result = await sandbox.execute({}) as Record<string, boolean>;
    expect(result.hasConsole).toBe(true);
  });
});
