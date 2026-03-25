import type { ToolManifest, UUIDv7, PolicySet } from '@/types';

export interface ToolExecutionContext {
  readonly runId: UUIDv7;
  readonly executionId: UUIDv7;
  readonly policySet: PolicySet | null;
  readonly predecessorRunId?: UUIDv7;
}

export interface ToolHandler {
  readonly manifest: ToolManifest;
  execute(args: Record<string, unknown>, context: ToolExecutionContext): Promise<unknown>;
}
