'use client';

import { SkillStateBadge } from './skill-state-badge';
import { cn } from '@/lib/ui/cn';
import type { SkillInstanceListItem } from '@/types';
import type { UUIDv7 } from '@/types';

export function InstanceList({
  instances,
  selectedInstanceId,
  onSelect,
}: {
  instances: SkillInstanceListItem[];
  selectedInstanceId?: UUIDv7 | null;
  onSelect?: (instanceId: UUIDv7) => void;
}) {
  if (instances.length === 0) {
    return <p className="text-xs text-muted-foreground">No instances yet.</p>;
  }

  return (
    <div className="space-y-2">
      {instances.map((inst) => (
        <button
          key={inst.skillInstanceId}
          type="button"
          onClick={() => onSelect?.(inst.skillInstanceId)}
          className={cn(
            'w-full rounded-md border px-3 py-2 text-left transition-colors hover:bg-accent',
            selectedInstanceId === inst.skillInstanceId && 'border-primary bg-accent',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-medium truncate">{inst.displayName}</span>
              {inst.isDefault && (
                <span className="shrink-0 rounded bg-blue-100 px-1.5 py-0.5 text-xs text-blue-700">Default</span>
              )}
              <SkillStateBadge state={inst.status} />
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">v{inst.selectedVersion}</span>
          </div>
          <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
            <span>{inst.instanceKey}</span>
            {inst.missingSecretRequirementCount > 0 && (
              <span className="text-orange-600">
                {inst.missingSecretRequirementCount} missing secret{inst.missingSecretRequirementCount !== 1 ? 's' : ''}
              </span>
            )}
            {inst.missingConfigRequirementCount > 0 && (
              <span className="text-orange-600">
                {inst.missingConfigRequirementCount} missing config{inst.missingConfigRequirementCount !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </button>
      ))}
    </div>
  );
}
