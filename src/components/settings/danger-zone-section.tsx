'use client';

import { useState } from 'react';
import { useOnboardingStore } from '@/stores/onboarding-store-context';
import { Button } from '@/components/ui/button';

export function DangerZoneSection() {
  const resetAll = useOnboardingStore((s) => s.resetAll);
  const [confirming, setConfirming] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState('');

  const handleReset = async () => {
    setResetting(true);
    setResetError(null);
    try {
      await resetAll();
      window.location.reload();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Reset failed. Please try again.';
      setResetError(message);
      setResetting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-foreground">Danger Zone</h3>
        <p className="text-sm text-muted-foreground mt-1">
          Irreversible actions that affect all your local data.
        </p>
      </div>

      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 space-y-4">
        <div>
          <h4 className="font-medium text-foreground">Reset All Local Data</h4>
          <p className="text-sm text-muted-foreground mt-1">
            Delete all local data including agent documents, conversations, memories, skills, vault secrets, scheduler tasks, and provider configuration. The app will return to the first-run setup.
          </p>
        </div>

        {!confirming ? (
          <Button
            variant="destructive"
            onClick={() => {
              setResetError(null);
              setConfirmText('');
              setConfirming(true);
            }}
            data-testid="reset-button"
          >
            Reset All Local Data
          </Button>
        ) : (
          <div className="space-y-3 motion-safe:animate-[fade-in-up_200ms_ease-out]">
            <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              This will permanently erase all local data — conversations, memories, skills, vault secrets, and agent configuration. This cannot be undone.
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-reset-input" className="text-xs font-medium text-muted-foreground">
                Type <strong className="text-foreground">DELETE</strong> to confirm
              </label>
              <input
                id="confirm-reset-input"
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-destructive/40"
                autoComplete="off"
                data-testid="confirm-reset-input"
              />
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setConfirming(false);
                  setResetError(null);
                  setConfirmText('');
                }}
                disabled={resetting}
                data-testid="cancel-reset-button"
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleReset}
                disabled={resetting || confirmText !== 'DELETE'}
                className="focus-visible:ring-destructive"
                data-testid="confirm-reset-button"
              >
                {resetting ? 'Resetting...' : 'Yes, delete everything'}
              </Button>
            </div>

            {resetError && (
              <div
                className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
                data-testid="reset-error"
                role="alert"
              >
                {resetError}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
