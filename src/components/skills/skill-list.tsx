'use client';

import { useState } from 'react';
import { useSkillStore } from '@/stores/skill-store-context';
import { SkillCard, packageToCardProps, FamilyCard } from './skill-card';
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
  const families = useSkillStore((s) => s.families);
  const activeDefinitionId = useSkillStore((s) => s.activeDefinitionId);
  const selectFamily = useSkillStore((s) => s.selectFamily);
  const packages = useSkillStore((s) => s.packages);
  const activeSkillId = useSkillStore((s) => s.activeSkillId);
  const selectSkill = useSkillStore((s) => s.selectSkill);

  const [filter, setFilter] = useState<FilterTab>('all');

  const filteredFamilies = families.filter((f) => {
    switch (filter) {
      case 'drafts':
        return f.lifecycleStatus === 'draft';
      case 'active':
        return f.lifecycleStatus === 'ready';
      case 'generated':
        return f.sourceType === 'generated';
      default:
        return true;
    }
  });

  // Build a set of package IDs that already have a corresponding SkillDefinition (family)
  // to avoid showing duplicates (marketplace install creates both SkillPackage and SkillDefinition).
  const familySkillIds = new Set(families.map((f) => f.skillDefinitionId));

  const filteredPackages = packages.filter((pkg) => {
    // Skip packages that already appear as families
    if (familySkillIds.has(pkg.id)) return false;

    switch (filter) {
      case 'drafts':
        return pkg.lifecycleState === 'draft';
      case 'active':
        return pkg.lifecycleState !== 'draft' && pkg.lifecycleState !== 'disabled';
      case 'generated':
        return pkg.authorship.origin === 'agent' || pkg.sourceType === 'generated';
      default:
        return true;
    }
  });

  const hasItems = filteredFamilies.length > 0 || filteredPackages.length > 0;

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
          {filteredFamilies.map((family) => (
            <FamilyCard
              key={family.skillDefinitionId}
              family={family}
              selected={activeDefinitionId === family.skillDefinitionId}
              onClick={() => selectFamily(family.skillDefinitionId)}
            />
          ))}
          {filteredPackages.map((pkg) => (
            <SkillCard
              key={pkg.id}
              {...packageToCardProps(pkg)}
              selected={activeSkillId === pkg.id}
              onClick={() => selectSkill(pkg.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
