'use client';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/ui/cn';
import type { MarketplaceRepositorySkillRef } from '@/types';

export function MarketplaceSkillCard({
  skill,
  selected,
  onSelect,
  onFork,
}: {
  skill: MarketplaceRepositorySkillRef;
  selected?: boolean;
  onSelect?: () => void;
  onFork?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'w-full rounded-lg border p-3 text-left transition-colors hover:bg-accent',
        selected && 'border-primary bg-accent',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium text-sm">{skill.title}</span>
            <span className="text-xs text-muted-foreground">v{skill.version}</span>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{skill.shortDescription}</p>
          <p className="mt-1 text-xs text-muted-foreground">by {skill.publisher.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">from {skill.sourceRepositoryLabel}</p>
          {skill.trust.isOfficial && (
            <span className="mt-1 inline-block rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">
              Official
            </span>
          )}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        {onFork && (
          <Button
            variant="outline"
            size="sm"
            onClick={(event) => {
              event.stopPropagation();
              onFork();
            }}
          >
            Fork to Local
          </Button>
        )}
      </div>
    </button>
  );
}
