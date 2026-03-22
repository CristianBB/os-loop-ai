'use client';

import { cn } from '@/lib/ui/cn';
import type { SkillLifecycleState } from '@/types';

const STATE_CONFIG: Record<SkillLifecycleState, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-gray-100 text-gray-700' },
  validating: { label: 'Validating', className: 'bg-blue-100 text-blue-700' },
  validation_failed: { label: 'Validation Failed', className: 'bg-red-100 text-red-700' },
  ready: { label: 'Ready', className: 'bg-green-100 text-green-700' },
  installed: { label: 'Installed', className: 'bg-green-100 text-green-700' },
  configured: { label: 'Configured', className: 'bg-green-100 text-green-700' },
  disabled: { label: 'Disabled', className: 'bg-yellow-100 text-yellow-700' },
  incompatible: { label: 'Incompatible', className: 'bg-red-100 text-red-700' },
  update_available: { label: 'Update Available', className: 'bg-orange-100 text-orange-700' },
};

export function SkillStateBadge({
  state,
  className,
}: {
  state: SkillLifecycleState;
  className?: string;
}) {
  const config = STATE_CONFIG[state];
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
