import type { SkillManifest, SkillStep } from '@/types';
import type {
  RepositorySkillEntry,
  RepositorySkillArtifacts,
  RepositoryMetadata,
} from '@/types/marketplace-repository';
import type { MarketplaceRepositoryAdapter } from './marketplace-repository-adapter';

export function createNoopRepositoryAdapter(): MarketplaceRepositoryAdapter {
  return {
    async listSkills(_repoUrl: string): Promise<RepositorySkillEntry[]> {
      return [];
    },

    async getSkillManifest(_repoUrl: string, _skillSlug: string): Promise<SkillManifest> {
      throw new Error('No repository adapter configured');
    },

    async getSkillExecution(_repoUrl: string, _skillSlug: string): Promise<SkillStep[]> {
      throw new Error('No repository adapter configured');
    },

    async getSkillDocs(_repoUrl: string, _skillSlug: string): Promise<string | null> {
      throw new Error('No repository adapter configured');
    },

    async fetchSkillArtifacts(
      _repoUrl: string,
      _skillSlug: string,
      _version: string,
    ): Promise<RepositorySkillArtifacts> {
      throw new Error('No repository adapter configured');
    },

    async getRepositoryMetadata(_repoUrl: string): Promise<RepositoryMetadata> {
      throw new Error('No repository adapter configured');
    },
  };
}
