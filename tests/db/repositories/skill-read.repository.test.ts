/**
 * Standalone Dexie-specific test kept for backwards compatibility.
 * The contract tests in in-memory-parity.test.ts cover both backends.
 */
import 'fake-indexeddb/auto';
import { describe, beforeEach, afterEach } from 'vitest';
import { uniqueDbName } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillDefinitionRepository } from '@/lib/db/repositories/skill-definition.repository';
import { DexieSkillVersionRepository } from '@/lib/db/repositories/skill-version.repository';
import { DexieSkillInstanceRepository } from '@/lib/db/repositories/skill-instance.repository';
import { DexieSecretBindingRepository } from '@/lib/db/repositories/secret-binding.repository';
import { CompositeSkillReadRepository } from '@/lib/db/repositories/skill-read.repository';
import { skillReadRepositoryContract } from './contracts';

describe('CompositeSkillReadRepository (standalone Dexie)', () => {
  let db: AppDatabase;
  let definitionRepo: DexieSkillDefinitionRepository;
  let versionRepo: DexieSkillVersionRepository;
  let instanceRepo: DexieSkillInstanceRepository;
  let secretBindingRepo: DexieSecretBindingRepository;
  let readRepo: CompositeSkillReadRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    definitionRepo = new DexieSkillDefinitionRepository(db.skillDefinitions);
    versionRepo = new DexieSkillVersionRepository(db.skillVersions);
    instanceRepo = new DexieSkillInstanceRepository(db.skillInstances);
    secretBindingRepo = new DexieSecretBindingRepository(db.secretBindings);
    readRepo = new CompositeSkillReadRepository(definitionRepo, versionRepo, instanceRepo, secretBindingRepo);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  skillReadRepositoryContract(() => ({
    definitionRepo,
    versionRepo,
    instanceRepo,
    secretBindingRepo,
    readRepo,
    cleanup: async () => {
      db.close();
      await db.delete();
    },
  }));
});
