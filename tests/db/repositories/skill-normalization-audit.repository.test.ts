/**
 * Standalone Dexie-specific test kept for backwards compatibility.
 * The contract tests in in-memory-parity.test.ts cover both backends.
 */
import 'fake-indexeddb/auto';
import { describe, beforeEach, afterEach } from 'vitest';
import { uniqueDbName } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillNormalizationAuditRepository } from '@/lib/db/repositories/skill-normalization-audit.repository';
import { skillNormalizationAuditRepositoryContract } from './contracts';

describe('DexieSkillNormalizationAuditRepository (standalone)', () => {
  let db: AppDatabase;
  let repo: DexieSkillNormalizationAuditRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSkillNormalizationAuditRepository(db.skillNormalizationAudits);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  skillNormalizationAuditRepositoryContract(() => ({
    repo,
    cleanup: async () => {
      db.close();
      await db.delete();
    },
  }));
});
