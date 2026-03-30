import type { UUIDv7 } from '@/types';
import type {
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  SecretBindingRepository,
  SkillReadRepository,
} from './interfaces';
import type {
  SkillFamilyListItem,
  SkillFamilyDetailView,
  SkillVersionListItem,
  SkillInstanceListItem,
} from '@/types/skill-read-models';
import type { SkillInstance } from '@/types/skill-instance';
import type { SkillVersion } from '@/types/skill-version';
import type { SecretRequirementDefinition } from '@/types/secret-binding';

export class CompositeSkillReadRepository implements SkillReadRepository {
  constructor(
    private readonly definitionRepo: SkillDefinitionRepository,
    private readonly versionRepo: SkillVersionRepository,
    private readonly instanceRepo: SkillInstanceRepository,
    private readonly secretBindingRepo: SecretBindingRepository,
  ) {}

  async listSkillFamilies(workspaceId: string): Promise<SkillFamilyListItem[]> {
    const defs = await this.definitionRepo.listByWorkspace(workspaceId);
    const nonArchived = defs.filter((d) => d.lifecycleStatus !== 'archived');
    const results: SkillFamilyListItem[] = [];

    for (const def of nonArchived) {
      const instances = await this.instanceRepo.getByDefinitionId(def.id);

      let latestVersion: string | null = null;
      let latestVer: SkillVersion | undefined;
      if (def.latestVersionId) {
        latestVer = await this.versionRepo.get(def.latestVersionId);
        latestVersion = latestVer?.version ?? null;
      }

      const hasViews = (latestVer?.manifest?.views?.length ?? 0) > 0
        && latestVer?.uiModuleSource != null;

      results.push({
        skillDefinitionId: def.id,
        slug: def.slug,
        displayName: def.displayName,
        description: def.description,
        sourceType: def.sourceType,
        lifecycleStatus: def.lifecycleStatus,
        latestVersion,
        instanceCount: instances.length,
        readyInstanceCount: instances.filter((i) => i.status === 'ready').length,
        needsReconfigurationInstanceCount: instances.filter((i) => i.status === 'needs_reconfiguration').length,
        defaultInstanceId: def.defaultInstanceId,
        updatedAt: def.updatedAt,
        workspaceSupport: latestVer?.manifest?.workspaceSupport ?? 'none',
        hasViews,
        bridgeRequirement: latestVer?.manifest?.bridgeRequirement ?? 'never',
      });
    }

    return results;
  }

  async getSkillFamilyDetail(
    workspaceId: string,
    definitionId: UUIDv7,
  ): Promise<SkillFamilyDetailView | null> {
    const def = await this.definitionRepo.get(definitionId);
    if (!def || def.workspaceId !== workspaceId) return null;

    const instances = await this.instanceRepo.getByDefinitionId(def.id);
    const versions = await this.versionRepo.getByDefinitionId(def.id);
    const versionMap = new Map(versions.map((v) => [v.id, v]));

    let latestVersion: string | null = null;
    if (def.latestVersionId) {
      const ver = versionMap.get(def.latestVersionId);
      latestVersion = ver?.version ?? null;
    }

    const latestVer = def.latestVersionId ? versionMap.get(def.latestVersionId) : undefined;
    const hasViews = (latestVer?.manifest?.views?.length ?? 0) > 0
      && latestVer?.uiModuleSource != null;

    const family: SkillFamilyListItem = {
      skillDefinitionId: def.id,
      slug: def.slug,
      displayName: def.displayName,
      description: def.description,
      sourceType: def.sourceType,
      lifecycleStatus: def.lifecycleStatus,
      latestVersion,
      instanceCount: instances.length,
      readyInstanceCount: instances.filter((i) => i.status === 'ready').length,
      needsReconfigurationInstanceCount: instances.filter((i) => i.status === 'needs_reconfiguration').length,
      defaultInstanceId: def.defaultInstanceId,
      updatedAt: def.updatedAt,
      workspaceSupport: latestVer?.manifest?.workspaceSupport ?? 'none',
      hasViews,
      bridgeRequirement: latestVer?.manifest?.bridgeRequirement ?? 'never',
    };

    const versionItems = this.buildVersionListItems(versions);
    const instanceItems = await this.buildInstanceListItems(instances, versionMap);

    const secretRequirementsByVersion: Record<string, SecretRequirementDefinition[]> = {};
    for (const ver of versions) {
      if (ver.secretRequirements.length > 0) {
        secretRequirementsByVersion[ver.id] = ver.secretRequirements;
      }
    }

    return {
      family,
      versions: versionItems,
      instances: instanceItems,
      secretRequirementsByVersion,
      defaultInstanceId: def.defaultInstanceId,
    };
  }

  private buildVersionListItems(versions: SkillVersion[]): SkillVersionListItem[] {
    return versions
      .map((v) => ({
        skillVersionId: v.id,
        version: v.version,
        status: v.status,
        changelog: v.changelog,
        createdAt: v.createdAt,
        createdBy: v.createdBy,
        compatibilityHash: v.compatibilityHash,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private async buildInstanceListItems(
    instances: SkillInstance[],
    versionMap: Map<string, SkillVersion>,
  ): Promise<SkillInstanceListItem[]> {
    const results: SkillInstanceListItem[] = [];

    for (const inst of instances) {
      const ver = versionMap.get(inst.selectedVersionId);
      const selectedVersion = ver?.version ?? 'unknown';

      const missingSecretRequirementCount = ver
        ? await this.computeMissingSecretCount(inst.id, ver.secretRequirements)
        : 0;

      const missingConfigRequirementCount = ver
        ? this.computeMissingConfigCount(ver.configSchema, inst.configValues)
        : 0;

      results.push({
        skillInstanceId: inst.id,
        instanceKey: inst.instanceKey,
        displayName: inst.displayName,
        purpose: inst.purpose,
        selectedVersion,
        status: inst.status,
        isDefault: inst.isDefault,
        missingSecretRequirementCount,
        missingConfigRequirementCount,
        updatedAt: inst.updatedAt,
        lastUsedAt: inst.lastUsedAt,
      });
    }

    return results;
  }

  private async computeMissingSecretCount(
    instanceId: UUIDv7,
    secretRequirements: SecretRequirementDefinition[],
  ): Promise<number> {
    if (secretRequirements.length === 0) return 0;

    const bindings = await this.secretBindingRepo.getByInstanceId(instanceId);
    const boundKeys = new Set(
      bindings.filter((b) => b.status === 'active').map((b) => b.requirementKey),
    );

    let count = 0;
    for (const req of secretRequirements) {
      if (req.required && !boundKeys.has(req.key)) {
        count++;
      }
    }
    return count;
  }

  private computeMissingConfigCount(
    configSchema: Record<string, unknown> | null,
    configValues: Record<string, unknown>,
  ): number {
    if (!configSchema) return 0;
    const required = (configSchema as { required?: string[] }).required ?? [];
    let count = 0;
    for (const key of required) {
      const value = configValues[key];
      if (value === undefined || value === null || value === '') {
        count++;
      }
    }
    return count;
  }
}
