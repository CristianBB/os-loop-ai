'use client';

import { useSkillStore, useSkillStoreApi } from '@/stores/skill-store-context';
import { Button } from '@/components/ui/button';

export function ValidationPanel() {
  const activeDraftId = useSkillStore((s) => s.activeDraftId);
  const validationResult = useSkillStore((s) => s.validationResult);
  const storeApi = useSkillStoreApi();

  if (!activeDraftId) return null;

  function handleValidate() {
    storeApi.getState().validateDraft(activeDraftId!);
  }

  function handleClear() {
    storeApi.getState().clearValidation();
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={handleValidate}>
          Validate
        </Button>
        {validationResult && (
          <Button variant="ghost" size="sm" onClick={handleClear}>
            Clear
          </Button>
        )}
      </div>

      {validationResult && (
        <div className="rounded-lg border p-3">
          {validationResult.valid ? (
            <p className="text-sm font-medium text-green-700">Validation Passed</p>
          ) : (
            <p className="text-sm font-medium text-red-700">Validation Failed</p>
          )}

          {validationResult.errors.length > 0 && (
            <ul className="mt-2 space-y-1">
              {validationResult.errors.map((err, i) => (
                <li key={i} className="flex items-start gap-1.5 text-xs text-red-600">
                  <span className="mt-0.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-red-500" />
                  {err}
                </li>
              ))}
            </ul>
          )}

          {validationResult.warnings.length > 0 && (
            <ul className="mt-2 space-y-1">
              {validationResult.warnings.map((warn, i) => (
                <li key={i} className="flex items-start gap-1.5 text-xs text-yellow-600">
                  <span className="mt-0.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-yellow-500" />
                  {warn}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
