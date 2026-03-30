import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeId } from '../../db-test-helpers';
import { makeDef, makeInst } from './entity-factories';
import type { SkillDefinitionRepository, SkillInstanceRepository } from '@/lib/db/repositories/interfaces';
import type { TransactionRunner } from '@/lib/db/transaction-runner';

export interface TransactionRunnerContractDeps {
  transactionRunner: TransactionRunner;
  definitionRepo: SkillDefinitionRepository;
  instanceRepo: SkillInstanceRepository;
  cleanup: () => Promise<void>;
}

export function transactionRunnerContract(
  setup: () => TransactionRunnerContractDeps,
  backendName: string,
): void {
  describe('TransactionRunner contract', () => {
    let deps: TransactionRunnerContractDeps;

    beforeEach(() => {
      deps = setup();
    });

    afterEach(async () => {
      await deps.cleanup();
    });

    it('commits writes on success', async () => {
      const def = makeDef({ id: makeId(1), slug: 'tx-test' });

      await deps.transactionRunner.run(['skillDefinitions'], 'rw', async () => {
        await deps.definitionRepo.put(def);
      });

      const result = await deps.definitionRepo.get(def.id);
      expect(result).toBeDefined();
      expect(result!.slug).toBe('tx-test');
    });

    it('reads see writes within transaction', async () => {
      const def = makeDef({ id: makeId(1), slug: 'readable' });
      let readInsideTx: Awaited<ReturnType<typeof deps.definitionRepo.get>>;

      await deps.transactionRunner.run(['skillDefinitions'], 'rw', async () => {
        await deps.definitionRepo.put(def);
        readInsideTx = await deps.definitionRepo.get(def.id);
      });

      expect(readInsideTx!).toBeDefined();
      expect(readInsideTx!.slug).toBe('readable');
    });

    it.skipIf(backendName !== 'dexie')('rolls back all writes on error', async () => {
      const def1 = makeDef({ id: makeId(1), slug: 'before-error' });
      const def2 = makeDef({ id: makeId(2), slug: 'after-error' });

      // Pre-populate one definition outside the transaction
      await deps.definitionRepo.put(makeDef({ id: makeId(10), slug: 'pre-existing' }));

      await expect(
        deps.transactionRunner.run(['skillDefinitions'], 'rw', async () => {
          await deps.definitionRepo.put(def1);
          await deps.definitionRepo.put(def2);
          throw new Error('intentional rollback');
        }),
      ).rejects.toThrow('intentional rollback');

      // Writes inside the failed transaction should be rolled back
      expect(await deps.definitionRepo.get(def1.id)).toBeUndefined();
      expect(await deps.definitionRepo.get(def2.id)).toBeUndefined();
      // Pre-existing data should be preserved
      expect(await deps.definitionRepo.get(makeId(10))).toBeDefined();
    });

    it('happy-path atomic default switching: exactly one default remains', async () => {
      const defId = makeId(100);
      await deps.instanceRepo.bulkPut([
        makeInst({ id: makeId(1), skillDefinitionId: defId, instanceKey: 'inst-1', isDefault: true }),
        makeInst({ id: makeId(2), skillDefinitionId: defId, instanceKey: 'inst-2', isDefault: false }),
      ]);

      await deps.transactionRunner.run(['skillInstances'], 'rw', async () => {
        await deps.instanceRepo.unsetDefaultForSkillDefinition('default', defId);
        const target = await deps.instanceRepo.get(makeId(2));
        await deps.instanceRepo.put({ ...target!, isDefault: true, updatedAt: new Date().toISOString() as (typeof target)['updatedAt'] });
      });

      const inst1 = await deps.instanceRepo.get(makeId(1));
      const inst2 = await deps.instanceRepo.get(makeId(2));
      expect(inst1!.isDefault).toBe(false);
      expect(inst2!.isDefault).toBe(true);
    });

    it.skipIf(backendName !== 'dexie')('atomic default switching: rollback preserves original defaults', async () => {
      const defId = makeId(100);
      await deps.instanceRepo.bulkPut([
        makeInst({ id: makeId(1), skillDefinitionId: defId, instanceKey: 'inst-1', isDefault: true }),
        makeInst({ id: makeId(2), skillDefinitionId: defId, instanceKey: 'inst-2', isDefault: false }),
      ]);

      await expect(
        deps.transactionRunner.run(['skillInstances'], 'rw', async () => {
          await deps.instanceRepo.unsetDefaultForSkillDefinition('default', defId);
          throw new Error('intentional rollback');
        }),
      ).rejects.toThrow('intentional rollback');

      // Original defaults should be preserved after rollback
      const inst1 = await deps.instanceRepo.get(makeId(1));
      const inst2 = await deps.instanceRepo.get(makeId(2));
      expect(inst1!.isDefault).toBe(true);
      expect(inst2!.isDefault).toBe(false);
    });

    it.skipIf(backendName !== 'dexie')('normalization: rollback leaves no half-written state', async () => {
      const def1 = makeDef({ id: makeId(1), slug: 'dup-a', lifecycleStatus: 'ready' });
      const def2 = makeDef({ id: makeId(2), slug: 'dup-b', lifecycleStatus: 'ready' });
      await deps.definitionRepo.bulkPut([def1, def2]);

      await expect(
        deps.transactionRunner.run(['skillDefinitions'], 'rw', async () => {
          // Archive one definition as part of normalization
          await deps.definitionRepo.archive('default', def2.id, '2025-06-01T00:00:00.000Z' as typeof def2.updatedAt);
          // Update the canonical definition
          await deps.definitionRepo.put({ ...def1, latestVersionId: makeId(999), updatedAt: '2025-06-01T00:00:00.000Z' as typeof def1.updatedAt });
          throw new Error('intentional rollback');
        }),
      ).rejects.toThrow('intentional rollback');

      // Both definitions should remain unchanged
      const result1 = await deps.definitionRepo.get(def1.id);
      const result2 = await deps.definitionRepo.get(def2.id);
      expect(result1!.latestVersionId).toBeNull();
      expect(result1!.lifecycleStatus).toBe('ready');
      expect(result2!.lifecycleStatus).toBe('ready');
      expect(result2!.archivedAt).toBeNull();
    });
  });
}
