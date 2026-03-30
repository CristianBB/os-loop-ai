'use client';

import { useState } from 'react';
import { useSkillStore, useSkillStoreApi } from '@/stores/skill-store-context';
import { MarketplaceSkillCard } from './marketplace-skill-card';
import { RepositorySourcesPanel } from './repository-sources-panel';
import { EmptyState } from '@/components/primitives/empty-state';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/ui/cn';
import type { MarketplaceRepositorySkillRef } from '@/types/marketplace-repository';

export function MarketplaceBrowser({ className }: { className?: string }) {
  const searchResults = useSkillStore((s) => s.marketplaceSearchResults);
  const searchLoading = useSkillStore((s) => s.marketplaceSearchLoading);
  const selectedRef = useSkillStore((s) => s.selectedMarketplaceSkillRef);
  const storeApi = useSkillStoreApi();

  const repositorySources = useSkillStore((s) => s.repositorySources);
  const enabledCount = repositorySources.filter((s) => s.enabled).length;

  const [query, setQuery] = useState('');
  const [sourcesExpanded, setSourcesExpanded] = useState(false);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    await storeApi.getState().searchMarketplace(query.trim());
  }

  async function handleSelect(skill: MarketplaceRepositorySkillRef) {
    storeApi.getState().selectMarketplaceSkill(skill);
    await storeApi.getState().loadMarketplaceSkillDetails(skill.sourceRepositoryId, skill.skillSlug);
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <h2 className="text-sm font-semibold">Marketplace</h2>

      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSourcesExpanded((prev) => !prev)}
        >
          Sources ({enabledCount})
        </Button>
        {sourcesExpanded && <RepositorySourcesPanel className="mt-2" />}
      </div>

      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search skills..."
          className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <Button type="submit" variant="default" size="sm" disabled={searchLoading}>
          {searchLoading ? 'Searching...' : 'Search'}
        </Button>
      </form>

      {searchResults && searchResults.results.length === 0 && (
        <EmptyState
          title="No results"
          description="Try a different search term."
        />
      )}

      {searchResults && searchResults.results.length > 0 && (
        <div className="flex flex-col gap-2">
          {searchResults.results.map((skill) => (
            <MarketplaceSkillCard
              key={`${skill.sourceRepositoryId}::${skill.skillSlug}`}
              skill={skill}
              selected={selectedRef?.sourceRepositoryId === skill.sourceRepositoryId && selectedRef?.skillSlug === skill.skillSlug}
              onSelect={() => handleSelect(skill)}
            />
          ))}
          <p className="text-xs text-muted-foreground">
            {searchResults.totalCount} result{searchResults.totalCount !== 1 ? 's' : ''}
            {searchResults.sourcesSummary.length > 0 && (
              <> from {searchResults.sourcesSummary.filter((s) => s.status === 'success').length} source{searchResults.sourcesSummary.filter((s) => s.status === 'success').length !== 1 ? 's' : ''}</>
            )}
            {searchResults.sourcesSummary.some((s) => s.status === 'error') && (
              <>, {searchResults.sourcesSummary.filter((s) => s.status === 'error').length} unavailable</>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
