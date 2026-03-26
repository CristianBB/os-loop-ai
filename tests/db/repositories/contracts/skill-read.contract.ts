import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeId, ts, ts2 } from '../../db-test-helpers';
import { makeDef, makeVer, makeInst, makeBinding } from './entity-factories';
import type {
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  SecretBindingRepository,
  SkillReadRepository,
} from '@/lib/db/repositories/interfaces';

export interface SkillReadContractDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  secretBindingRepo: SecretBindingRepository;
  readRepo: SkillReadRepository;
  cleanup: () => Promise<void>;
}

export function skillReadRepositoryContract(
  setup: () => SkillReadContractDeps,
): void {
  describe('SkillReadRepository contract', () => {
    let deps: SkillReadContractDeps;

    beforeEach(() => {
      deps = setup();
    });

    afterEach(async () => {
      await deps.cleanup();
    });

    describe('listSkillFamilies', () => {
      it('returns enriched rows for non-archived definitions', async () => {
        const defId = makeId(1);
        const verId = makeId(10);
        const instId = makeId(20);

        await deps.definitionRepo.put(makeDef({ id: defId, slug: 'summarizer', latestVersionId: verId }));
        await deps.versionRepo.put(makeVer({ id: verId, skillDefinitionId: defId, version: '2.0.0' }));
        await deps.instanceRepo.put(makeInst({ id: instId, skillDefinitionId: defId, selectedVersionId: verId, instanceKey: 'sum-default', status: 'ready' }));

        const families = await deps.readRepo.listSkillFamilies('default');

        expect(families).toHaveLength(1);
        expect(families[0].slug).toBe('summarizer');
        expect(families[0].latestVersion).toBe('2.0.0');
        expect(families[0].instanceCount).toBe(1);
        expect(families[0].readyInstanceCount).toBe(1);
        expect(families[0].needsReconfigurationInstanceCount).toBe(0);
      });

      it('excludes archived definitions from the list', async () => {
        await deps.definitionRepo.bulkPut([
          makeDef({ id: makeId(1), slug: 'active-skill', lifecycleStatus: 'ready' }),
          makeDef({ id: makeId(2), slug: 'archived-skill', lifecycleStatus: 'archived', archivedAt: ts }),
        ]);

        const families = await deps.readRepo.listSkillFamilies('default');
        expect(families).toHaveLength(1);
        expect(families[0].slug).toBe('active-skill');
      });

      it('returns empty array when workspace has no definitions', async () => {
        const families = await deps.readRepo.listSkillFamilies('empty-workspace');
        expect(families).toHaveLength(0);
      });

      it('counts instances by status correctly', async () => {
        const defId = makeId(1);
        const verId = makeId(10);

        await deps.definitionRepo.put(makeDef({ id: defId, slug: 'multi-inst', latestVersionId: verId }));
        await deps.versionRepo.put(makeVer({ id: verId, skillDefinitionId: defId }));
        await deps.instanceRepo.bulkPut([
          makeInst({ id: makeId(20), skillDefinitionId: defId, selectedVersionId: verId, instanceKey: 'inst-1', status: 'ready' }),
          makeInst({ id: makeId(21), skillDefinitionId: defId, selectedVersionId: verId, instanceKey: 'inst-2', status: 'ready', isDefault: false }),
          makeInst({ id: makeId(22), skillDefinitionId: defId, selectedVersionId: verId, instanceKey: 'inst-3', status: 'needs_reconfiguration', isDefault: false }),
          makeInst({ id: makeId(23), skillDefinitionId: defId, selectedVersionId: verId, instanceKey: 'inst-4', status: 'disabled', isDefault: false }),
        ]);

        const families = await deps.readRepo.listSkillFamilies('default');
        expect(families[0].instanceCount).toBe(4);
        expect(families[0].readyInstanceCount).toBe(2);
        expect(families[0].needsReconfigurationInstanceCount).toBe(1);
      });

      it('scopes results to the given workspaceId', async () => {
        await deps.definitionRepo.bulkPut([
          makeDef({ id: makeId(1), slug: 'ws1-skill', workspaceId: 'ws-1' }),
          makeDef({ id: makeId(2), slug: 'ws2-skill', workspaceId: 'ws-2' }),
        ]);

        const families = await deps.readRepo.listSkillFamilies('ws-1');
        expect(families).toHaveLength(1);
        expect(families[0].slug).toBe('ws1-skill');
      });
    });

    describe('getSkillFamilyDetail', () => {
      it('returns null for a non-existent definition', async () => {
        const result = await deps.readRepo.getSkillFamilyDetail('default', makeId(999));
        expect(result).toBeNull();
      });

      it('returns null when definition belongs to a different workspace', async () => {
        const defId = makeId(1);
        await deps.definitionRepo.put(makeDef({ id: defId, slug: 'other-ws', workspaceId: 'ws-x' }));
        const result = await deps.readRepo.getSkillFamilyDetail('default', defId);
        expect(result).toBeNull();
      });

      it('returns composite view with family, versions, and instances', async () => {
        const defId = makeId(1);
        const verId = makeId(10);
        const instId = makeId(20);

        await deps.definitionRepo.put(makeDef({ id: defId, slug: 'email-mgr', latestVersionId: verId }));
        await deps.versionRepo.put(makeVer({ id: verId, skillDefinitionId: defId, version: '1.0.0' }));
        await deps.instanceRepo.put(makeInst({ id: instId, skillDefinitionId: defId, selectedVersionId: verId, instanceKey: 'email-default', status: 'ready' }));

        const detail = await deps.readRepo.getSkillFamilyDetail('default', defId);

        expect(detail).not.toBeNull();
        expect(detail!.family.slug).toBe('email-mgr');
        expect(detail!.family.latestVersion).toBe('1.0.0');
        expect(detail!.versions).toHaveLength(1);
        expect(detail!.versions[0].version).toBe('1.0.0');
        expect(detail!.instances).toHaveLength(1);
        expect(detail!.instances[0].instanceKey).toBe('email-default');
      });

      it('sorts versions by createdAt descending', async () => {
        const defId = makeId(1);
        const ver1Id = makeId(10);
        const ver2Id = makeId(11);

        await deps.definitionRepo.put(makeDef({ id: defId, slug: 'versioned', latestVersionId: ver2Id }));
        await deps.versionRepo.bulkPut([
          makeVer({ id: ver1Id, skillDefinitionId: defId, version: '1.0.0', createdAt: ts }),
          makeVer({ id: ver2Id, skillDefinitionId: defId, version: '2.0.0', createdAt: ts2 }),
        ]);

        const detail = await deps.readRepo.getSkillFamilyDetail('default', defId);
        expect(detail!.versions[0].version).toBe('2.0.0');
        expect(detail!.versions[1].version).toBe('1.0.0');
      });

      it('includes secretRequirementsByVersion for versions with requirements', async () => {
        const defId = makeId(1);
        const verId = makeId(10);

        const secretReqs = [
          {
            key: 'api-token',
            label: 'API Token',
            description: 'Required token',
            required: true,
            secretKind: 'token' as const,
            allowReuseAcrossInstances: false,
            metadata: {},
          },
        ];

        await deps.definitionRepo.put(makeDef({ id: defId, slug: 'secured-skill', latestVersionId: verId }));
        await deps.versionRepo.put(makeVer({ id: verId, skillDefinitionId: defId, secretRequirements: secretReqs }));

        const detail = await deps.readRepo.getSkillFamilyDetail('default', defId);
        expect(detail!.secretRequirementsByVersion[verId]).toHaveLength(1);
        expect(detail!.secretRequirementsByVersion[verId][0].key).toBe('api-token');
      });

      it('excludes versions from secretRequirementsByVersion when they have no requirements', async () => {
        const defId = makeId(1);
        const verId = makeId(10);

        await deps.definitionRepo.put(makeDef({ id: defId, slug: 'no-secrets', latestVersionId: verId }));
        await deps.versionRepo.put(makeVer({ id: verId, skillDefinitionId: defId, secretRequirements: [] }));

        const detail = await deps.readRepo.getSkillFamilyDetail('default', defId);
        expect(Object.keys(detail!.secretRequirementsByVersion)).toHaveLength(0);
      });

      it('computes missingSecretRequirementCount based on active bindings', async () => {
        const defId = makeId(1);
        const verId = makeId(10);
        const instId = makeId(20);

        const secretReqs = [
          {
            key: 'api-token',
            label: 'API Token',
            description: null,
            required: true,
            secretKind: 'token' as const,
            allowReuseAcrossInstances: false,
            metadata: {},
          },
          {
            key: 'webhook-secret',
            label: 'Webhook Secret',
            description: null,
            required: true,
            secretKind: 'token' as const,
            allowReuseAcrossInstances: false,
            metadata: {},
          },
        ];

        await deps.definitionRepo.put(makeDef({ id: defId, slug: 'needs-secrets', latestVersionId: verId }));
        await deps.versionRepo.put(makeVer({ id: verId, skillDefinitionId: defId, secretRequirements: secretReqs }));
        await deps.instanceRepo.put(makeInst({ id: instId, skillDefinitionId: defId, selectedVersionId: verId, instanceKey: 'secrets-inst' }));
        // Provide only one of two required bindings
        await deps.secretBindingRepo.put(makeBinding({ id: makeId(30), skillInstanceId: instId, requirementKey: 'api-token', status: 'active' }));

        const detail = await deps.readRepo.getSkillFamilyDetail('default', defId);
        expect(detail!.instances[0].missingSecretRequirementCount).toBe(1);
      });

      it('computes missingConfigRequirementCount based on configSchema required fields', async () => {
        const defId = makeId(1);
        const verId = makeId(10);
        const instId = makeId(20);

        const configSchema = {
          type: 'object',
          properties: {
            endpoint: { type: 'string' },
            timeout: { type: 'number' },
          },
          required: ['endpoint', 'timeout'],
        };

        await deps.definitionRepo.put(makeDef({ id: defId, slug: 'needs-config', latestVersionId: verId }));
        await deps.versionRepo.put(makeVer({ id: verId, skillDefinitionId: defId, configSchema }));
        // Instance has only one of two required config keys
        await deps.instanceRepo.put(
          makeInst({
            id: instId,
            skillDefinitionId: defId,
            selectedVersionId: verId,
            instanceKey: 'config-inst',
            configValues: { endpoint: 'https://api.example.com' },
          }),
        );

        const detail = await deps.readRepo.getSkillFamilyDetail('default', defId);
        expect(detail!.instances[0].missingConfigRequirementCount).toBe(1);
      });

      it('reports defaultInstanceId from the definition', async () => {
        const defId = makeId(1);
        const instId = makeId(20);
        const verId = makeId(10);

        await deps.definitionRepo.put(makeDef({ id: defId, slug: 'with-default', defaultInstanceId: instId, latestVersionId: verId }));
        await deps.versionRepo.put(makeVer({ id: verId, skillDefinitionId: defId }));
        await deps.instanceRepo.put(makeInst({ id: instId, skillDefinitionId: defId, selectedVersionId: verId, instanceKey: 'default-inst', isDefault: true }));

        const detail = await deps.readRepo.getSkillFamilyDetail('default', defId);
        expect(detail!.defaultInstanceId).toBe(instId);
        expect(detail!.family.defaultInstanceId).toBe(instId);
      });
    });
  });
}
