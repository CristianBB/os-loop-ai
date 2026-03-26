/**
 * Transaction runner tests using skill domain entities.
 * The contract tests in in-memory-parity.test.ts cover both backends.
 * This file runs the contract directly against Dexie for standalone validation.
 */
import 'fake-indexeddb/auto';
import { describe, beforeEach, afterEach } from 'vitest';
import { uniqueDbName } from './db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieTransactionRunner } from '@/lib/db/transaction-runner';
import { DexieSkillDefinitionRepository } from '@/lib/db/repositories/skill-definition.repository';
import { DexieSkillInstanceRepository } from '@/lib/db/repositories/skill-instance.repository';
import { transactionRunnerContract } from './repositories/contracts';

describe('DexieTransactionRunner (standalone)', () => {
  let db: AppDatabase;
  let transactionRunner: DexieTransactionRunner;
  let definitionRepo: DexieSkillDefinitionRepository;
  let instanceRepo: DexieSkillInstanceRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    transactionRunner = new DexieTransactionRunner(db);
    definitionRepo = new DexieSkillDefinitionRepository(db.skillDefinitions);
    instanceRepo = new DexieSkillInstanceRepository(db.skillInstances);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  transactionRunnerContract(
    () => ({
      transactionRunner,
      definitionRepo,
      instanceRepo,
      cleanup: async () => {
        db.close();
        await db.delete();
      },
    }),
    'dexie',
  );
});
