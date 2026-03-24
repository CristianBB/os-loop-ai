import type { SkillHostStorage, UUIDv7 } from '@/types';

export interface HostStorageDeps {
  skillId: UUIDv7;
  getFn: (key: string) => Promise<string | null>;
  setFn: (key: string, value: string) => Promise<void>;
  deleteFn: (key: string) => Promise<void>;
  listFn: (prefix: string) => Promise<string[]>;
}

function scopedKey(skillId: string, key: string): string {
  return `skill:${skillId}:${key}`;
}

export function createHostStorage(deps: HostStorageDeps): SkillHostStorage {
  return {
    async get(key: string): Promise<string | null> {
      return deps.getFn(scopedKey(deps.skillId, key));
    },
    async set(key: string, value: string): Promise<void> {
      return deps.setFn(scopedKey(deps.skillId, key), value);
    },
    async delete(key: string): Promise<void> {
      return deps.deleteFn(scopedKey(deps.skillId, key));
    },
    async list(): Promise<string[]> {
      const prefix = `skill:${deps.skillId}:`;
      const keys = await deps.listFn(prefix);
      return keys.map((k) => k.slice(prefix.length));
    },
  };
}
