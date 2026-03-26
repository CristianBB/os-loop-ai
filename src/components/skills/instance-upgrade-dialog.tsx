'use client';

import { Button } from '@/components/ui/button';
import type { SkillInstanceUpgradeResult } from '@/types';

export function InstanceUpgradeDialog({
  result,
  onClose,
}: {
  result: SkillInstanceUpgradeResult | null;
  onClose: () => void;
}) {
  if (!result) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-md rounded-lg border bg-background p-6 shadow-lg">
        <h3 className="text-lg font-semibold">Version Switch Result</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {result.userActionRequired
            ? 'This version switch requires your attention.'
            : 'Version switch completed successfully.'}
        </p>

        <div className="mt-4 space-y-3">
          {result.preservedBindingKeys.length > 0 && (
            <div>
              <h4 className="text-xs font-medium text-green-700">Preserved Bindings</h4>
              <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                {result.preservedBindingKeys.map((key) => (
                  <li key={key}>{key}</li>
                ))}
              </ul>
            </div>
          )}

          {result.missingRequirementKeys.length > 0 && (
            <div>
              <h4 className="text-xs font-medium text-orange-700">Missing Requirements</h4>
              <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                {result.missingRequirementKeys.map((key) => (
                  <li key={key}>{key}</li>
                ))}
              </ul>
            </div>
          )}

          {result.invalidatedBindingKeys.length > 0 && (
            <div>
              <h4 className="text-xs font-medium text-red-700">Invalidated Bindings</h4>
              <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                {result.invalidatedBindingKeys.map((key) => (
                  <li key={key}>{key}</li>
                ))}
              </ul>
            </div>
          )}

          {result.preservedConfigKeys.length > 0 && (
            <div>
              <h4 className="text-xs font-medium text-green-700">Preserved Config</h4>
              <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                {result.preservedConfigKeys.map((key) => (
                  <li key={key}>{key}</li>
                ))}
              </ul>
            </div>
          )}

          {result.missingConfigKeys.length > 0 && (
            <div>
              <h4 className="text-xs font-medium text-orange-700">Missing Config</h4>
              <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                {result.missingConfigKeys.map((key) => (
                  <li key={key}>{key}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
