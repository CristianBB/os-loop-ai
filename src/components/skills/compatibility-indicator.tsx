'use client';

import { cn } from '@/lib/ui/cn';
import type { CompatibilityStatus } from '@/types';

const STATUS_CONFIG: Record<CompatibilityStatus, { label: string; className: string }> = {
  compatible: { label: 'Compatible', className: 'text-green-700' },
  partially_compatible: { label: 'Partially Compatible', className: 'text-yellow-700' },
  incompatible: { label: 'Incompatible', className: 'text-red-700' },
};

export function CompatibilityIndicator({
  status,
  warnings = [],
  blockers = [],
  className,
}: {
  status: CompatibilityStatus;
  warnings?: string[];
  blockers?: string[];
  className?: string;
}) {
  const config = STATUS_CONFIG[status];

  return (
    <div className={cn('text-xs', className)}>
      <span className={cn('font-medium', config.className)}>{config.label}</span>
      {blockers.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-red-600">
          {blockers.map((b, i) => (
            <li key={i}>Blocker: {b}</li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-yellow-600">
          {warnings.map((w, i) => (
            <li key={i}>Warning: {w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
