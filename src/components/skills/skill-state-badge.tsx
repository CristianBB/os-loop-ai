'use client';

import { cn } from '@/lib/ui/cn';
import type { SkillLifecycleState } from '@/types';
import type { SkillDefinitionLifecycleStatus } from '@/types/skill-definition';
import type { SkillInstanceStatus } from '@/types/skill-instance';
import type { SkillVersionStatus } from '@/types/skill-version';

type BadgeState = SkillLifecycleState | SkillDefinitionLifecycleStatus | SkillInstanceStatus | SkillVersionStatus;

const STATE_CONFIG: Record<string, { label: string; className: string }> = {
  // Legacy SkillLifecycleState
  draft: { label: 'Draft', className: 'bg-gray-100 text-gray-700' },
  validating: { label: 'Validating', className: 'bg-blue-100 text-blue-700' },
  validation_failed: { label: 'Validation Failed', className: 'bg-red-100 text-red-700' },
  ready: { label: 'Ready', className: 'bg-green-100 text-green-700' },
  installed: { label: 'Installed', className: 'bg-green-100 text-green-700' },
  configured: { label: 'Configured', className: 'bg-green-100 text-green-700' },
  disabled: { label: 'Disabled', className: 'bg-yellow-100 text-yellow-700' },
  incompatible: { label: 'Incompatible', className: 'bg-red-100 text-red-700' },
  update_available: { label: 'Update Available', className: 'bg-orange-100 text-orange-700' },
  // New domain model statuses
  deprecated: { label: 'Deprecated', className: 'bg-orange-100 text-orange-700' },
  archived: { label: 'Archived', className: 'bg-gray-100 text-gray-500' },
  configuring: { label: 'Configuring', className: 'bg-blue-100 text-blue-700' },
  needs_reconfiguration: { label: 'Needs Config', className: 'bg-orange-100 text-orange-700' },
  error: { label: 'Error', className: 'bg-red-100 text-red-700' },
  validated: { label: 'Validated', className: 'bg-green-100 text-green-700' },
  failed: { label: 'Failed', className: 'bg-red-100 text-red-700' },
};

const FALLBACK_CONFIG = { label: 'Unknown', className: 'bg-gray-100 text-gray-500' };

export function SkillStateBadge({
  state,
  className,
}: {
  state: BadgeState;
  className?: string;
}) {
  const config = STATE_CONFIG[state] ?? FALLBACK_CONFIG;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
        config.className,
        className,
      )}
    >
      {config.label}
    </span>
  );
}
