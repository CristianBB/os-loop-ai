/**
 * Backend-parity tests: the same contract assertions run against both the Dexie
 * and in-memory repository implementations, proving behavioral equivalence.
 *
 * Each contract is a reusable factory in tests/db/repositories/contracts/.
 * A future backend (e.g., SQLite for Tauri) can call the same factories
 * to prove it satisfies the same behavioral contracts.
 */
import 'fake-indexeddb/auto';
import { describe, beforeEach, afterEach } from 'vitest';
import { createTestDeps } from '../../skills/create-test-deps';
import type { TestDeps } from '../../skills/create-test-deps';
import {
  skillDefinitionRepositoryContract,
  skillVersionRepositoryContract,
  skillInstanceRepositoryContract,
  secretBindingRepositoryContract,
  skillNormalizationAuditRepositoryContract,
  skillReadRepositoryContract,
  transactionRunnerContract,
} from './contracts';

describe.each(['dexie', 'in-memory'] as const)('Repository parity [%s]', (backend) => {
  let deps: TestDeps;

  beforeEach(() => {
    deps = createTestDeps(backend);
  });

  afterEach(async () => {
    await deps.cleanup();
  });

  skillDefinitionRepositoryContract(() => ({
    repo: deps.definitionRepo,
    cleanup: deps.cleanup,
  }));

  skillVersionRepositoryContract(() => ({
    repo: deps.versionRepo,
    cleanup: deps.cleanup,
  }));

  skillInstanceRepositoryContract(() => ({
    repo: deps.instanceRepo,
    cleanup: deps.cleanup,
  }));

  secretBindingRepositoryContract(() => ({
    repo: deps.secretBindingRepo,
    cleanup: deps.cleanup,
  }));

  skillNormalizationAuditRepositoryContract(() => ({
    repo: deps.normalizationAuditRepo,
    cleanup: deps.cleanup,
  }));

  skillReadRepositoryContract(() => ({
    definitionRepo: deps.definitionRepo,
    versionRepo: deps.versionRepo,
    instanceRepo: deps.instanceRepo,
    secretBindingRepo: deps.secretBindingRepo,
    readRepo: deps.readRepo,
    cleanup: deps.cleanup,
  }));

  transactionRunnerContract(
    () => ({
      transactionRunner: deps.transactionRunner,
      definitionRepo: deps.definitionRepo,
      instanceRepo: deps.instanceRepo,
      cleanup: deps.cleanup,
    }),
    backend,
  );
});
