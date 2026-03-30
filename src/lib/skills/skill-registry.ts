import type { SkillPackage, SkillWorkspaceSupport, SkillExecutionMode, BridgeRequirement } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import { normalizeManifest } from '@/lib/skills/manifest-normalizer';

export interface SkillRegistration {
  definition: SkillDefinition;
  version: SkillVersion;
  instance: SkillInstance;
  /** @deprecated Use definition/version/instance fields instead */
  package: SkillPackage;
}

export interface SkillRegistry {
  register(definition: SkillDefinition, version: SkillVersion, instance: SkillInstance): void;
  /** @deprecated Use register(definition, version, instance) instead */
  registerLegacy(pkg: SkillPackage): void;
  unregister(instanceId: string): void;
  resolve(instanceId: string): SkillRegistration | undefined;
  /** Resolve by ID first, then slug, then name. Use when the input may be either. */
  resolveFlexible(idOrName: string): SkillRegistration | undefined;
  resolveBySlug(slug: string): SkillRegistration | undefined;
  /** @deprecated Use resolveBySlug instead */
  resolveByName(name: string): SkillRegistration | undefined;
  resolveByCapability(capability: string): SkillRegistration[];
  list(): SkillRegistration[];
  summaries(): Array<{ id: string; name: string; slug: string; description: string; capabilities: string[]; inputSchema: Record<string, unknown>; hasViews: boolean; workspaceSupport: SkillWorkspaceSupport; executionMode: SkillExecutionMode; supportsBackgroundExecution: boolean; supportsRoleBasedExecution: boolean; bridgeRequirement: BridgeRequirement }>;
}

const REGISTRABLE_INSTANCE_STATUSES = new Set(['ready']);
const REGISTRABLE_LEGACY_STATES = new Set(['ready', 'installed', 'configured', 'update_available']);

export function createSkillRegistry(): SkillRegistry {
  const byId = new Map<string, SkillRegistration>();
  const slugToId = new Map<string, string>();
  const nameToId = new Map<string, string>();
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

    if (slugToId.has(definition.slug)) {
      throw new Error(`Skill slug "${definition.slug}" is already registered`);
    }

    // Build legacy SkillPackage shim for backward compatibility
    const legacyPkg = buildLegacyPackage(definition, version, instance);

    const registration: SkillRegistration = { definition, version, instance, package: legacyPkg };
    byId.set(instance.id, registration);
    slugToId.set(definition.slug, instance.id);
    nameToId.set(definition.slug, instance.id);

    const capabilities = version.manifest.capabilities ?? [];
    addToCapabilityIndex(capabilities, instance.id);
  }

  function registerLegacy(pkg: SkillPackage): void {
    if (!REGISTRABLE_LEGACY_STATES.has(pkg.lifecycleState)) {
      throw new Error(
        `Cannot register skill "${pkg.name}" with state "${pkg.lifecycleState}". Must be one of: ${[...REGISTRABLE_LEGACY_STATES].join(', ')}`,
      );
    }

    if (nameToId.has(pkg.name)) {
      throw new Error(`Skill name "${pkg.name}" is already registered`);
    }

    const { definition, version, instance } = buildFromLegacyPackage(pkg);
    const registration: SkillRegistration = { definition, version, instance, package: pkg };
    byId.set(pkg.id, registration);
    nameToId.set(pkg.name, pkg.id);
    slugToId.set(pkg.name, pkg.id);

    const capabilities = pkg.manifest.capabilities ?? [];
    addToCapabilityIndex(capabilities, pkg.id);
  }

  function unregister(id: string): void {
    const reg = byId.get(id);
    if (!reg) return;

    byId.delete(id);
    slugToId.delete(reg.definition.slug);
    nameToId.delete(reg.definition.slug);

    const capabilities = reg.version.manifest.capabilities ?? [];
    removeFromCapabilityIndex(capabilities, id);
  }

  function resolve(id: string): SkillRegistration | undefined {
    return byId.get(id);
  }

  function resolveFlexible(idOrName: string): SkillRegistration | undefined {
    return byId.get(idOrName) ?? resolveBySlug(idOrName) ?? resolveByName(idOrName);
  }

  function resolveBySlug(slug: string): SkillRegistration | undefined {
    const id = slugToId.get(slug);
    if (!id) return undefined;
    return byId.get(id);
  }

  function resolveByName(name: string): SkillRegistration | undefined {
    const id = nameToId.get(name);
    if (!id) return undefined;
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

  function summaries(): Array<{ id: string; name: string; slug: string; description: string; capabilities: string[]; inputSchema: Record<string, unknown>; hasViews: boolean; workspaceSupport: SkillWorkspaceSupport; executionMode: SkillExecutionMode; supportsBackgroundExecution: boolean; supportsRoleBasedExecution: boolean; bridgeRequirement: BridgeRequirement }> {
    return [...byId.values()].map((reg) => {
      const manifest = reg.version.manifest;
      const agenticConfig = manifest.agenticConfig;
      return {
        id: reg.definition.id,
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

  return { register, registerLegacy, unregister, resolve, resolveFlexible, resolveBySlug, resolveByName, resolveByCapability, list, summaries };
}

function buildLegacyPackage(definition: SkillDefinition, version: SkillVersion, instance: SkillInstance): SkillPackage {
  return {
    id: instance.id,
    name: definition.slug,
    description: definition.description,
    version: version.version,
    sourceType: definition.sourceType,
    lifecycleState: instance.status === 'ready' ? 'ready' : 'draft',
    sourceRepositoryUrl: null,
    author: version.createdBy,
    authorship: { origin: version.createdBy === 'agent' ? 'agent' : 'user' },
    moduleSource: version.moduleSource,
    manifest: version.manifest,
    compiledModule: version.compiledModule,
    uiModuleSource: version.uiModuleSource ?? null,
    config: instance.configValues as Record<string, unknown> | null,
    configSchema: version.configSchema,
    runtimeDependencies: version.runtimeDependencies,
    requiredTools: version.requiredTools,
    docs: version.docs,
    trustMetadata: null,
    installedAt: instance.createdAt,
    forkedFrom: null,
    createdAt: definition.createdAt,
    updatedAt: instance.updatedAt,
  };
}

function buildFromLegacyPackage(pkg: SkillPackage): { definition: SkillDefinition; version: SkillVersion; instance: SkillInstance } {
  const now = pkg.updatedAt;
  const definition: SkillDefinition = {
    id: pkg.id as any,
    workspaceId: 'default',
    slug: pkg.name,
    displayName: pkg.name,
    description: pkg.description,
    sourceType: pkg.sourceType,
    lifecycleStatus: pkg.lifecycleState === 'draft' ? 'draft' : 'ready',
    latestVersionId: pkg.id as any,
    defaultInstanceId: pkg.id as any,
    tags: [],
    archivedAt: null,
    metadata: {},
    createdAt: pkg.createdAt,
    updatedAt: now,
  };

  const version: SkillVersion = {
    id: pkg.id as any,
    workspaceId: 'default',
    skillDefinitionId: pkg.id as any,
    version: pkg.version,
    status: pkg.lifecycleState === 'draft' ? 'draft' : 'ready',
    manifest: normalizeManifest(pkg.manifest),
    moduleSource: pkg.moduleSource,
    compiledModule: pkg.compiledModule,
    uiModuleSource: pkg.uiModuleSource ?? null,
    configSchema: pkg.configSchema,
    secretRequirements: [],
    capabilitySummary: pkg.manifest.capabilities ?? [],
    changelog: null,
    compatibilityHash: 'empty',
    runtimeDependencies: pkg.runtimeDependencies,
    requiredTools: pkg.requiredTools,
    docs: pkg.docs,
    createdBy: pkg.authorship.origin === 'agent' ? 'agent' : 'user',
    metadata: {},
    createdAt: pkg.createdAt,
    updatedAt: now,
  };

  const instance: SkillInstance = {
    id: pkg.id as any,
    workspaceId: 'default',
    skillDefinitionId: pkg.id as any,
    selectedVersionId: pkg.id as any,
    instanceKey: pkg.name,
    displayName: pkg.name,
    purpose: null,
    status: pkg.lifecycleState === 'ready' || pkg.lifecycleState === 'installed' || pkg.lifecycleState === 'configured' ? 'ready' : 'draft',
    isDefault: true,
    configValues: pkg.config ?? {},
    lastValidationAt: null,
    lastUsedAt: null,
    archivedAt: null,
    metadata: {},
    createdAt: pkg.createdAt,
    updatedAt: now,
  };

  return { definition, version, instance };
}
