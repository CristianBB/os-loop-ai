import type { BootStep, BootContext, BootResult, BootStepResult } from '../types';

export async function runBoot(steps: BootStep[], context: BootContext): Promise<BootResult> {
  const totalStart = performance.now();
  const sorted = [...steps].sort((a, b) => a.order - b.order);
  const stepResults: BootStepResult[] = [];

  for (const step of sorted) {
    const stepStart = performance.now();
    try {
      await step.execute(context);
      stepResults.push({
        stepName: step.name,
        status: 'completed',
        durationMs: performance.now() - stepStart,
      });
    } catch (err) {
      stepResults.push({
        stepName: step.name,
        status: 'failed',
        error: err instanceof Error ? err.message : String(err),
        durationMs: performance.now() - stepStart,
      });
    }
  }

  const completedCount = stepResults.filter((s) => s.status === 'completed').length;
  let status: BootResult['status'];
  if (stepResults.length === 0 || completedCount === stepResults.length) {
    status = 'completed';
  } else if (completedCount === 0) {
    status = 'failed';
  } else {
    status = 'partial';
  }

  return {
    status,
    steps: stepResults,
    totalDurationMs: performance.now() - totalStart,
  };
}
