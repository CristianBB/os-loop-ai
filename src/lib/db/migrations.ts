import type { Transaction } from 'dexie';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { SecretBinding, SecretRequirementDefinition } from '@/types/secret-binding';
import type { IsoDateString, UUIDv7 } from '@/types';
import { normalizeManifest } from '@/lib/skills/manifest-normalizer';

/** Simple migration-scoped ID generator using timestamp + counter. */
function createMigrationIdGenerator(): () => UUIDv7 {
  let counter = 0;
  return () => {
    counter++;
    const ts = Date.now().toString(16).padStart(12, '0');
    const seq = counter.toString(16).padStart(12, '0');
    return `${ts.slice(0, 8)}-${ts.slice(8, 12)}-7000-8000-${seq}` as UUIDv7;
  };
}

function migrationNow(): IsoDateString {
  return new Date().toISOString() as IsoDateString;
}

function toKebabCase(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Compare two semver strings. Returns >0 if a > b, <0 if a < b, 0 if equal.
 * Simple comparison: splits by '.' and compares numerically.
 */
function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va !== vb) return va - vb;
  }
  return 0;
}

type LifecycleState =
  | 'draft'
  | 'validating'
  | 'validation_failed'
  | 'ready'
  | 'installed'
  | 'configured'
  | 'disabled'
  | 'incompatible'
  | 'update_available';

function mapLifecycleToVersionStatus(state: LifecycleState): 'draft' | 'validated' | 'ready' | 'failed' | 'deprecated' {
  switch (state) {
    case 'draft': return 'draft';
    case 'validating': return 'validated';
    case 'validation_failed': return 'failed';
    default: return 'ready';
  }
}

function mapLifecycleToInstanceStatus(state: LifecycleState): 'draft' | 'configuring' | 'ready' | 'needs_reconfiguration' | 'disabled' {
  switch (state) {
    case 'draft':
    case 'validating':
    case 'validation_failed':
      return 'configuring';
    case 'disabled':
      return 'disabled';
    case 'incompatible':
      return 'needs_reconfiguration';
    default:
      return 'ready';
  }
}

function mapLifecycleToDefinitionStatus(state: LifecycleState): 'draft' | 'ready' | 'deprecated' | 'archived' {
  switch (state) {
    case 'draft':
    case 'validating':
    case 'validation_failed':
      return 'draft';
    case 'disabled':
    case 'incompatible':
      return 'ready';
    default:
      return 'ready';
  }
}

interface RequiredBinding {
  name: string;
  scope: string;
  description: string;
  required: boolean;
  oauthProviderId?: string;
}

function extractSecretRequirements(bindings: RequiredBinding[]): SecretRequirementDefinition[] {
  return bindings.map((b) => ({
    key: b.scope,
    label: b.name,
    description: b.description || null,
    required: b.required,
    secretKind: b.oauthProviderId ? 'oauth_client' as const : 'generic' as const,
    allowReuseAcrossInstances: false,
    metadata: b.oauthProviderId ? { oauthProviderId: b.oauthProviderId } : {},
  }));
}

function computeCompatibilityHash(requirements: SecretRequirementDefinition[]): string {
  const keys = requirements.map((r) => r.key).sort();
  return keys.join(':') || 'empty';
}

export const MIGRATIONS: Record<number, (tx: Transaction) => Promise<void>> = {
  3: async (tx: Transaction) => {
    const drafts = await tx.table('skillDrafts').toArray();
    for (const draft of drafts) {
      const existing = await tx.table('skillPackages').get(draft.id);
      if (existing) continue;

      await tx.table('skillPackages').put({
        id: draft.id,
        name: draft.name,
        description: draft.description,
        version: draft.version,
        sourceType: draft.sourceType,
        lifecycleState: 'draft',
        sourceRepositoryUrl: null,
        author: draft.author,
        authorship: draft.authorship,
        manifest: draft.manifest ?? {},
        moduleSource: draft.moduleSource,
        compiledModule: null,
        config: null,
        configSchema: draft.configSchema ?? null,
        runtimeDependencies: draft.runtimeDependencies ?? [],
        requiredTools: draft.requiredTools ?? [],
        docs: draft.docs ?? null,
        trustMetadata: null,
        installedAt: null,
        forkedFrom: draft.forkedFrom ?? null,
        createdAt: draft.createdAt,
        updatedAt: draft.updatedAt,
      });
    }
  },

  5: async (tx: Transaction) => {
    const genId = createMigrationIdGenerator();
    const nowTs = migrationNow();
    const workspaceId = 'default';

    const packages = await tx.table('skillPackages').toArray();
    if (packages.length === 0) return;

    // Group packages by normalized name for deduplication
    const groups = new Map<string, typeof packages>();
    for (const pkg of packages) {
      const key = (pkg.name ?? '').toLowerCase().trim();
      const group = groups.get(key) ?? [];
      group.push(pkg);
      groups.set(key, group);
    }

    // Map old package ID → new instance ID for FK remapping
    const oldIdToNewInstanceId = new Map<string, string>();

    for (const [, groupPkgs] of groups) {
      // Sort: highest semver first, then most recent updatedAt
      groupPkgs.sort((a: { version: string; updatedAt: string }, b: { version: string; updatedAt: string }) => {
        const sv = compareSemver(b.version, a.version);
        if (sv !== 0) return sv;
        return b.updatedAt.localeCompare(a.updatedAt);
      });

      const canonical = groupPkgs[0];
      const slug = toKebabCase(canonical.name);
      const defId = genId();

      // Determine the best lifecycle status for the definition (use canonical's state)
      const defLifecycleStatus = mapLifecycleToDefinitionStatus(canonical.lifecycleState as LifecycleState);

      // Create versions — one per unique version string across the group
      const versionMap = new Map<string, UUIDv7>();
      let latestVersionId: UUIDv7 | null = null;
      let latestVersionSemver = '';

      for (const pkg of groupPkgs) {
        const verStr = pkg.version ?? '0.1.0';
        if (versionMap.has(verStr)) continue;

        const verId = genId();
        versionMap.set(verStr, verId);

        const manifest = pkg.manifest ?? {};
        const requiredBindings: RequiredBinding[] = manifest.requiredBindings ?? [];
        const secretReqs = extractSecretRequirements(requiredBindings);

        const skillVersion: SkillVersion = {
          id: verId,
          workspaceId,
          skillDefinitionId: defId,
          version: verStr,
          status: mapLifecycleToVersionStatus(pkg.lifecycleState as LifecycleState),
          manifest: normalizeManifest({
            schemaVersion: manifest.schemaVersion ?? '2.0',
            capabilities: manifest.capabilities ?? [],
            requiredBindings: requiredBindings,
            permissions: manifest.permissions ?? [],
            inputSchema: manifest.inputSchema ?? {},
            outputSchema: manifest.outputSchema ?? {},
            compatibilityRequirements: manifest.compatibilityRequirements ?? [],
            oauth: manifest.oauth ?? [],
            llmUsage: manifest.llmUsage ?? [],
            wasm: manifest.wasm ?? [],
            views: manifest.views ?? [],
            tools: manifest.tools ?? [],
            lifecycleHooks: manifest.lifecycleHooks ?? [],
            sandbox: manifest.sandbox ?? {
              isolation: 'standard' as const,
              maxExecutionMs: 30000,
              maxMemoryMB: 64,
              allowedGlobals: [],
              networkRules: [],
            },
            ...manifest,
          }),
          moduleSource: pkg.moduleSource ?? '',
          compiledModule: pkg.compiledModule ?? null,
          uiModuleSource: null,
          configSchema: pkg.configSchema ?? null,
          secretRequirements: secretReqs,
          capabilitySummary: manifest.capabilities ?? [],
          changelog: null,
          compatibilityHash: computeCompatibilityHash(secretReqs),
          runtimeDependencies: pkg.runtimeDependencies ?? [],
          requiredTools: pkg.requiredTools ?? [],
          docs: pkg.docs ?? null,
          createdBy: pkg.authorship?.origin === 'agent' ? 'agent' as const : 'user' as const,
          metadata: {},
          createdAt: pkg.createdAt ?? nowTs,
          updatedAt: pkg.updatedAt ?? nowTs,
        };

        await tx.table('skillVersions').put(skillVersion);

        if (!latestVersionId || compareSemver(verStr, latestVersionSemver) > 0) {
          latestVersionId = verId;
          latestVersionSemver = verStr;
        }
      }

      // Create instances — one per original package
      let defaultInstanceId: UUIDv7 | null = null;

      for (let i = 0; i < groupPkgs.length; i++) {
        const pkg = groupPkgs[i];
        const instId = genId();
        const isCanonical = i === 0;
        const instanceKey = isCanonical ? slug : `${slug}-${i + 1}`;

        // Pick the best version for this instance
        const pkgVersionId = versionMap.get(pkg.version ?? '0.1.0') ?? latestVersionId!;

        const instance: SkillInstance = {
          id: instId,
          workspaceId,
          skillDefinitionId: defId,
          selectedVersionId: pkgVersionId,
          instanceKey,
          displayName: pkg.name ?? slug,
          purpose: isCanonical ? null : `Migrated from duplicate package ${pkg.id}`,
          status: mapLifecycleToInstanceStatus(pkg.lifecycleState as LifecycleState),
          isDefault: isCanonical,
          configValues: pkg.config ?? {},
          lastValidationAt: null,
          lastUsedAt: null,
          archivedAt: null,
          metadata: { migratedFromPackageId: pkg.id },
          createdAt: pkg.createdAt ?? nowTs,
          updatedAt: pkg.updatedAt ?? nowTs,
        };

        await tx.table('skillInstances').put(instance);
        oldIdToNewInstanceId.set(pkg.id, instId);

        if (isCanonical) {
          defaultInstanceId = instId;
        }
      }

      // Create definition
      const definition: SkillDefinition = {
        id: defId,
        workspaceId,
        slug,
        displayName: canonical.name,
        description: canonical.description ?? '',
        sourceType: canonical.sourceType ?? 'local',
        lifecycleStatus: defLifecycleStatus,
        latestVersionId,
        defaultInstanceId,
        tags: [],
        archivedAt: null,
        metadata: {
          migrationNote: `Migrated from skillPackages in v5 migration. ${groupPkgs.length} package(s) merged.`,
          originalPackageIds: groupPkgs.map((p: { id: string }) => p.id),
        },
        createdAt: canonical.createdAt ?? nowTs,
        updatedAt: nowTs,
      };

      await tx.table('skillDefinitions').put(definition);
    }

    // FK remapping: credentialBindings
    const allBindings = await tx.table('credentialBindings').toArray();
    for (const binding of allBindings) {
      if (binding.targetType === 'skill' && oldIdToNewInstanceId.has(binding.targetId)) {
        const newInstanceId = oldIdToNewInstanceId.get(binding.targetId)!;

        // Update the credential binding's targetId
        await tx.table('credentialBindings').put({
          ...binding,
          targetId: newInstanceId,
        });

        // Create a SecretBinding record
        const sb: SecretBinding = {
          id: genId(),
          workspaceId: 'default',
          skillInstanceId: newInstanceId as UUIDv7,
          requirementKey: binding.scope,
          vaultSecretRef: binding.secretId,
          status: binding.revokedAt ? 'invalid' as const : 'active' as const,
          lastValidatedAt: null,
          metadata: { migratedFromCredentialBindingId: binding.id },
          createdAt: binding.createdAt ?? migrationNow(),
          updatedAt: migrationNow(),
        };
        await tx.table('secretBindings').put(sb);
      }
    }

    // FK remapping: oauthTokens
    const allTokens = await tx.table('oauthTokens').toArray();
    for (const token of allTokens) {
      if (oldIdToNewInstanceId.has(token.skillId)) {
        await tx.table('oauthTokens').put({
          ...token,
          skillId: oldIdToNewInstanceId.get(token.skillId),
        });
      }
    }

    // FK remapping: installedSkillRecords
    const allInstalled = await tx.table('installedSkillRecords').toArray();
    for (const record of allInstalled) {
      if (oldIdToNewInstanceId.has(record.skillId)) {
        // Delete old record and insert new one since skillId is the primary key
        await tx.table('installedSkillRecords').delete(record.skillId);
        await tx.table('installedSkillRecords').put({
          ...record,
          skillId: oldIdToNewInstanceId.get(record.skillId),
        });
      }
    }
  },

  12: async (tx: Transaction) => {
    // Backfill artifact versioning fields
    const artifacts = await tx.table('skillWorkspaceArtifacts').toArray();
    for (const artifact of artifacts) {
      if (artifact.parentArtifactId === undefined) {
        await tx.table('skillWorkspaceArtifacts').put({
          ...artifact,
          parentArtifactId: null,
          version: 1,
          createdByRunId: null,
          createdByRole: null,
        });
      }
    }

    // Backfill workspace lockVersion
    const workspaces = await tx.table('skillWorkspaces').toArray();
    for (const ws of workspaces) {
      if (ws.lockVersion === undefined) {
        await tx.table('skillWorkspaces').put({
          ...ws,
          lockVersion: 0,
        });
      }
    }

    // Backfill workspace run reviewRequired
    const runs = await tx.table('workspaceRuns').toArray();
    for (const run of runs) {
      if (run.recovery && run.recovery.reviewRequired === undefined) {
        await tx.table('workspaceRuns').put({
          ...run,
          recovery: {
            ...run.recovery,
            reviewRequired: false,
          },
        });
      }
    }
  },
};
