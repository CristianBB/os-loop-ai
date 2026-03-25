'use client';

import { useSettingsStore } from '@/stores/settings-store-context';
import { getModelsForVendor } from '@/lib/settings/provider-config-service';

const PROVIDERS = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'gemini', label: 'Gemini' },
  { value: 'claude', label: 'Claude' },
] as const;

export function GeneralSettingsSection() {
  const settings = useSettingsStore((s) => s.settings);
  const updateProvider = useSettingsStore((s) => s.updateProvider);
  const updateModel = useSettingsStore((s) => s.updateModel);
  const validationErrors = useSettingsStore((s) => s.validationErrors);

  if (!settings) return null;

  const currentProvider = settings.defaultProvider;
  const models = getModelsForVendor(currentProvider);
  const currentModel = settings.defaultModelPerProvider[currentProvider] ?? settings.model;

  return (
    <div className="space-y-6">
      <div>
        <label htmlFor="default-provider" className="block text-sm font-medium text-foreground">
          Default provider
        </label>
        <select
          id="default-provider"
          value={currentProvider}
          onChange={(e) => void updateProvider(e.target.value)}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        >
          {PROVIDERS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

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

      <div>
        <label htmlFor="preferred-language" className="block text-sm font-medium text-foreground">
          Preferred language
        </label>
        <input
          id="preferred-language"
          type="text"
          value={settings.preferredLanguage}
          readOnly
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
      </div>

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
