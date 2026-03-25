'use client';

import { Button } from '@/components/ui/button';
import { CompatibilityIndicator } from './compatibility-indicator';
import { TrustBadge } from './trust-badge';
import type { MarketplaceInstallPlan } from '@/types';

export function InstallConfirmDialog({
  open,
  onClose,
  onConfirm,
  plan,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  plan: MarketplaceInstallPlan | null;
}) {
  if (!open || !plan) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-lg bg-background p-6 shadow-lg">
        <h2 className="text-lg font-semibold">Install {plan.skillRef.title}?</h2>
        <div className="mt-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            Version {plan.skillRef.version} by {plan.skillRef.publisher.name}
          </p>
          <p className="text-xs text-muted-foreground">
            Source: {plan.skillRef.sourceRepositoryLabel}
          </p>

          {plan.trustReport && (
            <TrustBadge
              trust={{
                verified: plan.trustReport.verified,
                lastAuditedAt: plan.trustReport.lastAuditedAt,
                securityStatus: plan.trustReport.securityStatus,
                repositoryStars: plan.trustReport.repositoryStars,
                lastCommitAt: plan.trustReport.lastCommitAt,
                isOfficial: plan.trustReport.isOfficial,
              }}
            />
          )}

          <CompatibilityIndicator
            status={plan.compatibilityReport.status}
            warnings={plan.compatibilityReport.warnings}
            blockers={plan.compatibilityReport.blockers}
          />

          {plan.requiredBindings.length > 0 && (
            <div>
              <p className="text-xs font-medium">Required Bindings:</p>
              <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                {plan.requiredBindings.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={onConfirm}>Install</Button>
        </div>
      </div>
    </div>
  );
}
