import type { UUIDv7, SkillHostFilesystem, FileSystemCapabilityProvider } from '@/types';

export interface HostFilesystemDeps {
  skillId: UUIDv7;
  provider: FileSystemCapabilityProvider;
}

export function createHostFilesystem(deps: HostFilesystemDeps): SkillHostFilesystem {
  return {
    async openFile() {
      return deps.provider.openFile(deps.skillId);
    },
    async openDirectory() {
      return deps.provider.openDirectory(deps.skillId);
    },
    async readFile(handleId: string) {
      return deps.provider.readFile(handleId as UUIDv7, deps.skillId);
    },
    async writeFile(handleId: string, data: string) {
      return deps.provider.writeFile(handleId as UUIDv7, deps.skillId, data);
    },
    async listHandles() {
      return deps.provider.listHandles(deps.skillId);
    },
  };
}
