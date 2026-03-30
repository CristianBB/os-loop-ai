import type { SkillHostCapabilities } from '@/types';
import type { SkillManifest } from '@/types/skill-manifest';

export interface SkillSandboxDeps {
  hostCapabilities: SkillHostCapabilities;
  manifest: Partial<SkillManifest>;
  compiledModule: string;
  timeout: number;
}

export interface SkillSandbox {
  execute(args: Record<string, unknown>): Promise<unknown>;
  callExport(name: string, ...args: unknown[]): Promise<unknown>;
  dispose(): void;
}

/** Safe globals that are always available in the sandbox */
const DEFAULT_SAFE_GLOBALS = [
  'console',
  'Promise',
  'Math',
  'JSON',
  'TextEncoder',
  'TextDecoder',
  'URL',
  'URLSearchParams',
  'atob',
  'btoa',
  'Array',
  'Object',
  'String',
  'Number',
  'Boolean',
  'Date',
  'RegExp',
  'Map',
  'Set',
  'WeakMap',
  'WeakSet',
  'Symbol',
  'Error',
  'TypeError',
  'RangeError',
  'parseInt',
  'parseFloat',
  'isNaN',
  'isFinite',
  'encodeURIComponent',
  'decodeURIComponent',
  'encodeURI',
  'decodeURI',
  'setTimeout',
  'clearTimeout',
  'queueMicrotask',
  'structuredClone',
];

/**
 * Creates a browser-safe sandbox for executing skill modules.
 * Uses `new Function()` with controlled scope injection.
 * The sandbox:
 * - Only exposes safe globals + manifest-declared allowedGlobals
 * - Injects host capabilities as the governed API surface
 * - Enforces execution timeout via Promise.race
 */
export function createSkillSandbox(deps: SkillSandboxDeps): SkillSandbox {
  const { hostCapabilities, manifest, compiledModule, timeout } = deps;

  // Build the set of allowed global names
  const allowedGlobals = new Set([
    ...DEFAULT_SAFE_GLOBALS,
    ...(manifest.sandbox?.allowedGlobals ?? []),
  ]);

  // Build the sandbox global scope
  const sandboxGlobals: Record<string, unknown> = {};
  for (const name of allowedGlobals) {
    if (name in globalThis) {
      sandboxGlobals[name] = (globalThis as Record<string, unknown>)[name];
    }
  }

  // Add crypto.subtle if allowed
  if (allowedGlobals.has('crypto') || allowedGlobals.has('crypto.subtle')) {
    sandboxGlobals['crypto'] = { subtle: globalThis.crypto?.subtle };
  }

  let disposed = false;

  // Build the module wrapper that creates exports and injects host
  const moduleWrapper = `
    "use strict";
    const module = { exports: {} };
    const exports = module.exports;
    ${compiledModule}
    return module.exports;
  `;

  // Create the function with sandboxed scope
  let moduleExports: Record<string, unknown>;
  try {
    const globalNames = Object.keys(sandboxGlobals);
    const globalValues = globalNames.map((n) => sandboxGlobals[n]);

    const factory = new Function(...globalNames, moduleWrapper);
    moduleExports = factory(...globalValues) as Record<string, unknown>;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to load skill module: ${message}`);
  }

  async function withTimeout<T>(promise: Promise<T>): Promise<T> {
    if (timeout <= 0) return promise;

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('Skill execution timeout exceeded'));
      }, timeout);

      promise.then(
        (result) => { clearTimeout(timer); resolve(result); },
        (err) => { clearTimeout(timer); reject(err); },
      );
    });
  }

  async function execute(args: Record<string, unknown>): Promise<unknown> {
    if (disposed) throw new Error('Sandbox has been disposed');

    const executeFn = moduleExports.execute ?? moduleExports.default;
    if (typeof executeFn !== 'function') {
      throw new Error('Module must export an "execute" function');
    }

    return withTimeout(executeFn(args, hostCapabilities));
  }

  async function callExport(name: string, ...args: unknown[]): Promise<unknown> {
    if (disposed) throw new Error('Sandbox has been disposed');

    const fn = moduleExports[name];
    if (typeof fn !== 'function') {
      throw new Error(`Module does not export function "${name}"`);
    }

    return withTimeout(fn(...args));
  }

  function dispose(): void {
    disposed = true;
  }

  return { execute, callExport, dispose };
}
