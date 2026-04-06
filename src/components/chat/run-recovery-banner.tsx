'use client';

import { useChatStore } from '@/stores/chat-store-context';
import { useRunRuntimeManager } from '@/stores/run-runtime-manager-context';

export function RunRecoveryBanner() {
  const interruptedRunInfo = useChatStore((s) => s.interruptedRunInfo);
  const activeSessionId = useChatStore((s) => s.activeSessionId);
  const dismissInterruptedRun = useChatStore((s) => s.dismissInterruptedRun);
  const manager = useRunRuntimeManager();

  if (!interruptedRunInfo) return null;
  if (interruptedRunInfo.sessionId !== activeSessionId) return null;

  const { classification, toolCallsExecuted, lastUserMessagePreview } = interruptedRunInfo;

  function handleResume() {
    if (!interruptedRunInfo || classification.kind !== 'resumable') return;
    dismissInterruptedRun();
    void manager.resumeRun(
      interruptedRunInfo.sessionId,
      interruptedRunInfo.runId,
      classification.checkpointId,
    ).catch(() => {});
  }

  function handleRetry() {
    if (!interruptedRunInfo || classification.kind !== 'retryable') return;
    dismissInterruptedRun();
    void manager.retryRun(
      interruptedRunInfo.sessionId,
      interruptedRunInfo.runId,
      classification.lastUserMessageText,
    ).catch(() => {});
  }

  function handleDismiss() {
    dismissInterruptedRun();
  }

  return (
    <div
      role="alert"
      className="mx-4 mb-2 flex items-center justify-between gap-3 rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300"
    >
      <div className="min-w-0">
        {classification.kind === 'resumable' && (
          <span>
            A previous run was interrupted after {toolCallsExecuted} tool call{toolCallsExecuted !== 1 ? 's' : ''}.
            A checkpoint is available for recovery.
          </span>
        )}
        {classification.kind === 'retryable' && (
          <span>
            A previous run was interrupted.
            {lastUserMessagePreview && (
              <> Your last message: &ldquo;{lastUserMessagePreview.length > 80 ? lastUserMessagePreview.slice(0, 80) + '…' : lastUserMessagePreview}&rdquo;</>
            )}
          </span>
        )}
        {classification.kind === 'blocked_on_approval' && (
          <span>A run is waiting for your approval decision.</span>
        )}
        {classification.kind === 'unrecoverable' && (
          <span>A previous run was interrupted and cannot be recovered. {classification.reason}</span>
        )}
      </div>
      <div className="flex gap-2 shrink-0">
        {classification.kind === 'resumable' && (
          <>
            <button
              type="button"
              onClick={handleResume}
              className="rounded-md bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-700 transition-colors"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-md border border-amber-600/50 px-3 py-1 text-xs font-medium text-amber-700 hover:bg-amber-500/20 dark:border-amber-400/50 dark:text-amber-300 transition-colors"
            >
              Dismiss
            </button>
          </>
        )}
        {classification.kind === 'retryable' && (
          <>
            <button
              type="button"
              onClick={handleRetry}
              className="rounded-md bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-700 transition-colors"
            >
              Retry from last message
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-md border border-amber-600/50 px-3 py-1 text-xs font-medium text-amber-700 hover:bg-amber-500/20 dark:border-amber-400/50 dark:text-amber-300 transition-colors"
            >
              Dismiss
            </button>
          </>
        )}
        {classification.kind === 'blocked_on_approval' && (
          <button
            type="button"
            onClick={handleDismiss}
            className="rounded-md border border-amber-600/50 px-3 py-1 text-xs font-medium text-amber-700 hover:bg-amber-500/20 dark:border-amber-400/50 dark:text-amber-300 transition-colors"
          >
            Dismiss
          </button>
        )}
        {classification.kind === 'unrecoverable' && (
          <button
            type="button"
            onClick={handleDismiss}
            className="rounded-md border border-amber-600/50 px-3 py-1 text-xs font-medium text-amber-700 hover:bg-amber-500/20 dark:border-amber-400/50 dark:text-amber-300 transition-colors"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
