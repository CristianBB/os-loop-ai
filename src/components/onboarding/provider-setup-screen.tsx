'use client';

import { useState } from 'react';
import { useOnboardingStore } from '@/stores/onboarding-store-context';
import { Button } from '@/components/ui/button';
import type { ProviderVendor } from '@/lib/providers/provider-config';

const PROVIDERS: Array<{
  vendor: ProviderVendor;
  name: string;
  description: string;
  color: string;
  recommended?: boolean;
}> = [
  {
    vendor: 'claude',
    name: 'Anthropic Claude',
    description: 'Claude Sonnet, Claude Haiku',
    color: 'border-orange-500/50 bg-orange-500/5',
    recommended: true,
  },
  {
    vendor: 'openai',
    name: 'OpenAI',
    description: 'GPT-4o, GPT-4o Mini',
    color: 'border-green-500/50 bg-green-500/5',
  },
  {
    vendor: 'gemini',
    name: 'Google Gemini',
    description: 'Gemini 1.5 Pro, Gemini 1.5 Flash',
    color: 'border-blue-500/50 bg-blue-500/5',
  },
];

export function ProviderSetupScreen() {
  const configureProvider = useOnboardingStore((s) => s.configureProvider);
  const providerValidating = useOnboardingStore((s) => s.providerValidating);
  const providerError = useOnboardingStore((s) => s.providerError);

  const [selectedVendor, setSelectedVendor] = useState<ProviderVendor | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVendor || !apiKey.trim()) return;
    await configureProvider(selectedVendor, apiKey.trim());
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-background to-accent/10 p-4 sm:p-8">
      <div className="mx-auto max-w-lg space-y-8 motion-safe:animate-[fade-in_400ms_ease-out]">
        <div className="text-center space-y-2">
          <h2 className="text-2xl font-bold text-foreground">
            Choose your AI provider
          </h2>
          <p className="text-sm text-muted-foreground">
            Select a provider and enter your API key. It&#39;s stored locally in your encrypted vault.
          </p>
        </div>

        <div className="space-y-3" role="radiogroup" aria-label="Select a provider">
          {PROVIDERS.map((p) => (
            <button
              key={p.vendor}
              type="button"
              role="radio"
              aria-checked={selectedVendor === p.vendor}
              onClick={() => {
                setSelectedVendor(p.vendor);
                setApiKey('');
              }}
              className={`w-full rounded-lg border-2 p-4 text-left transition-all duration-200 hover:scale-[1.01] hover:shadow-sm active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                selectedVendor === p.vendor
                  ? `${p.color} ring-2 ring-primary/30 shadow-sm`
                  : 'border-border bg-card hover:border-muted-foreground/30'
              }`}
              data-testid={`provider-card-${p.vendor}`}
            >
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">{p.name}</span>
                {p.recommended && (
                  <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                    Recommended
                  </span>
                )}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">{p.description}</div>
            </button>
          ))}
        </div>

        {selectedVendor && (
          <form onSubmit={handleSubmit} className="space-y-4 motion-safe:animate-[fade-in-up_300ms_ease-out]">
            <div className="space-y-2">
              <label
                htmlFor="api-key-input"
                className="text-sm font-medium text-foreground"
              >
                API Key for {PROVIDERS.find((p) => p.vendor === selectedVendor)?.name}
              </label>
              <div className="relative">
                <input
                  id="api-key-input"
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Enter your API key"
                  className="w-full rounded-lg border border-input bg-background px-4 py-3 pr-16 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  autoComplete="off"
                  data-testid="api-key-input"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  data-testid="toggle-key-visibility"
                >
                  {showKey ? 'Hide' : 'Show'}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                Your key is encrypted and stored locally.
              </p>
            </div>

            {providerError && (
              <div
                className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive motion-safe:animate-[fade-in-up_300ms_ease-out]"
                data-testid="provider-error"
                role="alert"
              >
                {providerError}
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              className="w-full active:scale-[0.98] transition-transform duration-150"
              disabled={!apiKey.trim() || providerValidating}
              data-testid="validate-button"
            >
              {providerValidating ? 'Validating...' : 'Validate & Continue'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
