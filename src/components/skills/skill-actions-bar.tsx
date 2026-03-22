'use client';

import { useState } from 'react';
import { useSkillStore, useSkillStoreApi } from '@/stores/skill-store-context';
import { Button } from '@/components/ui/button';
import { ExportDialog } from './export-dialog';

export function SkillActionsBar() {
  const activeDraftId = useSkillStore((s) => s.activeDraftId);
  const activePackageId = useSkillStore((s) => s.activePackageId);
  const packages = useSkillStore((s) => s.packages);
  const storeApi = useSkillStoreApi();

  const [exportJson, setExportJson] = useState<string | null>(null);

  const selectedPackage = packages.find((p) => p.id === activePackageId);
  const isDraft = !!activeDraftId;
  const isPackage = !!activePackageId;

  if (!isDraft && !isPackage) return null;

  async function handleActivate() {
    if (activeDraftId) {
      await storeApi.getState().activateDraft(activeDraftId);
    }
  }

  async function handleDelete() {
    if (activeDraftId) {
      await storeApi.getState().deleteDraft(activeDraftId);
    }
  }

  async function handleDisable() {
    if (activePackageId) {
      await storeApi.getState().disableSkill(activePackageId);
    }
  }

  async function handleEnable() {
    if (activePackageId) {
      await storeApi.getState().enableSkill(activePackageId);
    }
  }

  async function handleExport() {
    if (activePackageId) {
      const json = await storeApi.getState().exportSkill(activePackageId);
      setExportJson(json);
    }
  }

  async function handleFork() {
    if (activePackageId) {
      await storeApi.getState().forkSkill(activePackageId);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {isDraft && (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => storeApi.getState().validateDraft(activeDraftId!)}
            >
              Validate
            </Button>
            <Button variant="outline" size="sm" onClick={handleActivate}>
              Activate
            </Button>
            <Button variant="destructive" size="sm" onClick={handleDelete}>
              Delete
            </Button>
          </>
        )}

        {isPackage && selectedPackage && (
          <>
            {selectedPackage.lifecycleState === 'disabled' ? (
              <Button variant="outline" size="sm" onClick={handleEnable}>
                Enable
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={handleDisable}>
                Disable
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={handleExport}>
              Export
            </Button>
            {selectedPackage.sourceType === 'marketplace' && (
              <Button variant="outline" size="sm" onClick={handleFork}>
                Fork to Local
              </Button>
            )}
          </>
        )}
      </div>

      <ExportDialog
        open={!!exportJson}
        onClose={() => setExportJson(null)}
        json={exportJson ?? ''}
      />
    </>
  );
}
