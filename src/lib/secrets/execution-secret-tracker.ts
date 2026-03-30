/**
 * Execution secret tracker — maps runId to the set of secrets used during
 * command interpolation, so that output redaction can replace secret values
 * back to placeholders before they reach the LLM.
 *
 * Shared singleton across execute handler, get-run handler, and event relay.
 */

import { createRedactionContext } from './secret-redaction-service';
import type { RedactionContext } from './secret-redaction-service';

export interface ExecutionSecretTracker {
  registerSecrets(runId: string, secrets: ReadonlyMap<string, string>): void;
  getRedactionContext(runId: string): RedactionContext | null;
  cleanup(runId: string): void;
  getAllActiveSecrets(): RedactionContext;
}

export function createExecutionSecretTracker(): ExecutionSecretTracker {
  const store = new Map<string, Map<string, string>>();

  return {
    registerSecrets(runId, secrets) {
      const existing = store.get(runId);
      if (existing) {
        for (const [id, value] of secrets) {
          existing.set(id, value);
        }
      } else {
        store.set(runId, new Map(secrets));
      }
    },

    getRedactionContext(runId) {
      const secrets = store.get(runId);
      if (!secrets) return null;
      return createRedactionContext(secrets);
    },

    cleanup(runId) {
      store.delete(runId);
    },

    getAllActiveSecrets() {
      const merged = new Map<string, string>();
      for (const secrets of store.values()) {
        for (const [id, value] of secrets) {
          merged.set(id, value);
        }
      }
      return createRedactionContext(merged);
    },
  };
}
