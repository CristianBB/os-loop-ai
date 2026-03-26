'use client';

import { cn } from '@/lib/ui/cn';
import { SkillStateBadge } from './skill-state-badge';
import type { SkillPackage, SkillLifecycleState, SkillFamilyListItem } from '@/types';

export interface SkillCardProps {
  name: string;
  description: string;
  version: string;
  state: SkillLifecycleState;
  sourceType: string;
  authorshipOrigin: 'user' | 'agent';
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}

export function SkillCard({
  name,
  description,
  version,
  state,
  sourceType,
  authorshipOrigin,
  selected,
  onClick,
  className,
}: SkillCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'w-full rounded-lg border p-3 text-left transition-colors hover:bg-accent',
        selected && 'border-primary bg-accent',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium text-sm">{name}</span>
            <span className="text-xs text-muted-foreground">v{version}</span>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{description}</p>
        </div>
        <SkillStateBadge state={state} />
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <span className="capitalize">{sourceType}</span>
        {authorshipOrigin === 'agent' && (
          <span className="rounded bg-purple-100 px-1.5 py-0.5 text-purple-700">AI Generated</span>
        )}
      </div>
    </button>
  );
}

export function packageToCardProps(pkg: SkillPackage): Omit<SkillCardProps, 'onClick' | 'selected'> {
  return {
    name: pkg.name,
    description: pkg.description,
    version: pkg.version,
    state: pkg.lifecycleState,
    sourceType: pkg.sourceType,
    authorshipOrigin: pkg.authorship.origin,
  };
}

export function FamilyCard({
  family,
  selected,
  onClick,
  className,
}: {
  family: SkillFamilyListItem;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const instanceSummaryParts: string[] = [];
  if (family.instanceCount > 0) {
    instanceSummaryParts.push(`${family.instanceCount} instance${family.instanceCount !== 1 ? 's' : ''}`);
  }
  if (family.needsReconfigurationInstanceCount > 0) {
    instanceSummaryParts.push(`${family.needsReconfigurationInstanceCount} needs config`);
  }
  const instanceSummary = instanceSummaryParts.join(', ');

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'w-full rounded-lg border p-3 text-left transition-colors hover:bg-accent',
        selected && 'border-primary bg-accent',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium text-sm">{family.displayName}</span>
            <span className="text-xs text-muted-foreground">
              {family.latestVersion ? `v${family.latestVersion}` : 'No version'}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{family.description}</p>
        </div>
        <SkillStateBadge state={family.lifecycleStatus} />
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <span className="capitalize">{family.sourceType}</span>
        {instanceSummary && <span>&middot; {instanceSummary}</span>}
      </div>
    </button>
  );
}
