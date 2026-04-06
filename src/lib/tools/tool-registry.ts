import type { ToolManifest } from '@/types';
import type { ToolHandler } from './tool-handler';
import { validateManifest } from './validate-manifest';

export interface ToolRegistration {
  handler: ToolHandler;
  manifest: ToolManifest;
}

export interface ToolRegistry {
  register(handler: ToolHandler): void;
  resolve(toolId: string): ToolRegistration | undefined;
  resolveByName(name: string): ToolRegistration | undefined;
  list(): ToolRegistration[];
  summaries(): Array<{ id: string; name: string; description: string }>;
}

export function createToolRegistry(): ToolRegistry {
  const byId = new Map<string, ToolRegistration>();
  const nameToId = new Map<string, string>();

  function register(handler: ToolHandler): void {
    const { manifest } = handler;
    const validation = validateManifest(manifest);
    if (!validation.valid) {
      throw new Error(
        `Invalid tool manifest: ${validation.errors.map((e) => `${e.field}: ${e.message}`).join('; ')}`,
      );
    }

    if (byId.has(manifest.id)) {
      throw new Error(`Tool ID "${manifest.id}" is already registered (by "${byId.get(manifest.id)!.manifest.name}"). Cannot register "${manifest.name}".`);
    }

    if (nameToId.has(manifest.name)) {
      throw new Error(`Tool name "${manifest.name}" is already registered`);
    }

    const registration: ToolRegistration = { handler, manifest };
    byId.set(manifest.id, registration);
    nameToId.set(manifest.name, manifest.id);
  }

  function resolve(toolId: string): ToolRegistration | undefined {
    return byId.get(toolId);
  }

  function resolveByName(name: string): ToolRegistration | undefined {
    const id = nameToId.get(name);
    if (!id) return undefined;
    return byId.get(id);
  }

  function list(): ToolRegistration[] {
    return [...byId.values()];
  }

  function summaries(): Array<{ id: string; name: string; description: string }> {
    return [...byId.values()].map(({ manifest }) => ({
      id: manifest.id,
      name: manifest.name,
      description: manifest.description,
    }));
  }

  return { register, resolve, resolveByName, list, summaries };
}
