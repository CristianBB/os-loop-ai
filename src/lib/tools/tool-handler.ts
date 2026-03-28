import type { ToolManifest, UUIDv7 } from '@/types';

export interface ToolExecutionContext {
  readonly runId: UUIDv7;
  readonly executionId: UUIDv7;
  /** @deprecated Policy is now checked at the engine level before handler execution. */
  readonly policySet?: unknown;
  readonly predecessorRunId?: UUIDv7;
  readonly skillId?: string | null;
  readonly taskId?: string | null;
  readonly workspaceId?: UUIDv7 | null;
}

export interface ToolHandler {
  readonly manifest: ToolManifest;
  execute(args: Record<string, unknown>, context: ToolExecutionContext): Promise<unknown>;
}
