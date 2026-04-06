'use client';

import { useMemo, useState, useCallback } from 'react';
import { useVaultStore } from '@/stores/vault-store-context';
import { useSkillStoreApi } from '@/stores/skill-store-context';
import { CreateBindingDialog } from '@/components/skills/create-binding-dialog';
import type { SkillSetupRequiredPayload, SkillSetupOAuthProvider } from '@/types/events';
import type { UUIDv7 } from '@/types';

interface SkillSetupCardProps {
  payload: SkillSetupRequiredPayload;
}

type OAuthStatus = 'idle' | 'authorizing' | 'authorized' | 'error';

export function SkillSetupCard({ payload }: SkillSetupCardProps) {
  const bindings = useVaultStore((s) => s.bindings);
  const skillStoreApi = useSkillStoreApi();
  const [configureBinding, setConfigureBinding] = useState<{
    name: string;
    scope: string;
    description: string;
  } | null>(null);

  const [oauthStatuses, setOauthStatuses] = useState<Record<string, OAuthStatus>>({});
  const [oauthError, setOauthError] = useState<string | null>(null);

  const statuses = useMemo(() => {
    return payload.requiredBindings.map((rb) => {
      const configured = bindings.some(
        (b) =>
          b.targetType === 'skill' &&
          b.targetId === payload.skillId &&
          b.scope === rb.scope &&
          b.revokedAt === null,
      );
      return { ...rb, configured };
    });
  }, [payload, bindings]);

  const configuredCount = statuses.filter((s) => s.configured).length;
  const allBindingsConfigured = statuses.every((s) => s.configured || !s.required);

  // Determine which OAuth providers have their credential bindings ready
  const oauthProviderStatuses = useMemo(() => {
    if (!payload.oauthProviders?.length) return [];

    return payload.oauthProviders.map((provider) => {
      const clientIdReady = statuses.some(
        (s) => s.scope === provider.clientIdBinding && s.configured,
      );
      const clientSecretReady = !provider.clientSecretBinding || statuses.some(
        (s) => s.scope === provider.clientSecretBinding && s.configured,
      );
      return {
        ...provider,
        credentialsReady: clientIdReady && clientSecretReady,
      };
    });
  }, [payload.oauthProviders, statuses]);

  const allOAuthAuthorized = oauthProviderStatuses.length === 0 ||
    oauthProviderStatuses.every((p) => oauthStatuses[p.providerId] === 'authorized');

  const allConfigured = allBindingsConfigured && allOAuthAuthorized;

  const handleAuthorize = useCallback(async (provider: SkillSetupOAuthProvider) => {
    setOauthStatuses((prev) => ({ ...prev, [provider.providerId]: 'authorizing' }));
    setOauthError(null);
    try {
      // Pass only the SkillSetupOAuthProvider fields, stripping any UI-added properties
      const { providerId, displayName, grantType, authorizationUrl, tokenUrl, scopes, pkceRequired, clientIdBinding, clientSecretBinding, redirectPath } = provider;
      await skillStoreApi.getState().authorizeOAuth(payload.skillId as UUIDv7, {
        providerId, displayName, grantType, authorizationUrl, tokenUrl, scopes, pkceRequired, clientIdBinding, clientSecretBinding, redirectPath,
      });
      setOauthStatuses((prev) => ({ ...prev, [provider.providerId]: 'authorized' }));
    } catch (err) {
      setOauthStatuses((prev) => ({ ...prev, [provider.providerId]: 'error' }));
      setOauthError(err instanceof Error ? err.message : 'Authorization failed');
    }
  }, [skillStoreApi, payload.skillId]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <KeyIcon className="h-3 w-3 shrink-0 text-amber-500" />
        <span className="font-medium">{payload.skillName}</span>
        <span className="text-xs text-muted-foreground">
          {allConfigured ? 'ready' : 'setup needed'}
        </span>
      </div>

      {!allConfigured && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          This skill requires vault secrets to function. Configure them below:
        </p>
      )}

      <ul className="space-y-1.5">
        {statuses.map((status) => (
          <li key={status.scope} className="flex items-center gap-2 text-xs">
            <span
              className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                status.configured
                  ? 'bg-green-500'
                  : status.required
                    ? 'bg-red-500'
                    : 'bg-gray-400'
              }`}
            />
            <span className="font-medium">{status.name}</span>
            {status.configured ? (
              <span className="text-green-600 dark:text-green-400">Configured</span>
            ) : (
              <button
                type="button"
                onClick={() => setConfigureBinding(status)}
                className="rounded-md border border-amber-600/40 bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 hover:bg-amber-200 dark:border-amber-400/40 dark:bg-amber-900 dark:text-amber-200 dark:hover:bg-amber-800"
              >
                Configure
              </button>
            )}
          </li>
        ))}
      </ul>

      {oauthProviderStatuses.length > 0 && (
        <div className="space-y-1.5 border-t border-border pt-2">
          <p className="text-xs font-medium text-muted-foreground">OAuth Authorization</p>
          {oauthProviderStatuses.map((provider) => {
            const status = oauthStatuses[provider.providerId] ?? 'idle';
            const redirectUri = `${typeof window !== 'undefined' ? window.location.origin : ''}${provider.redirectPath}`;
            return (
              <div key={provider.providerId} className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                      status === 'authorized'
                        ? 'bg-green-500'
                        : status === 'error'
                          ? 'bg-red-500'
                          : 'bg-gray-400'
                    }`}
                  />
                  <span className="font-medium">{provider.displayName}</span>
                  {status === 'authorized' ? (
                    <span className="text-green-600 dark:text-green-400">Authorized</span>
                  ) : status === 'authorizing' ? (
                    <span className="text-muted-foreground">Authorizing...</span>
                  ) : (
                    <button
                      type="button"
                      disabled={!provider.credentialsReady}
                      onClick={() => handleAuthorize(provider)}
                      className={
                        provider.credentialsReady
                          ? 'rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-xs font-medium text-blue-600 hover:bg-blue-500/20 dark:text-blue-400'
                          : 'rounded-md border border-gray-300/30 bg-gray-100/10 px-2 py-0.5 text-xs font-medium text-gray-400 cursor-not-allowed'
                      }
                      title={provider.credentialsReady ? `Authorize with ${provider.displayName}` : 'Configure credentials first'}
                    >
                      Authorize
                    </button>
                  )}
                </div>
                {status !== 'authorized' && (
                  <p className="ml-4 text-[10px] text-muted-foreground">
                    Redirect URI: <code className="select-all rounded bg-muted px-1 py-0.5">{redirectUri}</code>
                  </p>
                )}
              </div>
            );
          })}
          {oauthError && (
            <p className="text-xs text-red-600">{oauthError}</p>
          )}
        </div>
      )}

      {allConfigured && (
        <p className="text-xs text-green-600 dark:text-green-400">
          All bindings configured ({configuredCount}/{statuses.length}). The skill is ready to use.
        </p>
      )}

      {configureBinding && (
        <CreateBindingDialog
          open
          onClose={() => setConfigureBinding(null)}
          skillId={payload.skillId as UUIDv7}
          bindingName={configureBinding.name}
          bindingScope={configureBinding.scope}
          bindingDescription={configureBinding.description}
        />
      )}
    </div>
  );
}

function KeyIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" />
      <path d="m21 2-9.6 9.6" />
      <circle cx="7.5" cy="15.5" r="5.5" />
    </svg>
  );
}
