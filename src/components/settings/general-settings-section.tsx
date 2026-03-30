'use client';

import { useState, useRef, useEffect } from 'react';
import { useSettingsStore } from '@/stores/settings-store-context';
import { getModelsForVendor } from '@/lib/settings/provider-config-service';
import { SUPPORTED_LANGUAGES } from '@/lib/settings/supported-languages';
import { ProviderConfigurationInline } from './provider-configuration-inline';
import type { ProviderVendor } from '@/lib/providers/provider-config';

const PROVIDERS = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'gemini', label: 'Gemini' },
  { value: 'claude', label: 'Claude' },
] as const;

export function GeneralSettingsSection() {
  const settings = useSettingsStore((s) => s.settings);
  const updateProvider = useSettingsStore((s) => s.updateProvider);
  const completePendingProviderSwitch = useSettingsStore((s) => s.completePendingProviderSwitch);
  const cancelPendingProviderSwitch = useSettingsStore((s) => s.cancelPendingProviderSwitch);
  const updateModel = useSettingsStore((s) => s.updateModel);
  const updatePreferredLanguage = useSettingsStore((s) => s.updatePreferredLanguage);
  const validationErrors = useSettingsStore((s) => s.validationErrors);
  const providerKeyStatus = useSettingsStore((s) => s.providerKeyStatus);
  const pendingProviderSwitch = useSettingsStore((s) => s.pendingProviderSwitch);
  const checkProviderApiKeys = useSettingsStore((s) => s.checkProviderApiKeys);
  const saveProviderApiKey = useSettingsStore((s) => s.saveProviderApiKey);
  const removeProviderApiKey = useSettingsStore((s) => s.removeProviderApiKey);
  const exportWorkspace = useSettingsStore((s) => s.exportWorkspace);
  const importWorkspace = useSettingsStore((s) => s.importWorkspace);

  const [showChangeApiKey, setShowChangeApiKey] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void checkProviderApiKeys();
  }, [checkProviderApiKeys]);

  if (!settings) return null;

  const currentProvider = settings.defaultProvider;
  const models = getModelsForVendor(currentProvider);
  const currentModel = settings.defaultModelPerProvider[currentProvider] ?? settings.model;
  const isProviderConfigured = providerKeyStatus[currentProvider] ?? false;

  const handleProviderChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setShowChangeApiKey(false);
    void updateProvider(e.target.value);
  };

  const handleProviderConfigured = () => {
    void completePendingProviderSwitch();
    setShowChangeApiKey(false);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await exportWorkspace();
      const date = new Date().toISOString().split('T')[0];
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `osloop-backup-${date}.osloop`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const handleImportClick = () => {
    importInputRef.current?.click();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const confirmed = window.confirm(
      'Importing a workspace will replace ALL current data. This action cannot be undone. Continue?',
    );
    if (!confirmed) {
      e.target.value = '';
      return;
    }

    setImporting(true);
    setImportError(null);
    try {
      await importWorkspace(file);
      window.location.reload();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-8">
      {/* Provider & Model */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide">
          Provider & Model
        </h3>

        <div>
          <label htmlFor="default-provider" className="block text-sm font-medium text-foreground">
            Default provider
          </label>
          <div className="flex items-center gap-2 mt-1">
            <select
              id="default-provider"
              value={pendingProviderSwitch ?? currentProvider}
              onChange={handleProviderChange}
              className="block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            >
              {PROVIDERS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            {isProviderConfigured && !pendingProviderSwitch && (
              <span
                className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900 dark:text-green-200"
                data-testid="provider-configured-badge"
              >
                Configured
              </span>
            )}
            {!isProviderConfigured && !pendingProviderSwitch && (
              <span
                className="shrink-0 rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200"
                data-testid="provider-not-configured-badge"
              >
                Not configured
              </span>
            )}
          </div>
        </div>

        {/* Inline config for pending provider switch */}
        {pendingProviderSwitch && (
          <ProviderConfigurationInline
            vendor={pendingProviderSwitch as ProviderVendor}
            onConfigured={handleProviderConfigured}
            onCancel={() => cancelPendingProviderSwitch()}
          />
        )}

        {/* Model selector */}
        {!pendingProviderSwitch && (
          <div>
            <label htmlFor="default-model" className="block text-sm font-medium text-foreground">
              Default model
            </label>
            <select
              id="default-model"
              value={currentModel}
              onChange={(e) => void updateModel(currentProvider, e.target.value)}
              className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            >
              {models.map((m) => (
                <option key={m.modelId} value={m.modelId}>
                  {m.displayName}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* API Key management for configured provider */}
        {!pendingProviderSwitch && isProviderConfigured && (
          <div className="flex gap-2">
            {!showChangeApiKey ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowChangeApiKey(true)}
                  className="rounded-md border border-input px-3 py-1.5 text-sm font-medium text-foreground hover:bg-accent"
                  data-testid="change-api-key-button"
                >
                  Change API Key
                </button>
                <button
                  type="button"
                  onClick={() => void removeProviderApiKey(currentProvider)}
                  className="rounded-md border border-destructive px-3 py-1.5 text-sm font-medium text-destructive hover:bg-destructive/10"
                  data-testid="remove-api-key-button"
                >
                  Remove API Key
                </button>
              </>
            ) : (
              <ProviderConfigurationInline
                vendor={currentProvider as ProviderVendor}
                onConfigured={() => setShowChangeApiKey(false)}
                onCancel={() => setShowChangeApiKey(false)}
              />
            )}
          </div>
        )}

        {/* Inline config for unconfigured current provider (not a pending switch) */}
        {!pendingProviderSwitch && !isProviderConfigured && (
          <ProviderConfigurationInline
            vendor={currentProvider as ProviderVendor}
            onConfigured={() => void checkProviderApiKeys()}
            onCancel={() => {}}
          />
        )}
      </section>

      <hr className="border-border" />

      {/* Language */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide">
          Language
        </h3>
        <div>
          <label htmlFor="preferred-language" className="block text-sm font-medium text-foreground">
            Preferred language
          </label>
          <select
            id="preferred-language"
            value={settings.preferredLanguage}
            onChange={(e) => void updatePreferredLanguage(e.target.value)}
            className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      <hr className="border-border" />

      {/* Backup & Restore */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide">
          Backup & Restore
        </h3>
        <p className="text-sm text-muted-foreground">
          Export your entire workspace including conversations, memories, settings, and encrypted API keys.
          Import a backup to restore all data.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={exporting}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            data-testid="export-workspace-button"
          >
            {exporting ? 'Exporting...' : 'Export Workspace'}
          </button>
          <button
            type="button"
            onClick={handleImportClick}
            disabled={importing}
            className="rounded-md border border-input px-4 py-2 text-sm font-medium text-foreground hover:bg-accent disabled:opacity-50"
            data-testid="import-workspace-button"
          >
            {importing ? 'Importing...' : 'Import Workspace'}
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".osloop"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
            data-testid="import-file-input"
          />
        </div>
        {importError && (
          <p className="text-sm text-destructive" role="alert">
            {importError}
          </p>
        )}
      </section>

      {/* Validation errors */}
      {validationErrors.length > 0 && (
        <div className="rounded-md bg-destructive/10 p-3" role="alert">
          {validationErrors.map((err, i) => (
            <p key={i} className="text-sm text-destructive">
              {err}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
