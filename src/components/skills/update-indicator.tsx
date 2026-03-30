'use client';

import { cn } from '@/lib/ui/cn';
import { Button } from '@/components/ui/button';

export function UpdateIndicator({
  currentVersion,
  latestVersion,
  onUpdate,
  className,
}: {
  currentVersion: string;
  latestVersion: string;
  onUpdate: () => void;
  className?: string;
}) {
  if (currentVersion === latestVersion) return null;

  return (
    <div className={cn('flex items-center gap-2 text-xs', className)}>
      <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 font-medium text-orange-700">
        Update: {currentVersion} → {latestVersion}
      </span>
      <Button variant="outline" size="sm" onClick={onUpdate}>
        Update
      </Button>
    </div>
  );
}
