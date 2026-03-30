import { describe, it, expect, beforeEach, vi } from 'vitest';
import { executeSkillModule } from '@/lib/skills/skill-module-executor';
import type { SkillModuleExecutorDeps, SkillModulePackage } from '@/lib/skills/skill-module-executor';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, SkillExecutionDefinition, LlmProvider } from '@/types';
import { makeSkillId, resetSkillIdCounter, makeSkillManifest } from '../skill-test-helpers';

/**
 * WASM Crypto Skill Integration Test
 *
 * Demonstrates a skill that:
 * 1. Declares a WASM module in its manifest
 * 2. Instantiates the WASM module via host.wasm
 * 3. Calls WASM exports for cryptographic operations
 * 4. Stores results via host.storage
 */

const WASM_CRYPTO_MODULE_SOURCE = `
export async function execute(args: Record<string, unknown>, host: any): Promise<unknown> {
  const data = args.data || "hello world";

  host.events.emitProgress(0.2, "Loading WASM module");

  // Instantiate the WASM crypto module
  const wasmInstance = await host.wasm.instantiate("crypto-module");

  host.events.emitProgress(0.5, "Computing hash");

  // Call the hash export
  const hashResult = wasmInstance.call("hash", data);

  host.events.emitProgress(0.8, "Storing result");

  // Store the hash
  await host.storage.set("last-hash", JSON.stringify({
    input: data,
    hash: String(hashResult),
  }));

  host.log.info("WASM crypto operation completed", { hash: String(hashResult) });

  return { input: data, hash: hashResult };
}
`;

function makeDeps(overrides: Partial<SkillModuleExecutorDeps> = {}): SkillModuleExecutorDeps {
  return {
    toolRegistry: createToolRegistry(),
    eventBus: createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString }),
    llmProvider: { generateResponse: vi.fn() } as unknown as LlmProvider,
    idGen: () => makeSkillId(),
    tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString,
    resolveBindingFn: vi.fn(),
    storageFns: {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
      list: vi.fn().mockResolvedValue([]),
    },
    oauthTokenStore: { getToken: vi.fn().mockResolvedValue(null), storeToken: vi.fn() },
    oauthFlowInitiator: { startFlow: vi.fn() },
    wasmModuleCache: {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
    },
    wasmFetchFn: vi.fn(),
    fetchFn: vi.fn(),
    ...overrides,
  };
}

function makeWasmCryptoManifest() {
  return makeSkillManifest({
    capabilities: ['crypto-hashing'],
    permissions: [
      { kind: 'wasm', scope: 'crypto-module', description: 'Execute crypto WASM module' },
      { kind: 'storage', scope: 'local', description: 'Store hash results' },
    ],
    wasm: [{
      moduleId: 'crypto-module',
      sourceKind: 'inline_base64',
      sourceUrl: '', // Will be mocked
      exports: ['hash', 'verify'],
      memoryLimitMB: 16,
      auditHash: 'sha256:abc123def456',
    }],
    sandbox: {
      isolation: 'strict',
      maxExecutionMs: 10000,
      maxMemoryMB: 32,
      allowedGlobals: [],
      networkRules: [],
    },
  });
}

describe('WASM Crypto Skill (WebAssembly + Storage)', () => {
  beforeEach(() => resetSkillIdCounter());

  it('instantiates WASM module and calls hash export', async () => {
    // Create a minimal valid WASM module that exports a 'hash' function
    // This is the smallest valid WASM module with a function export
    // We'll mock at a higher level since real WASM compilation is environment-dependent
    const mockWasmInstance = {
      call: vi.fn().mockImplementation((exportName: string, ...args: unknown[]) => {
        if (exportName === 'hash') return 0xdeadbeef;
        if (exportName === 'verify') return 1;
        throw new Error(`Unknown export: ${exportName}`);
      }),
      memory: new WebAssembly.Memory({ initial: 1 }),
    };

    // To test the full flow without real WASM, we use pre-compiled JS that mocks the WASM interaction
    const preCompiledModule = `
      exports.execute = async function(args, host) {
        var data = args.data || "hello world";
        host.events.emitProgress(0.2, "Loading WASM module");
        var wasmInstance = await host.wasm.instantiate("crypto-module");
        host.events.emitProgress(0.5, "Computing hash");
        var hashResult = wasmInstance.call("hash", data);
        host.events.emitProgress(0.8, "Storing result");
        await host.storage.set("last-hash", JSON.stringify({ input: data, hash: String(hashResult) }));
        host.log.info("WASM crypto operation completed", { hash: String(hashResult) });
        return { input: data, hash: hashResult };
      };
    `;

    // Valid WASM binary: (module (func $f (param i32) (result i32) (i32.const 42))
    //   (memory 1) (export "hash" (func $f)) (export "verify" (func $f)))
    const wasmBytes = new Uint8Array([
      0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
      0x01, 0x06, 0x01, 0x60, 0x01, 0x7f, 0x01, 0x7f,
      0x03, 0x02, 0x01, 0x00,
      0x05, 0x03, 0x01, 0x00, 0x01,
      0x07, 0x11, 0x02, 0x04, 0x68, 0x61, 0x73, 0x68, 0x00, 0x00,
      0x06, 0x76, 0x65, 0x72, 0x69, 0x66, 0x79, 0x00, 0x00,
      0x0a, 0x06, 0x01, 0x04, 0x00, 0x41, 0x2a, 0x0b,
    ]);

    const wasmModuleCache = {
      get: vi.fn().mockResolvedValue(wasmBytes.buffer),
      set: vi.fn().mockResolvedValue(undefined),
    };

    const deps = makeDeps({ wasmModuleCache });
    const pkg: SkillModulePackage = {
      manifest: makeWasmCryptoManifest(),
      moduleSource: WASM_CRYPTO_MODULE_SOURCE,
      compiledModule: preCompiledModule,
      skillName: 'wasm-crypto',
    };
    const def: SkillExecutionDefinition = {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: { data: 'test data' },
      timeout: 10000,
    };

    const result = await executeSkillModule(deps, def, pkg);

    expect(result.status).toBe('completed');
    expect(result.llmCallCount).toBe(0);

    const output = result.result as { input: string; hash: number };
    expect(output.input).toBe('test data');
    expect(typeof output.hash).toBe('number');
  });

  it('stores hash result in storage', async () => {
    const storageFns = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
      list: vi.fn().mockResolvedValue([]),
    };

    const wasmBytes = new Uint8Array([
      0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
      0x01, 0x06, 0x01, 0x60, 0x01, 0x7f, 0x01, 0x7f,
      0x03, 0x02, 0x01, 0x00,
      0x05, 0x03, 0x01, 0x00, 0x01,
      0x07, 0x11, 0x02, 0x04, 0x68, 0x61, 0x73, 0x68, 0x00, 0x00,
      0x06, 0x76, 0x65, 0x72, 0x69, 0x66, 0x79, 0x00, 0x00,
      0x0a, 0x06, 0x01, 0x04, 0x00, 0x41, 0x2a, 0x0b,
    ]);

    const deps = makeDeps({
      storageFns,
      wasmModuleCache: {
        get: vi.fn().mockResolvedValue(wasmBytes.buffer),
        set: vi.fn().mockResolvedValue(undefined),
      },
    });

    const preCompiledModule = `
      exports.execute = async function(args, host) {
        var data = args.data || "hello";
        var wasmInstance = await host.wasm.instantiate("crypto-module");
        var hashResult = wasmInstance.call("hash", data);
        await host.storage.set("last-hash", JSON.stringify({ input: data, hash: String(hashResult) }));
        return { input: data, hash: hashResult };
      };
    `;

    const pkg: SkillModulePackage = {
      manifest: makeWasmCryptoManifest(),
      moduleSource: WASM_CRYPTO_MODULE_SOURCE,
      compiledModule: preCompiledModule,
      skillName: 'wasm-crypto',
    };

    await executeSkillModule(deps, {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: { data: 'test' },
      timeout: 10000,
    }, pkg);

    expect(storageFns.set).toHaveBeenCalled();
  });

  it('fails when WASM module is not declared in manifest', async () => {
    const deps = makeDeps();
    const pkg: SkillModulePackage = {
      manifest: makeSkillManifest({ wasm: [] }), // No WASM declarations
      moduleSource: '',
      compiledModule: `
        exports.execute = async function(args, host) {
          var wasmInstance = await host.wasm.instantiate("undeclared-module");
          return wasmInstance.call("hash", "data");
        };
      `,
      skillName: 'wasm-crypto',
    };

    const result = await executeSkillModule(deps, {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: {},
      timeout: 10000,
    }, pkg);

    expect(result.status).toBe('failed');
    expect(result.error).toContain('not declared');
  });
});
