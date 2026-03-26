'use client';

import { useBridgeStore } from '@/stores/bridge-store-context';
import type { BridgeRecommendation } from '@/lib/bridge/recommendation/bridge-recommendation';
import { cn } from '@/lib/ui/cn';

interface BridgeCtaProps {
  readonly recommendation: BridgeRecommendation;
  readonly onDismiss?: () => void;
}

export function BridgeCta({ recommendation, onDismiss }: BridgeCtaProps) {
  const bridgeStatus = useBridgeStore((s) => s.bridgeStatus);
  const downloadUrl = useBridgeStore((s) => s.downloadUrl);
  const launchBridge = useBridgeStore((s) => s.launchBridge);
  const scan = useBridgeStore((s) => s.scan);

  if (recommendation.level === 'optional') return null;

  const isRequired = recommendation.level === 'required';
  const isConnected = bridgeStatus === 'available';

  return (
    <div
      className={cn(
        'rounded-lg border p-4 space-y-3',
        isRequired
          ? 'border-red-300 bg-red-50 text-red-900'
          : 'border-yellow-300 bg-yellow-50 text-yellow-900',
      )}
    >
      <p className="text-sm font-medium">{recommendation.reason}</p>

      {isConnected ? (
        <p className="text-sm font-medium text-green-700">Bridge is connected.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {bridgeStatus === 'outdated' ? (
            <>
              <p className="text-sm font-medium w-full">Update Bridge to continue.</p>
              {downloadUrl && (
                <button
                  type="button"
                  className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background hover:opacity-90"
                  onClick={() => window.open(downloadUrl, '_blank')}
                >
                  Download Bridge
                </button>
              )}
            </>
          ) : bridgeStatus === 'not_installed' ? (
            <>
              {downloadUrl && (
                <button
                  type="button"
                  className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background hover:opacity-90"
                  onClick={() => window.open(downloadUrl, '_blank')}
                >
                  Download Bridge
                </button>
              )}
              <button
                type="button"
                className="rounded-md border border-current px-3 py-1.5 text-sm font-medium hover:opacity-80"
                onClick={() => scan()}
              >
                Retry Detection
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background hover:opacity-90"
                onClick={() => {
                  if (downloadUrl) window.open(downloadUrl, '_blank');
                }}
              >
                Set Up Bridge
              </button>
              <button
                type="button"
                className="rounded-md border border-current px-3 py-1.5 text-sm font-medium hover:opacity-80"
                onClick={() => launchBridge()}
              >
                Open Bridge
              </button>
              <button
                type="button"
                className="rounded-md border border-current px-3 py-1.5 text-sm font-medium hover:opacity-80"
                onClick={() => scan()}
              >
                Retry Detection
              </button>
            </>
          )}

          {!isRequired && onDismiss && (
            <button
              type="button"
              className="rounded-md border border-current px-3 py-1.5 text-sm font-medium hover:opacity-80"
              onClick={onDismiss}
            >
              Dismiss
            </button>
          )}
        </div>
      )}
    </div>
  );
}
