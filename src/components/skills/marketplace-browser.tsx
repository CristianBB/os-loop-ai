'use client';

import { useState } from 'react';
import { useSkillStore, useSkillStoreApi } from '@/stores/skill-store-context';
import { MarketplaceSkillCard } from './marketplace-skill-card';
import { EmptyState } from '@/components/primitives/empty-state';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/ui/cn';

export function MarketplaceBrowser({ className }: { className?: string }) {
  const searchResults = useSkillStore((s) => s.marketplaceSearchResults);
  const searchLoading = useSkillStore((s) => s.marketplaceSearchLoading);
  const selectedMarketplaceSkillId = useSkillStore((s) => s.selectedMarketplaceSkillId);
  const storeApi = useSkillStoreApi();

  const [query, setQuery] = useState('');

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    await storeApi.getState().searchMarketplace(query.trim());
  }

  async function handleSelect(marketplaceId: string) {
    storeApi.getState().selectMarketplaceSkill(marketplaceId);
    await storeApi.getState().loadMarketplaceSkillDetails(marketplaceId);
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <h2 className="text-sm font-semibold">Marketplace</h2>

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
              key={skill.marketplaceId}
              skill={skill}
              selected={selectedMarketplaceSkillId === skill.marketplaceId}
              onSelect={() => handleSelect(skill.marketplaceId)}
            />
          ))}
          <p className="text-xs text-muted-foreground">
            {searchResults.totalCount} result{searchResults.totalCount !== 1 ? 's' : ''}
          </p>
        </div>
      )}
    </div>
  );
}
