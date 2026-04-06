import type { SkillWorkspaceSupport, SkillExecutionMode, BridgeRequirement } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';

export interface SkillRegistration {
  definition: SkillDefinition;
  version: SkillVersion;
  instance: SkillInstance;
}

export interface SkillRegistry {
  register(definition: SkillDefinition, version: SkillVersion, instance: SkillInstance): void;
  unregister(instanceId: string): void;
  resolve(instanceId: string): SkillRegistration | undefined;
  resolveByCapability(capability: string): SkillRegistration[];
  list(): SkillRegistration[];
  summaries(): Array<{ id: string; definitionId: string; name: string; slug: string; description: string; capabilities: string[]; inputSchema: Record<string, unknown>; hasViews: boolean; workspaceSupport: SkillWorkspaceSupport; executionMode: SkillExecutionMode; supportsBackgroundExecution: boolean; supportsRoleBasedExecution: boolean; bridgeRequirement: BridgeRequirement }>;
}

const REGISTRABLE_INSTANCE_STATUSES = new Set(['ready']);

export function createSkillRegistry(): SkillRegistry {
  const byId = new Map<string, SkillRegistration>();
  const capabilityIndex = new Map<string, Set<string>>();

  function addToCapabilityIndex(capabilities: string[], id: string): void {
    for (const cap of capabilities) {
      let ids = capabilityIndex.get(cap);
      if (!ids) {
        ids = new Set();
        capabilityIndex.set(cap, ids);
      }
      ids.add(id);
    }
  }

  function removeFromCapabilityIndex(capabilities: string[], id: string): void {
    for (const cap of capabilities) {
      const ids = capabilityIndex.get(cap);
      if (ids) {
        ids.delete(id);
        if (ids.size === 0) {
          capabilityIndex.delete(cap);
        }
      }
    }
  }

  function register(definition: SkillDefinition, version: SkillVersion, instance: SkillInstance): void {
    if (!REGISTRABLE_INSTANCE_STATUSES.has(instance.status)) {
      throw new Error(
        `Cannot register skill "${definition.slug}" with instance status "${instance.status}". Must be one of: ${[...REGISTRABLE_INSTANCE_STATUSES].join(', ')}`,
      );
    }

    const registration: SkillRegistration = { definition, version, instance };
    byId.set(instance.id, registration);

    const capabilities = version.manifest.capabilities ?? [];
    addToCapabilityIndex(capabilities, instance.id);
  }

  function unregister(id: string): void {
    const reg = byId.get(id);
    if (!reg) return;

    byId.delete(id);

    const capabilities = reg.version.manifest.capabilities ?? [];
    removeFromCapabilityIndex(capabilities, id);
  }

  function resolve(id: string): SkillRegistration | undefined {
    return byId.get(id);
  }

  function resolveByCapability(capability: string): SkillRegistration[] {
    const ids = capabilityIndex.get(capability);
    if (!ids) return [];
    const results: SkillRegistration[] = [];
    for (const id of ids) {
      const reg = byId.get(id);
      if (reg) results.push(reg);
    }
    return results;
  }

  function list(): SkillRegistration[] {
    return [...byId.values()];
  }

  function summaries(): Array<{ id: string; definitionId: string; name: string; slug: string; description: string; capabilities: string[]; inputSchema: Record<string, unknown>; hasViews: boolean; workspaceSupport: SkillWorkspaceSupport; executionMode: SkillExecutionMode; supportsBackgroundExecution: boolean; supportsRoleBasedExecution: boolean; bridgeRequirement: BridgeRequirement }> {
    return [...byId.values()].map((reg) => {
      const manifest = reg.version.manifest;
      const agenticConfig = manifest.agenticConfig;
      return {
        id: reg.instance.id,
        definitionId: reg.definition.id,
        name: reg.definition.slug,
        slug: reg.definition.slug,
        description: reg.definition.description,
        capabilities: manifest.capabilities ?? [],
        inputSchema: manifest.inputSchema,
        hasViews: (manifest.views?.length ?? 0) > 0 && reg.version.uiModuleSource != null,
        workspaceSupport: manifest.workspaceSupport ?? 'none',
        executionMode: manifest.executionMode ?? 'declarative',
        supportsBackgroundExecution: agenticConfig?.supportsBackgroundExecution ?? false,
        supportsRoleBasedExecution: agenticConfig?.supportsRoleBasedExecution ?? false,
        bridgeRequirement: manifest.bridgeRequirement ?? 'never',
      };
    });
  }

  return { register, unregister, resolve, resolveByCapability, list, summaries };
}
