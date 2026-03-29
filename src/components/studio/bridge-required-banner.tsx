'use client';

import type { PhaseId } from '@/types/studio';

const BRIDGE_REQUIRED_PHASES: ReadonlySet<PhaseId> = new Set([
  'implementation-phase',
]);

interface BridgeRequiredBannerProps {
  currentPhase: PhaseId | null;
  bridgeConnected: boolean;
}

export function BridgeRequiredBanner({ currentPhase, bridgeConnected }: BridgeRequiredBannerProps) {
  if (!currentPhase || !BRIDGE_REQUIRED_PHASES.has(currentPhase) || bridgeConnected) {
    return null;
  }

  return (
    <div
      data-testid="bridge-required-banner"
      className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950"
    >
      <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
        Bridge Required for Code Execution
      </p>
      <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
        Code execution in the Implementation phase requires the OS Loop Bridge. Connect the bridge to enable
        repository setup and Claude Code execution. Without the bridge, this phase will produce planning-only artifacts.
      </p>
    </div>
  );
}
