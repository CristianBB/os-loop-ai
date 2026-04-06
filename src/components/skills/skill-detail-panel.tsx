'use client';

import { useMemo, useState, useCallback } from 'react';
import { useSkillStore, useSkillStoreApi } from '@/stores/skill-store-context';
import { SkillActionsBar } from './skill-actions-bar';
import { DraftEditor } from './draft-editor';
import { ValidationPanel } from './validation-panel';
import { ExecutionPanel } from './execution-panel';
import { TrustBadge } from './trust-badge';
import { UpdateIndicator } from './update-indicator';
import { CompatibilityIndicator } from './compatibility-indicator';
import { SkillStateBadge } from './skill-state-badge';
import { Button } from '@/components/ui/button';
import { SourceCodeViewer } from './source-code-viewer';
import { BindingSetupStatus } from './binding-setup-status';
import { VersionList } from './version-list';
import { InstanceList } from './instance-list';
import { InstanceDetail } from './instance-detail';
import { SkillWorkspaceList } from './skill-workspace-list';
import { CreateWorkspaceDialog } from './create-workspace-dialog';
import { WorkspaceDetailPanel } from './workspace-detail-panel';
import Link from 'next/link';
import { useBridgeStore } from '@/stores/bridge-store-context';
import type { UUIDv7 } from '@/types';

export function SkillDetailPanel() {
  const detailMode = useSkillStore((s) => s.detailMode);
  const activeSkillId = useSkillStore((s) => s.activeSkillId);
  const activeDefinitionId = useSkillStore((s) => s.activeDefinitionId);
  const packages = useSkillStore((s) => s.packages);

  // New domain model takes priority
  if (activeDefinitionId && detailMode === 'skill') {
    return <FamilyDetailView />;
  }

  if (detailMode === 'skill') {
    const selectedPackage = packages.find((pkg) => pkg.id === activeSkillId);
    if (!selectedPackage) return null;

    if (selectedPackage.lifecycleState === 'draft') {
      return <DraftDetailView />;
    }
    return <PackageDetailView />;
  }
  if (detailMode === 'marketplace') {
    return <MarketplaceDetailView />;
  }

  return (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      Select a skill to view details
    </div>
  );
}

function FamilyDetailView() {
  const detail = useSkillStore((s) => s.selectedFamilyDetail);
  const installedRecords = useSkillStore((s) => s.installedRecords);
  const marketplaceInstallLoading = useSkillStore((s) => s.marketplaceInstallLoading);
  const storeApi = useSkillStoreApi();
  const bridgeConnected = useBridgeStore((s) => s.activationState === 'connected');
  const [selectedInstanceId, setSelectedInstanceId] = useState<UUIDv7 | null>(null);
  const [workspaceDialogOpen, setWorkspaceDialogOpen] = useState(false);

  if (!detail) {
    return <div className="p-4 text-sm text-muted-foreground">Loading family details...</div>;
  }

  const { family, versions, instances } = detail;
  const bridgeBlocked = family.bridgeRequirement === 'required' && !bridgeConnected;
  const selectedInstance = selectedInstanceId
    ? instances.find((i) => i.skillInstanceId === selectedInstanceId)
    : null;

  // Draft family — show draft editing experience
  if (family.lifecycleStatus === 'draft') {
    return (
      <div className="space-y-4 p-4">
        <SkillActionsBar />
        <DraftEditor />
        <div className="border-t pt-4">
          <h3 className="mb-2 text-sm font-semibold">Validation</h3>
          <ValidationPanel />
        </div>
        <div className="border-t pt-4">
          <h3 className="mb-2 text-sm font-semibold">Test Execution</h3>
          <ExecutionPanel />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4">
      <SkillActionsBar />

      <div className="rounded-lg border p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{family.displayName}</h2>
            <p className="text-xs text-muted-foreground">
              {family.slug} &middot; {family.sourceType}
              {family.latestVersion && ` &middot; v${family.latestVersion}`}
            </p>
          </div>
          <SkillStateBadge state={family.lifecycleStatus} />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{family.description}</p>

        {family.sourceType === 'marketplace' && (
          <MarketplaceUpdateSection
            skillDefinitionId={family.skillDefinitionId}
            installedRecords={installedRecords}
            loading={marketplaceInstallLoading}
            storeApi={storeApi}
          />
        )}

        {family.hasViews && (
          <div className="mt-3">
            <Link href={`/skill/${family.skillDefinitionId}`}>
              <Button size="sm" disabled={bridgeBlocked}>Open</Button>
            </Link>
          </div>
        )}
      </div>

      {bridgeBlocked && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950">
          <p className="text-sm font-medium text-red-900 dark:text-red-100">
            Bridge Required
          </p>
          <p className="mt-1 text-sm text-red-700 dark:text-red-300">
            This skill requires the OS Loop Bridge. Install and connect it before continuing.
          </p>
        </div>
      )}

      <details open>
        <summary className="cursor-pointer text-sm font-semibold">
          Versions ({versions.length})
        </summary>
        <div className="mt-3">
          <VersionList versions={versions} />
        </div>
      </details>

      <details open>
        <summary className="cursor-pointer text-sm font-semibold">
          Instances ({instances.length})
        </summary>
        <div className="mt-3">
          <InstanceList
            instances={instances}
            selectedInstanceId={selectedInstanceId}
            onSelect={setSelectedInstanceId}
          />
        </div>
      </details>

      {selectedInstance && (
        <div className="border-t pt-4">
          <h3 className="mb-2 text-sm font-semibold">Instance Detail</h3>
          <InstanceDetail instance={selectedInstance} versions={versions} />
        </div>
      )}

      {family.workspaceSupport && family.workspaceSupport !== 'none' && (
        <>
          <details open>
            <summary className="cursor-pointer text-sm font-semibold">
              Workspaces
            </summary>
            <div className="mt-3">
              <div className="mb-2">
                <Button size="sm" variant="outline" disabled={bridgeBlocked} onClick={() => setWorkspaceDialogOpen(true)}>
                  New Workspace
                </Button>
              </div>
              <SkillWorkspaceList skillId={family.skillDefinitionId} />
            </div>
          </details>

          <WorkspaceDetailPanel />

          <CreateWorkspaceDialog
            skillId={family.skillDefinitionId}
            open={workspaceDialogOpen}
            onOpenChange={setWorkspaceDialogOpen}
          />
        </>
      )}
    </div>
  );
}

function DraftDetailView() {
  return (
    <div className="space-y-4 p-4">
      <SkillActionsBar />
      <DraftEditor />
      <div className="border-t pt-4">
        <h3 className="mb-2 text-sm font-semibold">Validation</h3>
        <ValidationPanel />
      </div>
      <div className="border-t pt-4">
        <h3 className="mb-2 text-sm font-semibold">Test Execution</h3>
        <ExecutionPanel />
      </div>
    </div>
  );
}

function PackageDetailView() {
  const activeSkillId = useSkillStore((s) => s.activeSkillId);
  const packages = useSkillStore((s) => s.packages);
  const installedRecords = useSkillStore((s) => s.installedRecords);
  const packageConfigErrors = useSkillStore((s) => s.packageConfigErrors);
  const storeApi = useSkillStoreApi();

  const selectedPackage = packages.find((pkg) => pkg.id === activeSkillId);
  const installedRecord = selectedPackage
    ? installedRecords.find((record) => record.skillId === selectedPackage.id)
    : null;

  const marketplaceInstallLoading = useSkillStore((s) => s.marketplaceInstallLoading);
  const [configDraft, setConfigDraft] = useState<Record<string, unknown>>({});

  if (!selectedPackage) {
    return null;
  }

  const manifest = selectedPackage.manifest;
  const compatibilityStatus = selectedPackage.lifecycleState === 'incompatible'
    ? 'incompatible'
    : 'compatible';

  return (
    <div className="space-y-4 p-4">
      <SkillActionsBar />

      <div className="rounded-lg border p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{selectedPackage.name}</h2>
            <p className="text-xs text-muted-foreground">v{selectedPackage.version} &middot; {selectedPackage.sourceType}</p>
          </div>
          <SkillStateBadge state={selectedPackage.lifecycleState} />
        </div>

        <p className="mt-2 text-sm text-muted-foreground">{selectedPackage.description}</p>

        <div className="mt-4 space-y-3">
          {selectedPackage.trustMetadata && <TrustBadge trust={selectedPackage.trustMetadata} />}

          {installedRecord && installedRecord.latestVersion && (
            <UpdateIndicator
              currentVersion={selectedPackage.version}
              latestVersion={installedRecord.latestVersion}
              onUpdate={() => storeApi.getState().updateMarketplaceSkill(selectedPackage.id)}
              loading={marketplaceInstallLoading}
            />
          )}

          <CompatibilityIndicator status={compatibilityStatus} />
        </div>
      </div>

      {manifest?.requiredBindings && manifest.requiredBindings.length > 0 &&
        ['ready', 'installed', 'configured', 'update_available'].includes(selectedPackage.lifecycleState) && (
        <BindingSetupStatus
          skillId={selectedPackage.id}
          requiredBindings={manifest.requiredBindings}
        />
      )}

      {manifest && (
        <details open>
          <summary className="cursor-pointer text-sm font-semibold">Manifest</summary>
          <div className="mt-3 rounded-lg border p-4 space-y-4">
            {manifest.capabilities && manifest.capabilities.length > 0 && (
              <div>
                <h4 className="text-xs font-medium">Capabilities</h4>
                <p className="mt-1 text-xs text-muted-foreground">
                  {manifest.capabilities.join(', ')}
                </p>
              </div>
            )}

            {manifest.permissions && manifest.permissions.length > 0 && (
              <div>
                <h4 className="text-xs font-medium">Permissions</h4>
                <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                  {manifest.permissions.map((perm, i) => (
                    <li key={i}>
                      <span className="font-medium">{perm.kind}</span>
                      {perm.scope ? ` (${perm.scope})` : ''} &mdash; {perm.description}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {manifest.oauth && manifest.oauth.length > 0 && (
              <div>
                <h4 className="text-xs font-medium">OAuth Providers</h4>
                <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                  {manifest.oauth.map((o, i) => (
                    <li key={i}>
                      <span className="font-medium">{o.displayName}</span> ({o.providerId})
                      <br />
                      <span className="text-muted-foreground/70">
                        Grant: {o.grantType} &middot; Scopes: {o.scopes.join(', ') || 'none'}
                        {o.pkceRequired ? ' &middot; PKCE' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {manifest.llmUsage && manifest.llmUsage.length > 0 && (
              <div>
                <h4 className="text-xs font-medium">LLM Usage</h4>
                <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                  {manifest.llmUsage.map((u, i) => (
                    <li key={i}>
                      <span className="font-medium">{u.purposeId}</span> ({u.kind})
                      {u.description ? ` — ${u.description}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {manifest.wasm && manifest.wasm.length > 0 && (
              <div>
                <h4 className="text-xs font-medium">WASM Modules</h4>
                <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                  {manifest.wasm.map((w, i) => (
                    <li key={i}>
                      <span className="font-medium">{w.moduleId}</span> ({w.sourceKind})
                      &middot; Exports: {w.exports.join(', ')}
                      &middot; Memory: {w.memoryLimitMB}MB
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {manifest.tools && manifest.tools.length > 0 && (
              <div>
                <h4 className="text-xs font-medium">Tools</h4>
                <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                  {manifest.tools.map((t, i) => (
                    <li key={i}>
                      <span className="font-medium">{t.name}</span> — {t.description}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {manifest.lifecycleHooks && manifest.lifecycleHooks.length > 0 && (
              <div>
                <h4 className="text-xs font-medium">Lifecycle Hooks</h4>
                <p className="mt-1 text-xs text-muted-foreground">
                  {manifest.lifecycleHooks.join(', ')}
                </p>
              </div>
            )}

            {manifest.sandbox && (
              <div>
                <h4 className="text-xs font-medium">Sandbox</h4>
                <p className="mt-1 text-xs text-muted-foreground">
                  Isolation: {manifest.sandbox.isolation}
                  &middot; Max execution: {manifest.sandbox.maxExecutionMs}ms
                  &middot; Max memory: {manifest.sandbox.maxMemoryMB}MB
                </p>
                {manifest.sandbox.networkRules && manifest.sandbox.networkRules.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                    {manifest.sandbox.networkRules.map((r, i) => (
                      <li key={i}>
                        {r.methods.join(',')} {r.urlPattern} — {r.description}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {manifest.inputSchema && Object.keys(manifest.inputSchema).length > 0 && (
              <div>
                <h4 className="text-xs font-medium">Input Schema</h4>
                <pre className="mt-1 max-h-32 overflow-auto rounded border bg-muted/50 p-2 font-mono text-xs">
                  {JSON.stringify(manifest.inputSchema, null, 2)}
                </pre>
              </div>
            )}

            {manifest.outputSchema && Object.keys(manifest.outputSchema).length > 0 && (
              <div>
                <h4 className="text-xs font-medium">Output Schema</h4>
                <pre className="mt-1 max-h-32 overflow-auto rounded border bg-muted/50 p-2 font-mono text-xs">
                  {JSON.stringify(manifest.outputSchema, null, 2)}
                </pre>
              </div>
            )}

            {manifest.compatibilityRequirements && manifest.compatibilityRequirements.length > 0 && (
              <div>
                <h4 className="text-xs font-medium">Compatibility Requirements</h4>
                <p className="mt-1 text-xs text-muted-foreground">
                  {manifest.compatibilityRequirements.join(', ')}
                </p>
              </div>
            )}
          </div>
        </details>
      )}

      {selectedPackage.moduleSource && (
        <SourceCodeViewer source={selectedPackage.moduleSource} title="Module Source" />
      )}

      {selectedPackage.configSchema && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold">Config Schema</summary>
          <div className="mt-3">
            <pre className="max-h-48 overflow-auto rounded-md border bg-muted/50 px-3 py-2 font-mono text-xs">
              {JSON.stringify(selectedPackage.configSchema, null, 2)}
            </pre>
          </div>
        </details>
      )}

      {selectedPackage.configSchema && (
        <div className="rounded-lg border p-4">
          <h3 className="text-base font-semibold">Skill Setup</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Configure required fields before using this skill.
          </p>

          <SkillSetupForm
            schema={selectedPackage.configSchema}
            value={configDraft}
            onChange={setConfigDraft}
          />

          {packageConfigErrors.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-red-600">
              {packageConfigErrors.map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
          )}

          <div className="mt-4">
            <Button
              size="sm"
              onClick={() => storeApi.getState().savePackageConfig(selectedPackage.id, configDraft)}
            >
              Save Configuration
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function MarketplaceDetailView() {
  const selectedRef = useSkillStore((s) => s.selectedMarketplaceSkillRef);
  const marketplaceInstallPlan = useSkillStore((s) => s.marketplaceInstallPlan);
  const marketplaceDetailLoading = useSkillStore((s) => s.marketplaceDetailLoading);
  const marketplaceInstallLoading = useSkillStore((s) => s.marketplaceInstallLoading);
  const storeApi = useSkillStoreApi();

  if (!selectedRef) {
    return null;
  }

  if (marketplaceDetailLoading) {
    return <div className="p-4 text-sm text-muted-foreground">Loading skill details...</div>;
  }

  if (!marketplaceInstallPlan) {
    return <div className="p-4 text-sm text-muted-foreground">No marketplace detail loaded.</div>;
  }

  return (
    <div className="space-y-4 p-4">
      <div className="rounded-lg border p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{selectedRef.title}</h2>
            <p className="text-xs text-muted-foreground">
              v{selectedRef.version} by {selectedRef.publisher.name}
            </p>
          </div>
        </div>

        <p className="mt-2 text-sm text-muted-foreground">{selectedRef.shortDescription}</p>

        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <span>Source: {selectedRef.sourceRepositoryLabel}</span>
        </div>
        {selectedRef.sourceRepositoryUrl && (
          <a
            href={selectedRef.sourceRepositoryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 block text-xs text-muted-foreground underline"
          >
            {selectedRef.sourceRepositoryUrl}
          </a>
        )}

        {marketplaceInstallPlan.trustReport && (
          <div className="mt-2">
            <TrustBadge
              trust={{
                verified: marketplaceInstallPlan.trustReport.verified,
                lastAuditedAt: marketplaceInstallPlan.trustReport.lastAuditedAt,
                securityStatus: marketplaceInstallPlan.trustReport.securityStatus,
                repositoryStars: marketplaceInstallPlan.trustReport.repositoryStars,
                lastCommitAt: marketplaceInstallPlan.trustReport.lastCommitAt,
                isOfficial: marketplaceInstallPlan.trustReport.isOfficial,
              }}
            />
          </div>
        )}

        <div className="mt-4 space-y-3">
          <CompatibilityIndicator
            status={marketplaceInstallPlan.compatibilityReport.status}
            warnings={marketplaceInstallPlan.compatibilityReport.warnings}
            blockers={marketplaceInstallPlan.compatibilityReport.blockers}
          />

          <h3 className="text-sm font-semibold">Required Permissions</h3>
          {marketplaceInstallPlan.requiredPermissions.length > 0 ? (
            <ul className="space-y-1 text-xs text-muted-foreground">
              {marketplaceInstallPlan.requiredPermissions.map((permission, index) => (
                <li key={index}>{permission}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">No required permissions.</p>
          )}

          <h3 className="text-sm font-semibold">Required Bindings</h3>
          {marketplaceInstallPlan.requiredBindings.length > 0 ? (
            <ul className="space-y-1 text-xs text-muted-foreground">
              {marketplaceInstallPlan.requiredBindings.map((binding, index) => (
                <li key={index}>{binding}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">No required bindings.</p>
          )}
        </div>

        <div className="mt-4 flex gap-2">
          <Button
            size="sm"
            disabled={marketplaceInstallLoading}
            onClick={() => storeApi.getState().installMarketplaceSkill(selectedRef.sourceRepositoryId, selectedRef.skillSlug)}
          >
            {marketplaceInstallLoading ? 'Installing...' : 'Install'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await storeApi.getState().installMarketplaceSkill(selectedRef.sourceRepositoryId, selectedRef.skillSlug);
              const packages = storeApi.getState().packages;
              const installed = packages[packages.length - 1];
              if (installed) {
                await storeApi.getState().forkSkill(installed.id);
              }
            }}
          >
            Fork to Local
          </Button>
        </div>
      </div>
    </div>
  );
}

function MarketplaceUpdateSection({
  skillDefinitionId,
  installedRecords,
  loading,
  storeApi,
}: {
  skillDefinitionId: UUIDv7;
  installedRecords: import('@/types').InstalledSkillRecord[];
  loading: boolean;
  storeApi: ReturnType<typeof useSkillStoreApi>;
}) {
  const [checking, setChecking] = useState(false);
  const installed = installedRecords.find((r) => r.skillId === skillDefinitionId);
  const hasUpdate = installed && installed.latestVersion && installed.installedVersion !== installed.latestVersion;

  const handleCheckForUpdates = useCallback(async () => {
    setChecking(true);
    try {
      await storeApi.getState().checkForUpdates();
    } finally {
      setChecking(false);
    }
  }, [storeApi]);

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {hasUpdate ? (
        <UpdateIndicator
          currentVersion={installed.installedVersion}
          latestVersion={installed.latestVersion!}
          onUpdate={() => storeApi.getState().updateMarketplaceSkill(skillDefinitionId)}
          loading={loading}
        />
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={checking || loading}
          onClick={handleCheckForUpdates}
        >
          {checking ? 'Checking...' : 'Check for updates'}
        </Button>
      )}
    </div>
  );
}

function SkillSetupForm({
  schema,
  value,
  onChange,
}: {
  schema: Record<string, unknown>;
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}) {
  const fields = useMemo(() => {
    const typedSchema = schema as {
      properties?: Record<string, { type?: string; title?: string; enum?: string[]; default?: unknown }>;
    };
    return Object.entries(typedSchema.properties ?? {});
  }, [schema]);

  return (
    <div className="mt-4 space-y-3">
      {fields.map(([key, fieldSchema]) => {
        const label = fieldSchema.title ?? key;
        const currentValue = value[key] ?? fieldSchema.default;

        if (Array.isArray(fieldSchema.enum) && fieldSchema.enum.length > 0) {
          return (
            <div key={key}>
              <label htmlFor={`setup-${key}`} className="block text-sm font-medium">
                {label}
              </label>
              <select
                id={`setup-${key}`}
                value={String(currentValue ?? '')}
                onChange={(event) => onChange({ ...value, [key]: event.target.value })}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {fieldSchema.enum.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
            </div>
          );
        }

        if (fieldSchema.type === 'boolean') {
          return (
            <div key={key} className="flex items-center gap-2">
              <input
                id={`setup-${key}`}
                type="checkbox"
                checked={Boolean(currentValue)}
                onChange={(event) => onChange({ ...value, [key]: event.target.checked })}
              />
              <label htmlFor={`setup-${key}`} className="text-sm font-medium">
                {label}
              </label>
            </div>
          );
        }

        return (
          <div key={key}>
            <label htmlFor={`setup-${key}`} className="block text-sm font-medium">
              {label}
            </label>
            <input
              id={`setup-${key}`}
              type={fieldSchema.type === 'number' ? 'number' : 'text'}
              value={String(currentValue ?? '')}
              onChange={(event) => {
                const nextValue = fieldSchema.type === 'number'
                  ? Number(event.target.value)
                  : event.target.value;
                onChange({ ...value, [key]: nextValue });
              }}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </div>
        );
      })}
    </div>
  );
}
