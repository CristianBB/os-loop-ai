'use client';

import { useSkillStore } from '@/stores/skill-store-context';
import { SkillCard, packageToCardProps } from './skill-card';
import { TrustBadge } from './trust-badge';
import { EmptyState } from '@/components/primitives/empty-state';
import { cn } from '@/lib/ui/cn';
import type { SkillLifecycleState } from '@/types';

const INSTALLED_STATES: Set<SkillLifecycleState> = new Set([
  'installed',
  'configured',
  'disabled',
  'update_available',
  'incompatible',
]);

export function InstalledList({ className }: { className?: string }) {
  const packages = useSkillStore((s) => s.packages);
  const activePackageId = useSkillStore((s) => s.activePackageId);
  const selectPackage = useSkillStore((s) => s.selectPackage);

  const installedPackages = packages.filter((p) => INSTALLED_STATES.has(p.lifecycleState));

  if (installedPackages.length === 0) {
    return (
      <EmptyState
        title="No installed skills"
        description="Install skills from the marketplace to get started."
      />
    );
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <h2 className="text-sm font-semibold">Installed Skills</h2>
      <div className="flex flex-col gap-2">
        {installedPackages.map((pkg) => (
          <div key={pkg.id} className="space-y-1">
            <SkillCard
              {...packageToCardProps(pkg)}
              selected={activePackageId === pkg.id}
              onClick={() => selectPackage(pkg.id)}
            />
            {pkg.trustMetadata && (
              <div className="px-3">
                <TrustBadge trust={pkg.trustMetadata} />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
