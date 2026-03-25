'use client';

import { useState } from 'react';
import { useSkillStore, useSkillStoreApi } from '@/stores/skill-store-context';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/ui/cn';

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  completed: { label: 'Completed', className: 'bg-green-100 text-green-700' },
  failed: { label: 'Failed', className: 'bg-red-100 text-red-700' },
  timeout: { label: 'Timeout', className: 'bg-yellow-100 text-yellow-700' },
};

export function ExecutionPanel() {
  const activeSkillId = useSkillStore((s) => s.activeSkillId);
  const executionResult = useSkillStore((s) => s.executionResult);
  const executionLoading = useSkillStore((s) => s.executionLoading);
  const storeApi = useSkillStoreApi();
  const [argsText, setArgsText] = useState('{}');

  if (!activeSkillId) return null;

  async function handleRun() {
    let args: Record<string, unknown> = {};
    try {
      args = JSON.parse(argsText);
    } catch {
      return;
    }
    await storeApi.getState().executeDraft(activeSkillId!, args);
  }

  const statusConfig = executionResult ? STATUS_BADGE[executionResult.status] : null;

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="exec-args" className="block text-xs font-medium">Arguments</label>
        <textarea
          id="exec-args"
          value={argsText}
          onChange={(e) => setArgsText(e.target.value)}
          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
          rows={3}
        />
      </div>

      <Button variant="outline" size="sm" onClick={handleRun} disabled={executionLoading}>
        {executionLoading ? 'Running...' : 'Test Run'}
      </Button>

      {executionResult && (
        <div className="rounded-lg border p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', statusConfig?.className)}>
              {statusConfig?.label}
            </span>
            <span className="text-xs text-muted-foreground">
              {executionResult.totalDuration.toFixed(1)}ms
            </span>
          </div>

          {executionResult.error && (
            <p className="text-xs text-red-600">{executionResult.error}</p>
          )}

          <div className="space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">LLM calls</span>
              <span className="font-mono">{executionResult.llmCallCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Tool calls</span>
              <span className="font-mono">{executionResult.toolCallCount}</span>
            </div>
          </div>

          {executionResult.result !== null && executionResult.result !== undefined && (
            <div>
              <span className="text-xs font-medium text-muted-foreground">Result</span>
              <pre className="mt-1 max-h-40 overflow-auto rounded border bg-muted/50 p-2 font-mono text-xs">
                {typeof executionResult.result === 'string'
                  ? executionResult.result
                  : JSON.stringify(executionResult.result, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
