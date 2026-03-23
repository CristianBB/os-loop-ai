'use client';

import { useMemo, useState } from 'react';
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

export function SkillDetailPanel() {
  const detailMode = useSkillStore((s) => s.detailMode);

  if (detailMode === 'draft') {
    return <DraftDetailView />;
  }
  if (detailMode === 'package') {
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
  const activePackageId = useSkillStore((s) => s.activePackageId);
  const packages = useSkillStore((s) => s.packages);
  const installedRecords = useSkillStore((s) => s.installedRecords);
  const packageConfigErrors = useSkillStore((s) => s.packageConfigErrors);
  const storeApi = useSkillStoreApi();

  const selectedPackage = packages.find((pkg) => pkg.id === activePackageId);
  const installedRecord = selectedPackage
    ? installedRecords.find((record) => record.skillId === selectedPackage.id)
    : null;

  const [configDraft, setConfigDraft] = useState<Record<string, unknown>>({});

  if (!selectedPackage) {
    return null;
  }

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
            <p className="text-xs text-muted-foreground">v{selectedPackage.version}</p>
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
              onUpdate={() => undefined}
            />
          )}

          <CompatibilityIndicator status={compatibilityStatus} />
        </div>
      </div>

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
