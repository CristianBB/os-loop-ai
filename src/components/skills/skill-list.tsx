'use client';

import { useState } from 'react';
import { useSkillStore } from '@/stores/skill-store-context';
import { SkillCard, draftToCardProps, packageToCardProps } from './skill-card';
import { EmptyState } from '@/components/primitives/empty-state';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/ui/cn';

type FilterTab = 'all' | 'drafts' | 'active' | 'generated';

export function SkillList({
  onCreateClick,
  className,
}: {
  onCreateClick?: () => void;
  className?: string;
}) {
  const drafts = useSkillStore((s) => s.drafts);
  const packages = useSkillStore((s) => s.packages);
  const activeDraftId = useSkillStore((s) => s.activeDraftId);
  const activePackageId = useSkillStore((s) => s.activePackageId);
  const selectDraft = useSkillStore((s) => s.selectDraft);
  const selectPackage = useSkillStore((s) => s.selectPackage);
  const draftValidationStateById = useSkillStore((s) => s.draftValidationStateById);

  const [filter, setFilter] = useState<FilterTab>('all');

  const filteredDrafts = filter === 'active'
    ? []
    : filter === 'generated'
      ? drafts.filter((d) => d.authorship.origin === 'agent' || d.sourceType === 'generated')
      : drafts;

  const filteredPackages = filter === 'drafts'
    ? []
    : filter === 'generated'
      ? packages.filter((p) => p.authorship.origin === 'agent' || p.sourceType === 'generated')
      : packages;

  const localPackages = filteredPackages.filter((p) =>
    p.sourceType !== 'marketplace' || filter === 'all' || filter === 'generated',
  );

  const hasItems = filteredDrafts.length > 0 || localPackages.length > 0;

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">My Skills</h2>
        <Button variant="outline" size="sm" onClick={onCreateClick}>
          Create Skill
        </Button>
      </div>

      <div className="flex gap-1" role="tablist">
        {(['all', 'drafts', 'active', 'generated'] as const).map((tab) => (
          <button
            key={tab}
            role="tab"
            aria-selected={filter === tab}
            onClick={() => setFilter(tab)}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors',
              filter === tab
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-accent',
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {!hasItems ? (
        <EmptyState
          title="No skills"
          description="Create a new skill or browse the marketplace."
        />
      ) : (
        <div className="flex flex-col gap-2">
          {filteredDrafts.map((draft) => (
            <SkillCard
              key={draft.id}
              {...draftToCardProps(draft)}
              state={draftValidationStateById[draft.id] ?? 'draft'}
              selected={activeDraftId === draft.id}
              onClick={() => selectDraft(draft.id)}
            />
          ))}
          {localPackages.map((pkg) => (
            <SkillCard
              key={pkg.id}
              {...packageToCardProps(pkg)}
              selected={activePackageId === pkg.id}
              onClick={() => selectPackage(pkg.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
