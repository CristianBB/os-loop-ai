import type { SkillManifest } from '@/types';
import type {
  RepositorySkillEntry,
  RepositorySkillArtifacts,
  RepositoryMetadata,
} from '@/types/marketplace-repository';

export interface MarketplaceRepositoryAdapter {
  listSkills(repoUrl: string, branchOverride?: string | null): Promise<RepositorySkillEntry[]>;

  getSkillManifest(repoUrl: string, skillSlug: string, branchOverride?: string | null): Promise<SkillManifest>;

  getSkillExecution(repoUrl: string, skillSlug: string, branchOverride?: string | null): Promise<string>;

  getSkillDocs(repoUrl: string, skillSlug: string, branchOverride?: string | null): Promise<string | null>;

  fetchSkillArtifacts(
    repoUrl: string,
    skillSlug: string,
    version: string,
    branchOverride?: string | null,
  ): Promise<RepositorySkillArtifacts>;

  getRepositoryMetadata(repoUrl: string): Promise<RepositoryMetadata>;

  /** Lightweight version check — fetches only the manifest JSON and returns the version string. */
  getSkillVersion(repoUrl: string, skillSlug: string, branchOverride?: string | null): Promise<string>;
}
