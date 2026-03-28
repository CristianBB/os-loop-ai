/**
 * Global execution secret tracker singleton.
 *
 * Shared across tool handlers and the bridge event relay so that:
 * - system-execute-command registers secrets when interpolating
 * - system-get-command-run redacts stdout/stderr before returning to the LLM
 * - bridge-event-relay redacts streaming stdout/stderr chunks before they reach the UI
 */

import { createExecutionSecretTracker } from './execution-secret-tracker';
import type { ExecutionSecretTracker } from './execution-secret-tracker';

let instance: ExecutionSecretTracker | null = null;

export function getGlobalExecutionSecretTracker(): ExecutionSecretTracker {
  if (!instance) {
    instance = createExecutionSecretTracker();
  }
  return instance;
}
