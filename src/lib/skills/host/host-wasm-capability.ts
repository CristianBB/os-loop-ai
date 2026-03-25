import type { SkillHostWasm, SkillWasmInstance } from '@/types';
import type { SkillWasmDefinition } from '@/types/skill-manifest';

export interface WasmModuleCache {
  get(moduleId: string): Promise<ArrayBuffer | null>;
  set(moduleId: string, buffer: ArrayBuffer): Promise<void>;
}

export interface HostWasmDeps {
  declaredWasm: SkillWasmDefinition[];
  moduleCache: WasmModuleCache;
  fetchFn: (url: string) => Promise<Response>;
}

export function createHostWasm(deps: HostWasmDeps): SkillHostWasm {
  return {
    async instantiate(moduleId: string): Promise<SkillWasmInstance> {
      const declaration = deps.declaredWasm.find((w) => w.moduleId === moduleId);
      if (!declaration) {
        throw new Error(
          `WASM module "${moduleId}" is not declared in the skill manifest. ` +
          `Declared modules: ${deps.declaredWasm.map((w) => w.moduleId).join(', ') || '(none)'}`,
        );
      }

      let wasmBuffer: ArrayBuffer;

      // Try cache first
      const cached = await deps.moduleCache.get(moduleId);
      if (cached) {
        wasmBuffer = cached;
      } else {
        switch (declaration.sourceKind) {
          case 'inline_base64': {
            if (!declaration.sourceUrl) {
              throw new Error(`WASM module "${moduleId}" has sourceKind "inline_base64" but no sourceUrl (base64 data)`);
            }
            const binary = atob(declaration.sourceUrl);
            wasmBuffer = new ArrayBuffer(binary.length);
            const view = new Uint8Array(wasmBuffer);
            for (let i = 0; i < binary.length; i++) {
              view[i] = binary.charCodeAt(i);
            }
            break;
          }
          case 'url': {
            if (!declaration.sourceUrl) {
              throw new Error(`WASM module "${moduleId}" has sourceKind "url" but no sourceUrl`);
            }
            const response = await deps.fetchFn(declaration.sourceUrl);
            wasmBuffer = await response.arrayBuffer();
            break;
          }
          case 'build_from_source': {
            // build_from_source modules must be pre-built at install time
            throw new Error(
              `WASM module "${moduleId}" has sourceKind "build_from_source" which requires pre-compilation at install time. ` +
              `No cached build artifact found.`,
            );
          }
        }

        await deps.moduleCache.set(moduleId, wasmBuffer);
      }

      const memory = new WebAssembly.Memory({
        initial: 1,
        maximum: Math.ceil((declaration.memoryLimitMB * 1024 * 1024) / 65536),
      });

      const { instance } = await WebAssembly.instantiate(wasmBuffer, {
        env: { memory },
      });

      return {
        call(exportName: string, ...args: unknown[]): unknown {
          if (!declaration.exports.includes(exportName)) {
            throw new Error(
              `WASM export "${exportName}" is not declared in module "${moduleId}". ` +
              `Declared exports: ${declaration.exports.join(', ')}`,
            );
          }
          const fn = instance.exports[exportName];
          if (typeof fn !== 'function') {
            throw new Error(`WASM export "${exportName}" is not a function`);
          }
          return fn(...args);
        },
        memory,
      };
    },
  };
}
