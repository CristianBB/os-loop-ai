import 'fake-indexeddb/auto';
import type { UUIDv7, IsoDateString } from '@/types';
import type {
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  SecretBindingRepository,
  SkillNormalizationAuditRepository,
  SkillReadRepository,
} from '@/lib/db/repositories/interfaces';
import type { TransactionRunner } from '@/lib/db/transaction-runner';
import { NoOpTransactionRunner } from '@/lib/db/transaction-runner';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillDefinitionRepository } from '@/lib/db/repositories/skill-definition.repository';
import { DexieSkillVersionRepository } from '@/lib/db/repositories/skill-version.repository';
import { DexieSkillInstanceRepository } from '@/lib/db/repositories/skill-instance.repository';
import { DexieSecretBindingRepository } from '@/lib/db/repositories/secret-binding.repository';
import { DexieSkillNormalizationAuditRepository } from '@/lib/db/repositories/skill-normalization-audit.repository';
import { DexieTransactionRunner } from '@/lib/db/transaction-runner';
import {
  InMemorySkillDefinitionRepository,
  InMemorySkillVersionRepository,
  InMemorySkillInstanceRepository,
  InMemorySecretBindingRepository,
  InMemorySkillNormalizationAuditRepository,
} from '@/lib/db/repositories/in-memory';
import { CompositeSkillReadRepository } from '@/lib/db/repositories/skill-read.repository';

export interface TestDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  secretBindingRepo: SecretBindingRepository;
  normalizationAuditRepo: SkillNormalizationAuditRepository;
  readRepo: SkillReadRepository;
  transactionRunner: TransactionRunner;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  cleanup: () => Promise<void>;
}

let dbCounter = 0;

export function createTestDeps(backend: 'dexie' | 'in-memory'): TestDeps {
  let counter = 0;
  const idGen = (): UUIDv7 => `test-${++counter}` as UUIDv7;
  const tsGen = (): IsoDateString => new Date().toISOString() as IsoDateString;

  if (backend === 'in-memory') {
    const definitionRepo = new InMemorySkillDefinitionRepository();
    const versionRepo = new InMemorySkillVersionRepository();
    const instanceRepo = new InMemorySkillInstanceRepository();
    const secretBindingRepo = new InMemorySecretBindingRepository();
    return {
      definitionRepo,
      versionRepo,
      instanceRepo,
      secretBindingRepo,
      normalizationAuditRepo: new InMemorySkillNormalizationAuditRepository(),
      readRepo: new CompositeSkillReadRepository(definitionRepo, versionRepo, instanceRepo, secretBindingRepo),
      transactionRunner: new NoOpTransactionRunner(),
      idGen,
      tsGen,
      cleanup: async () => {},
    };
  }

  const db = new AppDatabase(`test-deps-${Date.now()}-${++dbCounter}`);
  const definitionRepo = new DexieSkillDefinitionRepository(db.skillDefinitions);
  const versionRepo = new DexieSkillVersionRepository(db.skillVersions);
  const instanceRepo = new DexieSkillInstanceRepository(db.skillInstances);
  const secretBindingRepo = new DexieSecretBindingRepository(db.secretBindings);
  return {
    definitionRepo,
    versionRepo,
    instanceRepo,
    secretBindingRepo,
    normalizationAuditRepo: new DexieSkillNormalizationAuditRepository(db.skillNormalizationAudits),
    readRepo: new CompositeSkillReadRepository(definitionRepo, versionRepo, instanceRepo, secretBindingRepo),
    transactionRunner: new DexieTransactionRunner(db),
    idGen,
    tsGen,
    cleanup: async () => {
      db.close();
    },
  };
}
