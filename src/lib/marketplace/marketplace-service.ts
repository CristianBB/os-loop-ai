import type {
  UUIDv7,
  IsoDateString,
  SkillPackage,
  SkillManifest,
  ForkOriginMetadata,
  MarketplaceSearchResult,
  MarketplaceSearchSourceStatus,
  MarketplaceCompatibilityReport,
  MarketplaceTrustReport,
  MarketplaceInstallPlan,
  MarketplaceInstallApproval,
  MarketplacePublicationPayload,
  CompatibilityStatus,
  InstalledSkillRecord,
  SkillUpdateRecord,
  MarketplaceRepositorySource,
  MarketplaceRepositorySkillRef,
} from '@/types';
import type { RepositorySkillEntry } from '@/types/marketplace-repository';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type {
  InstalledSkillRepository,
  SkillUpdateRecordRepository,
  MarketplaceCachedMetaRepository,
  MarketplaceSkillEmbeddingCacheRepository,
  SkillPackageRepository,
  RepositorySourceRepository,
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
} from '@/lib/db/repositories/interfaces';
import type { SkillRegistry } from '@/lib/skills/skill-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { EmbeddingProvider } from '@/types/providers';
import { checkSkillCompatibility } from '@/lib/skills/skill-compatibility-service';
import type { SkillPlatformDeps } from '@/lib/skills/skill-platform-service';
import { checkPlatformCompatibility, checkBridgeRequirement, resolveCurrentPlatform } from '@/lib/skills/skill-platform-service';
import { exportSkill } from '@/lib/skills/skill-import-export-service';
import type { MarketplaceRepositoryAdapter } from './marketplace-repository-adapter';
import type { BridgePlatform } from '@/lib/bridge/contracts/protocol';
import type { BridgeRequirement } from '@/types/skill-manifest';
import { normalizeManifest } from '@/lib/skills/manifest-normalizer';
import { cosineSimilarity } from '@/lib/memory/vector-math';

export interface MarketplaceServiceDeps {
  repositoryAdapter: MarketplaceRepositoryAdapter;
  repositorySourceRepo: RepositorySourceRepository;
  installedSkillRepo: InstalledSkillRepository;
  updateRecordRepo: SkillUpdateRecordRepository;
  cachedMetaRepo: MarketplaceCachedMetaRepository;
  packageRepo: SkillPackageRepository;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  platformDeps?: SkillPlatformDeps;
  embeddingProvider?: EmbeddingProvider;
  embeddingCacheRepo?: MarketplaceSkillEmbeddingCacheRepository;
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export function evaluateCompatibility(
  deps: MarketplaceServiceDeps,
  manifest: SkillManifest,
  requiredTools: string[],
): MarketplaceCompatibilityReport {
  const localCheck = checkSkillCompatibility(
    { toolRegistry: deps.toolRegistry, platformDeps: deps.platformDeps },
    manifest,
    requiredTools,
  );

  const blockers: string[] = [];
  const warnings: string[] = [...localCheck.warnings];

  for (const issue of localCheck.issues) {
    const lower = issue.toLowerCase();
    if (lower.includes('not available') || lower.includes('not connected') || lower.includes('does not support') || lower.includes('supports') || lower.includes('requires')) {
      blockers.push(issue);
    } else {
      warnings.push(issue);
    }
  }

  let status: CompatibilityStatus;
  if (blockers.length > 0) {
    status = 'incompatible';
  } else if (warnings.length > 0) {
    status = 'partially_compatible';
  } else {
    status = 'compatible';
  }

  return {
    skillId: '',
    status,
    warnings,
    blockers,
  };
}

function evaluateCompatibilityFromEntry(
  deps: MarketplaceServiceDeps,
  entry: RepositorySkillEntry,
): MarketplaceCompatibilityReport {
  const minimalManifest: SkillManifest = normalizeManifest({
    compatibilityRequirements: entry.compatibilityRequirements ?? [],
    supportedPlatforms: (entry.supportedPlatforms ?? []) as BridgePlatform[],
    bridgeRequirement: (entry.bridgeRequirement as BridgeRequirement) ?? undefined,
  });
  return evaluateCompatibility(deps, minimalManifest, []);
}

function sourceToSkillRef(
  source: MarketplaceRepositorySource,
  entry: { name: string; description: string; version: string; author: string; folderPath: string; tags: string[] },
): MarketplaceRepositorySkillRef {
  return {
    sourceRepositoryId: source.id,
    sourceRepositoryLabel: source.label,
    sourceRepositoryUrl: source.remoteUrl,
    skillSlug: entry.name,
    folderPath: entry.folderPath,
    version: entry.version,
    title: entry.name,
    shortDescription: entry.description,
    tags: entry.tags,
    publisher: { name: entry.author },
    trust: {
      isOfficial: source.isOfficial,
      securityStatus: 'unaudited',
      repositoryStars: null,
      lastCommitAt: null,
    },
    compatibility: null,
    manifestResolved: false,
    moduleSourceResolved: false,
  };
}

const LEXICAL_WEIGHT = 0.4;
const SEMANTIC_WEIGHT = 0.6;

/**
 * Compute a normalized 0-1 lexical relevance score for a marketplace entry.
 * Takes the max of all applicable match types.
 */
export function computeLexicalRelevance(
  entry: { name: string; description: string },
  query: string,
): number {
  const lowerQuery = query.toLowerCase();
  const lowerName = entry.name.toLowerCase();
  const lowerDesc = entry.description.toLowerCase();

  if (lowerName === lowerQuery) {
    return 1.0;
  }

  let maxScore = 0;

  if (lowerName.includes(lowerQuery)) {
    maxScore = Math.max(maxScore, 0.7);
  }

  if (lowerDesc.includes(lowerQuery)) {
    maxScore = Math.max(maxScore, 0.4);
  }

  // Token overlap
  const queryTokens = lowerQuery.split(/[\s\-_]+/).filter((t) => t.length > 1);
  if (queryTokens.length > 0) {
    const searchText = `${lowerName} ${lowerDesc}`;
    let matched = 0;
    for (const token of queryTokens) {
      if (searchText.includes(token)) {
        matched++;
      }
    }
    const tokenScore = (matched / queryTokens.length) * 0.3;
    maxScore = Math.max(maxScore, tokenScore);
  }

  return maxScore;
}

/**
 * Compute a combined relevance score (higher = better, 0-1 range).
 * When semanticScore is provided, blends lexical and semantic.
 * Source priority acts as a small tiebreaker (lower priority value = slightly higher score).
 */
export function computeSearchRelevance(
  entry: { name: string; description: string },
  query: string,
  sourcePriority: number,
  semanticScore?: number,
): number {
  if (query === '') {
    // For empty query, use inverse priority as score (lower priority number = higher score)
    return Math.max(0, 1 - sourcePriority * 0.001);
  }

  const lexicalScore = computeLexicalRelevance(entry, query);

  let combined: number;
  if (semanticScore !== undefined) {
    const clampedSemantic = Math.max(0, semanticScore);
    combined = LEXICAL_WEIGHT * lexicalScore + SEMANTIC_WEIGHT * clampedSemantic;
  } else {
    combined = lexicalScore;
  }

  // Apply small tiebreaker for source priority (lower priority = slightly higher score)
  // Scale down tiebreaker so it never exceeds the gap between relevance tiers
  const tiebreaker = Math.max(0, 0.0001 - sourcePriority * 0.0000001);
  return combined + tiebreaker;
}

function buildEntrySearchText(entry: RepositorySkillEntry): string {
  return `${entry.name} ${entry.description} ${entry.tags.join(' ')}`;
}

/** Simple djb2 string hash for content change detection. */
export function djb2Hash(str: string): string {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36);
}

function buildEmbeddingCacheId(sourceRepositoryId: string, skillSlug: string): string {
  return `${sourceRepositoryId}::${skillSlug}`;
}

const SEMANTIC_SCORE_THRESHOLD = 0.05;

export async function searchRepositories(
  deps: MarketplaceServiceDeps,
  query: string,
  page: number,
  pageSize: number,
): Promise<MarketplaceSearchResult> {
  const allSources = await deps.repositorySourceRepo.getAll();
  const enabledSources = allSources.filter((s) => s.enabled);
  const disabledSources = allSources.filter((s) => !s.enabled);
  const sortedSources = [...enabledSources].sort((a, b) => a.priority - b.priority);

  const sourcesSummary: MarketplaceSearchSourceStatus[] = [];

  // Phase 1: collect candidates from all sources
  const candidates: Array<{
    entry: RepositorySkillEntry;
    source: MarketplaceRepositorySource;
  }> = [];

  for (const source of sortedSources) {
    try {
      const entries = await deps.repositoryAdapter.listSkills(source.remoteUrl, source.branchOverride);
      const lowerSearchQuery = query.toLowerCase();

      let matching: RepositorySkillEntry[];
      if (deps.embeddingProvider && query !== '') {
        // With semantic search: include all entries as candidates (semantic scoring handles relevance)
        matching = entries;
      } else {
        // Lexical-only: pre-filter by token match (at least one query token must appear)
        matching = lowerSearchQuery === ''
          ? entries
          : entries.filter((entry) => {
              const queryTokens = lowerSearchQuery.split(/[\s\-_]+/).filter((t) => t.length > 1);
              if (queryTokens.length === 0) return true;
              const searchText = `${entry.name.toLowerCase()} ${entry.description.toLowerCase()} ${entry.tags.join(' ').toLowerCase()}`;
              return queryTokens.some((token) => searchText.includes(token));
            });
      }

      for (const entry of matching) {
        candidates.push({ entry, source });
      }

      sourcesSummary.push({
        sourceId: source.id,
        sourceLabel: source.label,
        status: 'success',
        resultCount: matching.length,
      });
    } catch (err) {
      sourcesSummary.push({
        sourceId: source.id,
        sourceLabel: source.label,
        status: 'error',
        resultCount: 0,
        errorMessage: err instanceof Error ? err.message : String(err),
      });
    }
  }

  for (const source of disabledSources) {
    sourcesSummary.push({
      sourceId: source.id,
      sourceLabel: source.label,
      status: 'disabled',
      resultCount: 0,
    });
  }

  // Phase 2: compute semantic scores if embedding provider is available
  let semanticScores: number[] | undefined;
  if (deps.embeddingProvider && query !== '' && candidates.length > 0) {
    try {
      const model = deps.embeddingProvider.model;
      const entryTexts = candidates.map((c) => buildEntrySearchText(c.entry));
      const entryHashes = entryTexts.map(djb2Hash);

      // Resolve cached embeddings
      const cachedMap = new Map<string, Float32Array>();
      if (deps.embeddingCacheRepo) {
        const cacheIds = candidates.map((c) => buildEmbeddingCacheId(c.source.id, c.entry.name));
        for (let i = 0; i < cacheIds.length; i++) {
          const cached = await deps.embeddingCacheRepo.get(cacheIds[i]);
          if (cached && cached.contentHash === entryHashes[i] && cached.model === model) {
            cachedMap.set(cacheIds[i], new Float32Array(cached.embedding));
          }
        }
      }

      // Determine which entries need fresh embeddings
      const missIndices: number[] = [];
      const missTexts: string[] = [];
      for (let i = 0; i < candidates.length; i++) {
        const cacheId = buildEmbeddingCacheId(candidates[i].source.id, candidates[i].entry.name);
        if (!cachedMap.has(cacheId)) {
          missIndices.push(i);
          missTexts.push(entryTexts[i]);
        }
      }

      // Embed query + cache misses in one batch
      const batchTexts = [query, ...missTexts];
      const batchEmbeddings = await deps.embeddingProvider.embedBatch(batchTexts);
      const queryEmbedding = batchEmbeddings[0];

      // Store new embeddings in cache
      if (deps.embeddingCacheRepo && missIndices.length > 0) {
        const now = deps.tsGen();
        const newCacheEntries = missIndices.map((idx, batchIdx) => ({
          id: buildEmbeddingCacheId(candidates[idx].source.id, candidates[idx].entry.name),
          sourceRepositoryId: candidates[idx].source.id,
          skillSlug: candidates[idx].entry.name,
          contentHash: entryHashes[idx],
          embedding: Array.from(batchEmbeddings[batchIdx + 1]),
          dimensions: deps.embeddingProvider!.dimensions,
          model,
          cachedAt: now,
        }));
        await deps.embeddingCacheRepo.bulkPut(newCacheEntries);
      }

      // Build the full embedding array for all candidates
      const allEmbeddings: Float32Array[] = [];
      let missPointer = 0;
      for (let i = 0; i < candidates.length; i++) {
        const cacheId = buildEmbeddingCacheId(candidates[i].source.id, candidates[i].entry.name);
        const cached = cachedMap.get(cacheId);
        if (cached) {
          allEmbeddings.push(cached);
        } else {
          allEmbeddings.push(batchEmbeddings[missPointer + 1]);
          missPointer++;
        }
      }

      semanticScores = allEmbeddings.map((emb) => Math.max(0, cosineSimilarity(queryEmbedding, emb)));
    } catch {
      // Graceful degradation: fall back to lexical-only
    }
  }

  // Phase 3: score and rank
  const scoredResults: Array<{ ref: MarketplaceRepositorySkillRef; score: number }> = [];

  for (let i = 0; i < candidates.length; i++) {
    const { entry, source } = candidates[i];
    const semanticScore = semanticScores?.[i];
    const score = computeSearchRelevance(entry, query, source.priority, semanticScore);

    // When using semantic search, filter out low-relevance results
    if (semanticScores && query !== '' && score < SEMANTIC_SCORE_THRESHOLD) {
      continue;
    }

    const ref = sourceToSkillRef(source, entry);

    const hasCompatInfo = (entry.compatibilityRequirements && entry.compatibilityRequirements.length > 0) ||
      (entry.supportedPlatforms && entry.supportedPlatforms.length > 0) ||
      entry.bridgeRequirement;
    if (hasCompatInfo) {
      const report = evaluateCompatibilityFromEntry(deps, entry);
      ref.compatibility = { status: report.status, warnings: report.warnings };
    }

    scoredResults.push({ ref, score });
  }

  // Sort descending (higher score = better)
  scoredResults.sort((a, b) => b.score - a.score);

  const allResults = scoredResults.map((sr) => sr.ref);
  const totalCount = allResults.length;
  const start = (page - 1) * pageSize;
  const paged = allResults.slice(start, start + pageSize);

  for (const ref of paged) {
    await deps.cachedMetaRepo.put(ref);
  }

  return { query, results: paged, totalCount, page, pageSize, sourcesSummary };
}

export async function createRepositoryInstallPlan(
  deps: MarketplaceServiceDeps,
  sourceRepositoryId: string,
  skillSlug: string,
): Promise<MarketplaceInstallPlan> {
  const source = await deps.repositorySourceRepo.get(sourceRepositoryId);
  if (!source) {
    throw new Error(`Repository source not found: ${sourceRepositoryId}`);
  }

  const artifacts = await deps.repositoryAdapter.fetchSkillArtifacts(
    source.remoteUrl,
    skillSlug,
    'latest',
    source.branchOverride,
  );

  const compatibilityReport = evaluateCompatibility(
    deps,
    artifacts.manifest,
    [],
  );

  const repoMeta = await deps.repositoryAdapter.getRepositoryMetadata(source.remoteUrl);

  const skillRef: MarketplaceRepositorySkillRef = {
    sourceRepositoryId: source.id,
    sourceRepositoryLabel: source.label,
    sourceRepositoryUrl: source.remoteUrl,
    skillSlug,
    folderPath: `skills/${skillSlug}`,
    version: artifacts.version,
    title: artifacts.name,
    shortDescription: artifacts.description,
    tags: [],
    publisher: { name: artifacts.author },
    trust: {
      isOfficial: source.isOfficial,
      securityStatus: 'unaudited',
      repositoryStars: repoMeta.stars,
      lastCommitAt: repoMeta.lastCommitAt,
    },
    compatibility: {
      status: compatibilityReport.status,
      warnings: compatibilityReport.warnings,
    },
    manifestResolved: true,
    moduleSourceResolved: true,
  };

  const trustReport: MarketplaceTrustReport = {
    skillId: skillSlug,
    verified: false,
    lastAuditedAt: null,
    securityStatus: 'unaudited',
    repositoryStars: repoMeta.stars,
    lastCommitAt: repoMeta.lastCommitAt,
    isOfficial: source.isOfficial,
  };

  const requiredPermissions = artifacts.manifest.permissions.map(
    (permission) => `${permission.kind}:${permission.scope}`,
  );

  return {
    sourceRepositoryId: source.id,
    skillRef,
    compatibilityReport: {
      ...compatibilityReport,
      skillId: skillSlug,
    },
    trustReport,
    requiredBindings: artifacts.manifest.requiredBindings.map((b) => b.name),
    requiredPermissions,
    requiresConfiguration: artifacts.configSchema !== null,
    estimatedSize: null,
  };
}

export function approveInstallPlan(
  plan: MarketplaceInstallPlan,
): MarketplaceInstallApproval {
  return {
    approved: true,
    acknowledgedPermissions: [...plan.requiredPermissions],
    acknowledgedBindings: [...plan.requiredBindings],
    configurationAccepted: true,
  };
}

function validateInstallApproval(
  plan: MarketplaceInstallPlan,
  approval: MarketplaceInstallApproval,
): void {
  if (!approval.approved) {
    throw new Error('Install approval rejected');
  }

  const missingPermissions = plan.requiredPermissions.filter(
    (permission) => !approval.acknowledgedPermissions.includes(permission),
  );
  if (missingPermissions.length > 0) {
    throw new Error(
      `Install approval missing required permissions: ${missingPermissions.join(', ')}`,
    );
  }

  const missingBindings = plan.requiredBindings.filter(
    (binding) => !approval.acknowledgedBindings.includes(binding),
  );
  if (missingBindings.length > 0) {
    throw new Error(
      `Install approval missing required bindings: ${missingBindings.join(', ')}`,
    );
  }

  if (plan.requiresConfiguration && !approval.configurationAccepted) {
    throw new Error('Install approval missing configuration acceptance');
  }
}

export async function installFromRepository(
  deps: MarketplaceServiceDeps,
  sourceRepositoryId: string,
  skillSlug: string,
  version: string,
  approval: MarketplaceInstallApproval,
): Promise<{ skillId: UUIDv7; version: string; sourceRepositoryId: string; sourceRepositoryUrl: string; slug: string; name: string; hasViews: boolean; workspaceSupport: string; executionMode: string }> {
  const source = await deps.repositorySourceRepo.get(sourceRepositoryId);
  if (!source) {
    throw new Error(`Repository source not found: ${sourceRepositoryId}`);
  }

  const existing = await deps.installedSkillRepo.getBySkillSlug(skillSlug, sourceRepositoryId);
  if (existing) {
    throw new Error(`Skill "${skillSlug}" from ${source.remoteUrl} is already installed`);
  }

  const artifacts = await deps.repositoryAdapter.fetchSkillArtifacts(source.remoteUrl, skillSlug, version, source.branchOverride);

  const compatibilityReport = evaluateCompatibility(
    deps,
    artifacts.manifest,
    [],
  );

  if (compatibilityReport.status === 'incompatible') {
    throw new Error(
      `Skill is incompatible: ${compatibilityReport.blockers.join('; ')}`,
    );
  }

  const requiredPermissions = artifacts.manifest.permissions.map(
    (p) => `${p.kind}:${p.scope}`,
  );
  const requiredBindings = artifacts.manifest.requiredBindings.map((b) => b.name);

  validateInstallApproval(
    {
      sourceRepositoryId: source.id,
      skillRef: {} as MarketplaceRepositorySkillRef,
      compatibilityReport: { ...compatibilityReport, skillId: skillSlug },
      trustReport: {} as MarketplaceTrustReport,
      requiredBindings,
      requiredPermissions,
      requiresConfiguration: artifacts.configSchema !== null,
      estimatedSize: null,
    },
    approval,
  );

  const repoMeta = await deps.repositoryAdapter.getRepositoryMetadata(source.remoteUrl);

  const now = deps.tsGen();
  const skillId = deps.idGen();

  const pkg: SkillPackage = {
    id: skillId,
    name: artifacts.name,
    description: artifacts.description,
    version: artifacts.version,
    sourceType: 'marketplace',
    lifecycleState: 'installed',
    sourceRepositoryUrl: source.remoteUrl,
    author: artifacts.author,
    authorship: { origin: 'user' },
    manifest: artifacts.manifest,
    moduleSource: artifacts.moduleSource,
    compiledModule: null,
    uiModuleSource: artifacts.uiModuleSource,
    config: null,
    configSchema: artifacts.configSchema,
    runtimeDependencies: [],
    requiredTools: [],
    docs: artifacts.docs,
    trustMetadata: {
      verified: false,
      lastAuditedAt: null,
      securityStatus: 'unaudited',
      repositoryStars: repoMeta.stars,
      lastCommitAt: repoMeta.lastCommitAt,
      isOfficial: source.isOfficial,
    },
    installedAt: now,
    forkedFrom: null,
    createdAt: now,
    updatedAt: now,
  };

  await deps.packageRepo.put(pkg);

  const record: InstalledSkillRecord = {
    skillId,
    sourceRepositoryId: source.id,
    sourceRepositoryUrl: source.remoteUrl,
    skillSlug,
    installedVersion: artifacts.version,
    latestVersion: artifacts.version,
    installedAt: now,
    lastCheckedAt: now,
  };

  await deps.installedSkillRepo.put(record);

  const versionId = deps.idGen();

  const skillDefinition: SkillDefinition = {
    id: skillId,
    workspaceId: 'default',
    slug: skillSlug,
    displayName: artifacts.name,
    description: artifacts.description,
    sourceType: 'marketplace',
    lifecycleStatus: 'ready',
    latestVersionId: versionId,
    defaultInstanceId: skillId,
    tags: [],
    archivedAt: null,
    metadata: {},
    createdAt: now,
    updatedAt: now,
  };

  const skillVersion: SkillVersion = {
    id: versionId,
    workspaceId: 'default',
    skillDefinitionId: skillId,
    version: artifacts.version,
    status: 'ready',
    manifest: normalizeManifest(artifacts.manifest),
    moduleSource: artifacts.moduleSource,
    compiledModule: null,
    uiModuleSource: artifacts.uiModuleSource ?? null,
    configSchema: artifacts.configSchema,
    secretRequirements: [],
    capabilitySummary: artifacts.manifest.capabilities ?? [],
    changelog: null,
    compatibilityHash: 'empty',
    runtimeDependencies: [],
    requiredTools: [],
    docs: artifacts.docs,
    createdBy: 'user',
    metadata: {},
    createdAt: now,
    updatedAt: now,
  };

  const skillInstance: SkillInstance = {
    id: skillId,
    workspaceId: 'default',
    skillDefinitionId: skillId,
    selectedVersionId: versionId,
    instanceKey: skillSlug,
    displayName: artifacts.name,
    purpose: null,
    status: 'ready',
    isDefault: true,
    configValues: {},
    lastValidationAt: null,
    lastUsedAt: null,
    archivedAt: null,
    metadata: {},
    createdAt: now,
    updatedAt: now,
  };

  await deps.definitionRepo.put(skillDefinition);
  await deps.versionRepo.put(skillVersion);
  await deps.instanceRepo.put(skillInstance);
  deps.skillRegistry.register(skillDefinition, skillVersion, skillInstance);

  return {
    skillId,
    version: artifacts.version,
    sourceRepositoryId: source.id,
    sourceRepositoryUrl: source.remoteUrl,
    slug: skillSlug,
    name: artifacts.name,
    hasViews: (artifacts.manifest.views?.length ?? 0) > 0 && artifacts.uiModuleSource != null,
    workspaceSupport: artifacts.manifest.workspaceSupport ?? 'none',
    executionMode: artifacts.manifest.executionMode ?? 'declarative',
  };
}

export async function updateFromRepository(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
): Promise<SkillUpdateRecord> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg || pkg.sourceType !== 'marketplace' || !pkg.sourceRepositoryUrl) {
    throw new Error(`Marketplace skill not found: ${skillId}`);
  }

  const installedRecord = await deps.installedSkillRepo.get(skillId);
  if (!installedRecord) {
    throw new Error(`Installed skill record not found: ${skillId}`);
  }

  // Look up the source to get branchOverride for updates
  const updateSource = await deps.repositorySourceRepo.get(installedRecord.sourceRepositoryId);

  const artifacts = await deps.repositoryAdapter.fetchSkillArtifacts(
    pkg.sourceRepositoryUrl,
    installedRecord.skillSlug,
    'latest',
    updateSource?.branchOverride,
  );

  const fromVersion = pkg.version;

  deps.skillRegistry.unregister(skillId);

  const updatedPkg: SkillPackage = {
    ...pkg,
    version: artifacts.version,
    moduleSource: artifacts.moduleSource,
    uiModuleSource: artifacts.uiModuleSource,
    manifest: artifacts.manifest,
    runtimeDependencies: [],
    requiredTools: [],
    docs: artifacts.docs,
    lifecycleState: 'installed',
    updatedAt: deps.tsGen(),
  };

  await deps.packageRepo.put(updatedPkg);

  await deps.installedSkillRepo.put({
    ...installedRecord,
    installedVersion: artifacts.version,
    latestVersion: artifacts.version,
    lastCheckedAt: deps.tsGen(),
  });

  const existingDef = await deps.definitionRepo.getBySlug('default', installedRecord.skillSlug);
  if (existingDef) {
    const updateTs = deps.tsGen();
    const newVersionId = deps.idGen();

    const newVersion: SkillVersion = {
      id: newVersionId,
      workspaceId: 'default',
      skillDefinitionId: existingDef.id,
      version: artifacts.version,
      status: 'ready',
      manifest: artifacts.manifest,
      moduleSource: artifacts.moduleSource,
      compiledModule: null,
      uiModuleSource: artifacts.uiModuleSource ?? null,
      configSchema: artifacts.configSchema ?? null,
      secretRequirements: [],
      capabilitySummary: artifacts.manifest.capabilities ?? [],
      changelog: null,
      compatibilityHash: 'empty',
      runtimeDependencies: [],
      requiredTools: [],
      docs: artifacts.docs,
      createdBy: 'user',
      metadata: {},
      createdAt: updateTs,
      updatedAt: updateTs,
    };

    await deps.versionRepo.put(newVersion);
    const updatedDef = { ...existingDef, latestVersionId: newVersionId, updatedAt: updateTs };
    await deps.definitionRepo.put(updatedDef);

    if (existingDef.defaultInstanceId) {
      const inst = await deps.instanceRepo.get(existingDef.defaultInstanceId);
      if (inst) {
        const updatedInst = { ...inst, selectedVersionId: newVersionId, updatedAt: updateTs };
        await deps.instanceRepo.put(updatedInst);
        deps.skillRegistry.register(updatedDef, newVersion, updatedInst);
      }
    }
  }

  const updateRecord: SkillUpdateRecord = {
    id: deps.idGen(),
    skillId,
    sourceRepositoryId: installedRecord.sourceRepositoryId,
    sourceRepositoryUrl: installedRecord.sourceRepositoryUrl,
    fromVersion,
    toVersion: artifacts.version,
    changesDescription: `Updated from ${fromVersion} to ${artifacts.version}`,
    updatedAt: deps.tsGen(),
  };

  await deps.updateRecordRepo.put(updateRecord);

  return updateRecord;
}

export async function disableMarketplaceSkill(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
): Promise<SkillPackage> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  const updated: SkillPackage = {
    ...pkg,
    lifecycleState: 'disabled',
    updatedAt: deps.tsGen(),
  };

  await deps.packageRepo.put(updated);
  deps.skillRegistry.unregister(skillId);

  return updated;
}

export async function uninstallMarketplaceSkill(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
): Promise<{ skillId: string; name: string; status: string }> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  deps.skillRegistry.unregister(skillId);

  // Remove the installed skill record so the skill can be reinstalled
  const installedRecord = await deps.installedSkillRepo.get(skillId);
  if (installedRecord) {
    await deps.installedSkillRepo.delete(skillId);
  }

  // Clean up definition/version/instance records
  const def = await deps.definitionRepo.get(skillId);
  if (def) {
    if (def.defaultInstanceId) {
      await deps.instanceRepo.delete(def.defaultInstanceId);
    }
    if (def.latestVersionId) {
      await deps.versionRepo.delete(def.latestVersionId);
    }
    await deps.definitionRepo.delete(skillId);
  }

  await deps.packageRepo.delete(skillId);

  return { skillId: pkg.id, name: pkg.name, status: 'uninstalled' };
}

export async function forkSkill(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
): Promise<SkillPackage> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  let forkedFrom: ForkOriginMetadata | null = null;
  const installedRecord = await deps.installedSkillRepo.get(skillId);
  if (installedRecord) {
    forkedFrom = {
      sourceRepositoryId: installedRecord.sourceRepositoryId,
      sourceRepositoryUrl: installedRecord.sourceRepositoryUrl,
      skillSlug: installedRecord.skillSlug,
      originalVersion: pkg.version,
    };
  }

  const now = deps.tsGen();

  const draft: SkillPackage = {
    id: deps.idGen(),
    name: pkg.name,
    description: pkg.description,
    version: pkg.version,
    sourceType: 'local',
    lifecycleState: 'draft',
    sourceRepositoryUrl: null,
    author: pkg.author,
    authorship: { origin: 'user' },
    moduleSource: pkg.moduleSource,
    manifest: pkg.manifest,
    compiledModule: null,
    uiModuleSource: pkg.uiModuleSource,
    config: null,
    configSchema: pkg.configSchema,
    runtimeDependencies: [...pkg.runtimeDependencies],
    requiredTools: [...pkg.requiredTools],
    docs: pkg.docs,
    trustMetadata: null,
    installedAt: null,
    forkedFrom,
    createdAt: now,
    updatedAt: now,
  };

  await deps.packageRepo.put(draft);

  return draft;
}

export interface RepositoryArtifactExport {
  manifest: Record<string, unknown>;
  execution: Record<string, unknown>;
  executionDefinition: Record<string, unknown>;
  docs: string | null;
  configSchema: Record<string, unknown> | null;
}

export async function exportAsRepositoryArtifact(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
): Promise<RepositoryArtifactExport> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  if (pkg.sourceType === 'private') {
    throw new Error('Cannot export private skills');
  }

  const executionDef = { moduleSource: pkg.moduleSource };

  return {
    manifest: {
      ...normalizeManifest(pkg.manifest),
      name: pkg.name,
      description: pkg.description,
      version: pkg.version,
      author: pkg.author,
    },
    execution: executionDef,
    executionDefinition: executionDef,
    docs: pkg.docs,
    configSchema: pkg.configSchema,
  };
}

export async function preparePublicationPayload(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
  slug: string,
): Promise<MarketplacePublicationPayload> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  if (pkg.sourceType === 'private') {
    throw new Error('Cannot publish private skills');
  }

  return {
    slug,
    version: pkg.version,
    manifest: {
      ...normalizeManifest(pkg.manifest),
      name: pkg.name,
      description: pkg.description,
      version: pkg.version,
      author: pkg.author,
    },
    executionDefinition: { moduleSource: pkg.moduleSource },
    docs: pkg.docs,
    configSchema: pkg.configSchema,
    author: pkg.author,
    description: pkg.description,
  };
}

export async function checkForRepositoryUpdates(deps: MarketplaceServiceDeps): Promise<void> {
  const allInstalled = await deps.installedSkillRepo.getAll();
  console.info(`[marketplace-update] Checking updates for ${allInstalled.length} installed skill(s)`);

  for (const record of allInstalled) {
    try {
      const checkSource = await deps.repositorySourceRepo.get(record.sourceRepositoryId);
      console.info(`[marketplace-update] Checking "${record.skillSlug}" — installed: ${record.installedVersion}, source: ${record.sourceRepositoryUrl}, branch: ${checkSource?.branchOverride ?? '(default)'}`);
      const remoteVersion = await deps.repositoryAdapter.getSkillVersion(
        record.sourceRepositoryUrl,
        record.skillSlug,
        checkSource?.branchOverride,
      );

      console.info(`[marketplace-update] Fetched "${record.skillSlug}" — remote version: ${remoteVersion}, installed: ${record.installedVersion}`);

      await deps.installedSkillRepo.put({
        ...record,
        latestVersion: remoteVersion,
        lastCheckedAt: deps.tsGen(),
      });

      if (remoteVersion !== record.installedVersion) {
        console.info(`[marketplace-update] Update available for "${record.skillSlug}": ${record.installedVersion} → ${remoteVersion}`);
        const pkg = await deps.packageRepo.get(record.skillId);
        if (pkg && pkg.lifecycleState !== 'disabled') {
          await deps.packageRepo.put({
            ...pkg,
            lifecycleState: 'update_available',
            updatedAt: deps.tsGen(),
          });
        }
      }
    } catch (err) {
      console.warn(`[marketplace-update] Failed to check "${record.skillSlug}":`, err instanceof Error ? err.message : err);
    }
  }
}
