'use client';

import { useState } from 'react';
import { useSkillStore, useSkillStoreApi } from '@/stores/skill-store-context';
import { SkillStateBadge } from './skill-state-badge';
import { InstanceUpgradeDialog } from './instance-upgrade-dialog';
import { Button } from '@/components/ui/button';
import type { SkillInstanceListItem, SkillVersionListItem, SkillInstanceUpgradeResult, UUIDv7 } from '@/types';

export function InstanceDetail({
  instance,
  versions,
}: {
  instance: SkillInstanceListItem;
  versions: SkillVersionListItem[];
}) {
  const storeApi = useSkillStoreApi();
  const [upgradeResult, setUpgradeResult] = useState<SkillInstanceUpgradeResult | null>(null);
  const [switching, setSwitching] = useState(false);

  const readyVersions = versions.filter((v) => v.status === 'ready' || v.status === 'validated');
  const currentVersion = versions.find((v) => `v${v.version}` === `v${instance.selectedVersion}`);

  async function handleVersionSwitch(targetVersionId: UUIDv7) {
    setSwitching(true);
    try {
      const result = await storeApi.getState().switchInstanceVersion(instance.skillInstanceId, targetVersionId);
      if (result.userActionRequired) {
        setUpgradeResult(result);
      }
    } catch {
      // Error is handled by the store
    } finally {
      setSwitching(false);
    }
  }

  async function handleDisable() {
    await storeApi.getState().disableInstance(instance.skillInstanceId);
  }

  async function handleEnable() {
    await storeApi.getState().enableInstance(instance.skillInstanceId);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">{instance.displayName}</h3>
            <p className="text-xs text-muted-foreground">
              {instance.instanceKey} &middot; v{instance.selectedVersion}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {instance.isDefault && (
              <span className="rounded bg-blue-100 px-1.5 py-0.5 text-xs text-blue-700">Default</span>
            )}
            <SkillStateBadge state={instance.status} />
          </div>
        </div>

        {instance.purpose && (
          <p className="mt-2 text-sm text-muted-foreground">{instance.purpose}</p>
        )}

        <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
          {instance.missingSecretRequirementCount > 0 && (
            <span className="text-orange-600">
              {instance.missingSecretRequirementCount} missing secret{instance.missingSecretRequirementCount !== 1 ? 's' : ''}
            </span>
          )}
          {instance.missingConfigRequirementCount > 0 && (
            <span className="text-orange-600">
              {instance.missingConfigRequirementCount} missing config{instance.missingConfigRequirementCount !== 1 ? 's' : ''}
            </span>
          )}
          {instance.lastUsedAt && (
            <span>Last used: {new Date(instance.lastUsedAt).toLocaleDateString()}</span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {instance.status === 'disabled' ? (
          <Button variant="outline" size="sm" onClick={handleEnable}>Enable</Button>
        ) : (
          <Button variant="outline" size="sm" onClick={handleDisable}>Disable</Button>
        )}
      </div>

      {readyVersions.length > 1 && (
        <div>
          <h4 className="text-sm font-semibold">Switch Version</h4>
          <div className="mt-2 space-y-1">
            {readyVersions.map((v) => {
              const isCurrent = currentVersion?.skillVersionId === v.skillVersionId;
              return (
                <div key={v.skillVersionId} className="flex items-center justify-between rounded-md border px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm">v{v.version}</span>
                    <SkillStateBadge state={v.status} />
                    {isCurrent && (
                      <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-700">Current</span>
                    )}
                  </div>
                  {!isCurrent && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={switching}
                      onClick={() => handleVersionSwitch(v.skillVersionId)}
                    >
                      Switch
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <InstanceUpgradeDialog
        result={upgradeResult}
        onClose={() => setUpgradeResult(null)}
      />
    </div>
  );
}
