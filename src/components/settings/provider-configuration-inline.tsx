'use client';

import { useState } from 'react';
import { useSettingsStore } from '@/stores/settings-store-context';
import { validateApiKey } from '@/lib/onboarding/onboarding-provider-validation-service';
import type { ProviderVendor } from '@/lib/providers/provider-config';

interface ProviderConfigurationInlineProps {
  vendor: ProviderVendor;
  onConfigured: () => void;
  onCancel: () => void;
}

const VENDOR_LABELS: Record<ProviderVendor, string> = {
  openai: 'OpenAI',
  gemini: 'Gemini',
  claude: 'Claude',
};

export function ProviderConfigurationInline({
  vendor,
  onConfigured,
  onCancel,
}: ProviderConfigurationInlineProps) {
  const saveProviderApiKey = useSettingsStore((s) => s.saveProviderApiKey);

  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim() || validating) return;

    setValidating(true);
    setError(null);

    const result = await validateApiKey(vendor, apiKey.trim());
    if (!result.valid) {
      setValidating(false);
      setError(result.error ?? 'Validation failed');
      return;
    }

    await saveProviderApiKey(vendor, apiKey.trim());
    setValidating(false);
    onConfigured();
  };

  return (
    <div
      className="rounded-lg border border-border bg-accent/30 p-4 space-y-3"
      data-testid="provider-config-inline"
    >
      <p className="text-sm font-medium text-foreground">
        Configure {VENDOR_LABELS[vendor]} API Key
      </p>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="relative">
          <input
            type={showKey ? 'text' : 'password'}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Enter your API key"
            className="w-full rounded-md border border-input bg-background px-3 py-2 pr-14 text-sm text-foreground placeholder:text-muted-foreground"
            autoComplete="off"
            data-testid="inline-api-key-input"
          />
          <button
            type="button"
            onClick={() => setShowKey(!showKey)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
          >
            {showKey ? 'Hide' : 'Show'}
          </button>
        </div>

        {error && (
          <p className="text-sm text-destructive" role="alert" data-testid="inline-config-error">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!apiKey.trim() || validating}
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            data-testid="inline-validate-button"
          >
            {validating ? 'Validating...' : 'Validate & Save'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-input px-3 py-2 text-sm font-medium text-foreground hover:bg-accent"
          >
            Cancel
          </button>
        </div>

        <p className="text-xs text-muted-foreground">
          Your key is encrypted and stored locally.
        </p>
      </form>
    </div>
  );
}
