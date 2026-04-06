'use client';

import { cn } from '@/lib/ui/cn';
import type { SkillLifecycleState } from '@/types';
import type { SkillDefinitionLifecycleStatus } from '@/types/skill-definition';
import type { SkillInstanceStatus } from '@/types/skill-instance';
import type { SkillVersionStatus } from '@/types/skill-version';

type BadgeState = SkillLifecycleState | SkillDefinitionLifecycleStatus | SkillInstanceStatus | SkillVersionStatus;

const STATE_CONFIG: Record<string, { label: string; className: string }> = {
  // Legacy SkillLifecycleState
  draft: { label: 'Draft', className: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300' },
  validating: { label: 'Validating', className: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200' },
  validation_failed: { label: 'Validation Failed', className: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200' },
  ready: { label: 'Ready', className: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' },
  installed: { label: 'Installed', className: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' },
  configured: { label: 'Configured', className: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' },
  disabled: { label: 'Disabled', className: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' },
  incompatible: { label: 'Incompatible', className: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200' },
  update_available: { label: 'Update Available', className: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200' },
  // New domain model statuses
  deprecated: { label: 'Deprecated', className: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200' },
  archived: { label: 'Archived', className: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
  configuring: { label: 'Configuring', className: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200' },
  needs_reconfiguration: { label: 'Needs Config', className: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200' },
  error: { label: 'Error', className: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200' },
  validated: { label: 'Validated', className: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' },
  failed: { label: 'Failed', className: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200' },
};

const FALLBACK_CONFIG = { label: 'Unknown', className: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' };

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
