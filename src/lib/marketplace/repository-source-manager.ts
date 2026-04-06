import type { IsoDateString, MarketplaceRepositorySource } from '@/types';
import type { OfficialMarketplaceRepositorySource } from '@/types/marketplace-repository';
import type { RepositorySourceRepository } from '@/lib/db/repositories/interfaces';

export const OFFICIAL_REPOSITORY_URL = 'https://github.com/CristianBB/os-loop-skills';

export interface RepositorySourceManagerDeps {
  repositorySourceRepo: RepositorySourceRepository;
  tsGen: () => IsoDateString;
}

export async function getRepositorySources(
  deps: RepositorySourceManagerDeps,
): Promise<MarketplaceRepositorySource[]> {
  return deps.repositorySourceRepo.getAll();
}

export async function getEnabledRepositorySources(
  deps: RepositorySourceManagerDeps,
): Promise<MarketplaceRepositorySource[]> {
  return deps.repositorySourceRepo.getEnabled();
}

export async function addRepositorySource(
  deps: RepositorySourceManagerDeps,
  url: string,
  label: string,
): Promise<MarketplaceRepositorySource> {
  const existing = await deps.repositorySourceRepo.getByUrl(url);
  if (existing) {
    throw new Error(`Repository source already exists: ${url}`);
  }

  const now = deps.tsGen();
  const source: MarketplaceRepositorySource = {
    id: `custom-${Date.now()}`,
    label,
    kind: 'custom',
    remoteUrl: url,
    enabled: true,
    priority: 100,
    trustMode: 'manual_review',
    isOfficial: false,
    createdAt: now,
    updatedAt: now,
  };

  await deps.repositorySourceRepo.put(source);
  return source;
}

export async function removeRepositorySource(
  deps: RepositorySourceManagerDeps,
  id: string,
): Promise<void> {
  const source = await deps.repositorySourceRepo.get(id);
  if (!source) {
    throw new Error(`Repository source not found: ${id}`);
  }
  if (source.isOfficial) {
    throw new Error('Cannot remove the official repository source');
  }

  await deps.repositorySourceRepo.delete(id);
}

export async function enableRepositorySource(
  deps: RepositorySourceManagerDeps,
  id: string,
): Promise<MarketplaceRepositorySource> {
  const source = await deps.repositorySourceRepo.get(id);
  if (!source) {
    throw new Error(`Repository source not found: ${id}`);
  }

  const updated: MarketplaceRepositorySource = { ...source, enabled: true, updatedAt: deps.tsGen() };
  await deps.repositorySourceRepo.put(updated);
  return updated;
}

export async function disableRepositorySource(
  deps: RepositorySourceManagerDeps,
  id: string,
): Promise<MarketplaceRepositorySource> {
  const source = await deps.repositorySourceRepo.get(id);
  if (!source) {
    throw new Error(`Repository source not found: ${id}`);
  }

  const updated: MarketplaceRepositorySource = { ...source, enabled: false, updatedAt: deps.tsGen() };
  await deps.repositorySourceRepo.put(updated);
  return updated;
}

export async function updateRepositorySourceBranch(
  deps: RepositorySourceManagerDeps,
  id: string,
  branch: string,
): Promise<MarketplaceRepositorySource> {
  const source = await deps.repositorySourceRepo.get(id);
  if (!source) {
    throw new Error(`Repository source not found: ${id}`);
  }

  // Use branchOverride to support branches with slashes (e.g. "user/feature")
  // Setting to null clears the override and falls back to URL-parsed branch (usually "main")
  const updated: MarketplaceRepositorySource = {
    ...source,
    branchOverride: branch === 'main' ? null : branch,
    updatedAt: deps.tsGen(),
  };
  await deps.repositorySourceRepo.put(updated);
  return updated;
}

export function getDefaultOfficialSource(): OfficialMarketplaceRepositorySource {
  const now = new Date().toISOString() as IsoDateString;
  return {
    id: 'official',
    label: 'Official OS Loop AI',
    kind: 'official',
    remoteUrl: OFFICIAL_REPOSITORY_URL,
    enabled: true,
    priority: 0,
    trustMode: 'full',
    isOfficial: true,
    createdAt: now,
    updatedAt: now,
  };
}
