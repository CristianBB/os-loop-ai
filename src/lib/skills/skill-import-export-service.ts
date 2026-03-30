import type {
  SkillPackage,
  SkillExportPackage,
  SkillDistributionMeta,
  SkillManifest,
  UUIDv7,
  IsoDateString,
} from '@/types';
import { assertFullManifest } from '@/types';
import type { SkillPackageRepository, SkillDefinitionRepository, SkillVersionRepository } from '@/lib/db/repositories/interfaces';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';

export interface SkillImportExportDeps {
  packageRepo: SkillPackageRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface NewSkillImportExportDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

function computeChecksum(data: string): string {
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = ((hash << 5) - hash + char) | 0;
  }
  return Math.abs(hash).toString(16).padStart(8, '0');
}

export async function exportSkill(
  deps: SkillImportExportDeps,
  skillId: UUIDv7,
): Promise<SkillExportPackage> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  if (pkg.sourceType === 'private') {
    throw new Error('Cannot export private skills');
  }

  assertFullManifest(pkg.manifest);

  const contentForChecksum = JSON.stringify({
    name: pkg.name,
    description: pkg.description,
    version: pkg.version,
    moduleSource: pkg.moduleSource,
    manifest: pkg.manifest,
  });

  const distributionMeta: SkillDistributionMeta = {
    exportedAt: deps.tsGen(),
    exportedBy: pkg.author,
    checksum: computeChecksum(contentForChecksum),
    formatVersion: '2.0',
  };

  return {
    formatVersion: '2.0',
    name: pkg.name,
    description: pkg.description,
    version: pkg.version,
    author: pkg.author,
    manifest: pkg.manifest,
    moduleSource: pkg.moduleSource,
    uiModuleSource: pkg.uiModuleSource ?? null,
    configSchema: pkg.configSchema,
    runtimeDependencies: pkg.runtimeDependencies,
    requiredTools: pkg.requiredTools,
    docs: pkg.docs,
    distributionMeta,
  };
}

export async function importSkill(
  deps: SkillImportExportDeps,
  exportPkg: SkillExportPackage,
): Promise<SkillPackage> {
  if (exportPkg.formatVersion !== '2.0') {
    throw new Error(`Unsupported format version: ${exportPkg.formatVersion}`);
  }

  const now = deps.tsGen();
  const pkg: SkillPackage = {
    id: deps.idGen(),
    name: exportPkg.name,
    description: exportPkg.description,
    version: exportPkg.version,
    sourceType: 'local',
    lifecycleState: 'draft',
    sourceRepositoryUrl: null,
    author: exportPkg.author,
    authorship: { origin: 'user' },
    moduleSource: exportPkg.moduleSource,
    manifest: exportPkg.manifest,
    compiledModule: null,
    uiModuleSource: exportPkg.uiModuleSource ?? null,
    config: null,
    configSchema: exportPkg.configSchema,
    runtimeDependencies: exportPkg.runtimeDependencies,
    requiredTools: exportPkg.requiredTools,
    docs: exportPkg.docs,
    trustMetadata: null,
    installedAt: null,
    forkedFrom: null,
    createdAt: now,
    updatedAt: now,
  };

  await deps.packageRepo.put(pkg);
  return pkg;
}

/**
 * Exports a skill using the new domain model (Definition + Version).
 */
export async function exportSkillV2(
  deps: NewSkillImportExportDeps,
  definitionId: UUIDv7,
  versionId?: UUIDv7,
): Promise<SkillExportPackage> {
  const definition = await deps.definitionRepo.get(definitionId);
  if (!definition) {
    throw new Error(`Skill definition not found: ${definitionId}`);
  }

  const version = versionId
    ? await deps.versionRepo.get(versionId)
    : definition.latestVersionId
      ? await deps.versionRepo.get(definition.latestVersionId)
      : undefined;

  if (!version) {
    throw new Error(`No version found for definition: ${definitionId}`);
  }

  assertFullManifest(version.manifest);

  const contentForChecksum = JSON.stringify({
    name: definition.slug,
    description: definition.description,
    version: version.version,
    moduleSource: version.moduleSource,
    manifest: version.manifest,
  });

  const distributionMeta: SkillDistributionMeta = {
    exportedAt: deps.tsGen(),
    exportedBy: version.createdBy,
    checksum: computeChecksum(contentForChecksum),
    formatVersion: '2.0',
  };

  return {
    formatVersion: '2.0',
    name: definition.slug,
    description: definition.description,
    version: version.version,
    author: version.createdBy,
    manifest: version.manifest,
    moduleSource: version.moduleSource,
    uiModuleSource: version.uiModuleSource ?? null,
    configSchema: version.configSchema,
    runtimeDependencies: version.runtimeDependencies,
    requiredTools: version.requiredTools,
    docs: version.docs,
    distributionMeta,
  };
}

/**
 * Imports a skill using the new domain model. Creates a Definition + Version (draft).
 */
export async function importSkillV2(
  deps: NewSkillImportExportDeps,
  exportPkg: SkillExportPackage,
): Promise<{ definition: SkillDefinition; version: SkillVersion }> {
  if (exportPkg.formatVersion !== '2.0') {
    throw new Error(`Unsupported format version: ${exportPkg.formatVersion}`);
  }

  const now = deps.tsGen();
  const defId = deps.idGen();
  const verId = deps.idGen();

  const slug = exportPkg.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const definition: SkillDefinition = {
    id: defId,
    workspaceId: 'default',
    slug,
    displayName: exportPkg.name,
    description: exportPkg.description,
    sourceType: 'local',
    lifecycleStatus: 'draft',
    latestVersionId: verId,
    defaultInstanceId: null,
    tags: [],
    archivedAt: null,
    metadata: {},
    createdAt: now,
    updatedAt: now,
  };

  const version: SkillVersion = {
    id: verId,
    workspaceId: 'default',
    skillDefinitionId: defId,
    version: exportPkg.version,
    status: 'draft',
    manifest: exportPkg.manifest as SkillManifest,
    moduleSource: exportPkg.moduleSource,
    compiledModule: null,
    uiModuleSource: exportPkg.uiModuleSource ?? null,
    configSchema: exportPkg.configSchema,
    secretRequirements: [],
    capabilitySummary: (exportPkg.manifest as SkillManifest).capabilities ?? [],
    changelog: null,
    compatibilityHash: 'empty',
    runtimeDependencies: exportPkg.runtimeDependencies,
    requiredTools: exportPkg.requiredTools,
    docs: exportPkg.docs,
    createdBy: 'user',
    metadata: {},
    createdAt: now,
    updatedAt: now,
  };

  await deps.definitionRepo.put(definition);
  await deps.versionRepo.put(version);

  return { definition, version };
}

export function serializeExportPackage(pkg: SkillExportPackage): string {
  return JSON.stringify(pkg, null, 2);
}

export function deserializeExportPackage(json: string): SkillExportPackage {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Invalid JSON syntax. Please paste or upload a valid .json file.');
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !('formatVersion' in parsed) ||
    (parsed as Record<string, unknown>).formatVersion !== '2.0'
  ) {
    throw new Error('This file is not a valid skill export package. Expected formatVersion \'2.0\'.');
  }

  const errors = validateExportPackageStructure(parsed);
  if (errors.length > 0) {
    throw new Error(`Incomplete skill package: ${errors.join('; ')}`);
  }

  return parsed as SkillExportPackage;
}

const REQUIRED_TOP_LEVEL_FIELDS = [
  'name', 'description', 'version', 'author',
  'manifest', 'moduleSource', 'distributionMeta',
] as const;

const REQUIRED_MANIFEST_FIELDS = [
  'schemaVersion', 'capabilities', 'sandbox',
] as const;

export function validateExportPackageStructure(data: unknown): string[] {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    errors.push('Package must be a JSON object');
    return errors;
  }

  const record = data as Record<string, unknown>;

  for (const field of REQUIRED_TOP_LEVEL_FIELDS) {
    if (record[field] === undefined || record[field] === null) {
      errors.push(`missing required field '${field}'`);
    }
  }

  if (typeof record.name === 'string' && record.name.trim() === '') {
    errors.push("'name' must not be empty");
  }

  if (typeof record.moduleSource === 'string' && record.moduleSource.trim() === '') {
    errors.push("'moduleSource' must not be empty");
  }

  if (record.manifest && typeof record.manifest === 'object') {
    const manifest = record.manifest as Record<string, unknown>;
    for (const field of REQUIRED_MANIFEST_FIELDS) {
      if (manifest[field] === undefined || manifest[field] === null) {
        errors.push(`missing manifest field '${field}'`);
      }
    }
  }

  return errors;
}
