'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSkillStore, useSkillStoreApi } from '@/stores/skill-store-context';
import { Button } from '@/components/ui/button';
import { ExportDialog } from './export-dialog';

export function SkillActionsBar() {
  const activeSkillId = useSkillStore((s) => s.activeSkillId);
  const activeDefinitionId = useSkillStore((s) => s.activeDefinitionId);
  const packages = useSkillStore((s) => s.packages);
  const selectedFamilyDetail = useSkillStore((s) => s.selectedFamilyDetail);
  const storeApi = useSkillStoreApi();

  const [exportJson, setExportJson] = useState<string | null>(null);

  // New domain model actions
  if (activeDefinitionId && selectedFamilyDetail) {
    const family = selectedFamilyDetail.family;
    const isDraft = family.lifecycleStatus === 'draft';
    const draftVersion = isDraft ? selectedFamilyDetail.versions[0] : null;

    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          {isDraft && draftVersion && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (activeSkillId) {
                    storeApi.getState().validateDraft(activeSkillId);
                  }
                }}
              >
                Validate
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => storeApi.getState().activateDraftV2(draftVersion.skillVersionId)}
              >
                Activate
              </Button>
            </>
          )}

          {!isDraft && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  const json = await storeApi.getState().exportSkillV2(activeDefinitionId);
                  setExportJson(json);
                }}
              >
                Export
              </Button>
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

  // Legacy package actions
  const selectedPackage = packages.find((p) => p.id === activeSkillId);
  const isDraft = selectedPackage?.lifecycleState === 'draft';
  const isPackage = !!selectedPackage && !isDraft;

  if (!selectedPackage) return null;

  async function handleActivate() {
    if (activeSkillId && isDraft) {
      await storeApi.getState().activateDraft(activeSkillId);
    }
  }

  async function handleDelete() {
    if (activeSkillId && isDraft) {
      await storeApi.getState().deleteDraft(activeSkillId);
    }
  }

  async function handleDeleteSkill() {
    if (activeSkillId && isPackage) {
      await storeApi.getState().deleteSkill(activeSkillId);
    }
  }

  async function handleDisable() {
    if (activeSkillId) {
      await storeApi.getState().disableSkill(activeSkillId);
    }
  }

  async function handleEnable() {
    if (activeSkillId) {
      await storeApi.getState().enableSkill(activeSkillId);
    }
  }

  async function handleExport() {
    if (activeSkillId) {
      const json = await storeApi.getState().exportSkill(activeSkillId);
      setExportJson(json);
    }
  }

  async function handleFork() {
    if (activeSkillId) {
      await storeApi.getState().forkSkill(activeSkillId);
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
              onClick={() => storeApi.getState().validateDraft(activeSkillId!)}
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
            <Button variant="destructive" size="sm" onClick={handleDeleteSkill}>
              Delete
            </Button>
            {(selectedPackage.manifest.views?.length ?? 0) > 0 &&
              selectedPackage.uiModuleSource != null &&
              (selectedPackage.manifest.workspaceSupport ?? 'none') !== 'none' && (
              <Link href={`/skill/${selectedPackage.id}`} className="ml-auto">
                <Button variant="default" size="sm">
                  Open
                </Button>
              </Link>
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
