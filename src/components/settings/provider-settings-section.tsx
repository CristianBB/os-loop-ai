'use client';

import { useState } from 'react';
import { useSettingsStore } from '@/stores/settings-store-context';
import { getModelsForVendor } from '@/lib/settings/provider-config-service';

const VENDORS = [
  { id: 'claude', label: 'Claude', recommended: true },
  { id: 'openai', label: 'OpenAI', recommended: false },
  { id: 'gemini', label: 'Gemini', recommended: false },
] as const;

export function ProviderSettingsSection() {
  return (
    <div className="space-y-6">
      {VENDORS.map((vendor) => (
        <ProviderCard key={vendor.id} vendorId={vendor.id} vendorLabel={vendor.label} recommended={vendor.recommended} />
      ))}
    </div>
  );
}

function ProviderCard({ vendorId, vendorLabel, recommended }: { vendorId: string; vendorLabel: string; recommended?: boolean }) {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const settings = useSettingsStore((s) => s.settings);
  const providerKeyStatus = useSettingsStore((s) => s.providerKeyStatus);
  const saveProviderApiKey = useSettingsStore((s) => s.saveProviderApiKey);
  const removeProviderApiKey = useSettingsStore((s) => s.removeProviderApiKey);
  const updateModel = useSettingsStore((s) => s.updateModel);

  const models = getModelsForVendor(vendorId);
  const hasKey = providerKeyStatus[vendorId] ?? false;
  const currentModel = settings?.defaultModelPerProvider[vendorId] ?? models[0]?.modelId ?? '';

  const handleSaveKey = async () => {
    if (!apiKeyInput.trim()) return;
    await saveProviderApiKey(vendorId, apiKeyInput);
    setApiKeyInput('');
  };

  return (
    <div
      data-testid={`provider-${vendorId}`}
      className="rounded-lg border border-border p-4 space-y-4"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{vendorLabel}</h3>
          {recommended && (
            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
              Recommended
            </span>
          )}
        </div>
        {hasKey && (
          <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900 dark:text-green-200">
            Configured
          </span>
        )}
      </div>

      <div>
        <label
          htmlFor={`${vendorId}-model`}
          className="block text-sm font-medium text-foreground"
        >
          Model
        </label>
        <select
          id={`${vendorId}-model`}
          value={currentModel}
          onChange={(e) => void updateModel(vendorId, e.target.value)}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        >
          {models.map((m) => (
            <option key={m.modelId} value={m.modelId}>
              {m.displayName}
            </option>
          ))}
        </select>
      </div>

      <div className="flex gap-2">
        <input
          type="password"
          placeholder="API key"
          value={apiKeyInput}
          onChange={(e) => setApiKeyInput(e.target.value)}
          className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
        <button
          type="button"
          onClick={() => void handleSaveKey()}
          className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Save key
        </button>
        {hasKey && (
          <button
            type="button"
            onClick={() => void removeProviderApiKey(vendorId)}
            className="rounded-md border border-destructive px-3 py-2 text-sm font-medium text-destructive hover:bg-destructive/10"
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
