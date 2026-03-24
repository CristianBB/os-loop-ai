import type {
  SkillDraft,
  SkillExportPackage,
  SkillDistributionMeta,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { SkillDraftRepository, SkillPackageRepository } from '@/lib/db/repositories/interfaces';

export interface SkillImportExportDeps {
  draftRepo: SkillDraftRepository;
  packageRepo: SkillPackageRepository;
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
): Promise<SkillDraft> {
  if (exportPkg.formatVersion !== '2.0') {
    throw new Error(`Unsupported format version: ${exportPkg.formatVersion}`);
  }

  const now = deps.tsGen();
  const draft: SkillDraft = {
    id: deps.idGen(),
    name: exportPkg.name,
    description: exportPkg.description,
    version: exportPkg.version,
    sourceType: 'local',
    author: exportPkg.author,
    authorship: { origin: 'user' },
    moduleSource: exportPkg.moduleSource,
    manifest: exportPkg.manifest,
    configSchema: exportPkg.configSchema,
    runtimeDependencies: exportPkg.runtimeDependencies,
    requiredTools: exportPkg.requiredTools,
    docs: exportPkg.docs,
    forkedFrom: null,
    createdAt: now,
    updatedAt: now,
  };

  await deps.draftRepo.put(draft);
  return draft;
}

export function serializeExportPackage(pkg: SkillExportPackage): string {
  return JSON.stringify(pkg, Object.keys(pkg).sort(), 2);
}

export function deserializeExportPackage(json: string): SkillExportPackage {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Invalid JSON');
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !('formatVersion' in parsed) ||
    (parsed as Record<string, unknown>).formatVersion !== '2.0'
  ) {
    throw new Error('Invalid or missing format version');
  }

  return parsed as SkillExportPackage;
}
