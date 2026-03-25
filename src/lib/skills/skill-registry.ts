import type { SkillPackage } from '@/types';

export interface SkillRegistration {
  package: SkillPackage;
}

export interface SkillRegistry {
  register(pkg: SkillPackage): void;
  unregister(skillId: string): void;
  resolve(skillId: string): SkillRegistration | undefined;
  resolveByName(name: string): SkillRegistration | undefined;
  resolveByCapability(capability: string): SkillRegistration[];
  list(): SkillRegistration[];
  summaries(): Array<{ id: string; name: string; description: string; capabilities: string[] }>;
}

const REGISTRABLE_STATES = new Set(['ready', 'installed', 'configured', 'update_available']);

export function createSkillRegistry(): SkillRegistry {
  const byId = new Map<string, SkillRegistration>();
  const nameToId = new Map<string, string>();
  const capabilityIndex = new Map<string, Set<string>>();

  function register(pkg: SkillPackage): void {
    if (!REGISTRABLE_STATES.has(pkg.lifecycleState)) {
      throw new Error(
        `Cannot register skill "${pkg.name}" with state "${pkg.lifecycleState}". Must be one of: ${[...REGISTRABLE_STATES].join(', ')}`,
      );
    }

    if (nameToId.has(pkg.name)) {
      throw new Error(`Skill name "${pkg.name}" is already registered`);
    }

    const registration: SkillRegistration = { package: pkg };
    byId.set(pkg.id, registration);
    nameToId.set(pkg.name, pkg.id);

    for (const cap of pkg.manifest.capabilities ?? []) {
      let ids = capabilityIndex.get(cap);
      if (!ids) {
        ids = new Set();
        capabilityIndex.set(cap, ids);
      }
      ids.add(pkg.id);
    }
  }

  function unregister(skillId: string): void {
    const reg = byId.get(skillId);
    if (!reg) return;

    byId.delete(skillId);
    nameToId.delete(reg.package.name);

    for (const cap of reg.package.manifest.capabilities ?? []) {
      const ids = capabilityIndex.get(cap);
      if (ids) {
        ids.delete(skillId);
        if (ids.size === 0) {
          capabilityIndex.delete(cap);
        }
      }
    }
  }

  function resolve(skillId: string): SkillRegistration | undefined {
    return byId.get(skillId);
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

  function summaries(): Array<{ id: string; name: string; description: string; capabilities: string[] }> {
    return [...byId.values()].map(({ package: pkg }) => ({
      id: pkg.id,
      name: pkg.name,
      description: pkg.description,
      capabilities: pkg.manifest.capabilities ?? [],
    }));
  }

  return { register, unregister, resolve, resolveByName, resolveByCapability, list, summaries };
}
