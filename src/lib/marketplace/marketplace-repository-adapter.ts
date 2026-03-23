import type { SkillManifest, SkillStep } from '@/types';
import type {
  RepositorySkillEntry,
  RepositorySkillArtifacts,
  RepositoryMetadata,
} from '@/types/marketplace-repository';

export interface MarketplaceRepositoryAdapter {
  listSkills(repoUrl: string): Promise<RepositorySkillEntry[]>;

  getSkillManifest(repoUrl: string, skillSlug: string): Promise<SkillManifest>;

  getSkillExecution(repoUrl: string, skillSlug: string): Promise<SkillStep[]>;

  getSkillDocs(repoUrl: string, skillSlug: string): Promise<string | null>;

  fetchSkillArtifacts(
    repoUrl: string,
    skillSlug: string,
    version: string,
  ): Promise<RepositorySkillArtifacts>;

  getRepositoryMetadata(repoUrl: string): Promise<RepositoryMetadata>;
}
