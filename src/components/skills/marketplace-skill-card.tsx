'use client';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/ui/cn';
import type { MarketplaceSkillRef } from '@/types';

export function MarketplaceSkillCard({
  skill,
  selected,
  onSelect,
  onFork,
}: {
  skill: MarketplaceSkillRef;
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
            <span className="truncate font-medium text-sm">{skill.name}</span>
            <span className="text-xs text-muted-foreground">v{skill.version}</span>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{skill.description}</p>
          <p className="mt-1 text-xs text-muted-foreground">by {skill.author}</p>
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
