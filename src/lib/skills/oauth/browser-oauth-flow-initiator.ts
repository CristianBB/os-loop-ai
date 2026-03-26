/**
 * Browser-based OAuth flow initiator using popup windows.
 *
 * Opens a popup to the OAuth provider's authorization URL, listens for
 * a postMessage callback from the /oauth/callback page, then exchanges
 * the authorization code for tokens.
 *
 * ARCHITECTURAL INVARIANT:
 * - redirect_uri is a browser navigation target, NOT an API endpoint.
 * - Token exchange is performed against the provider's tokenUrl only.
 * - The app NEVER performs an HTTP request to the redirect_uri itself.
 */
import type { OAuthFlowInitiator } from '../host/host-oauth-capability';
import type { SkillOAuthDefinition } from '@/types/skill-manifest';
import type { SkillOAuthTokenResult, IsoDateString } from '@/types';
import type { OAuthFlowSessionStore } from './oauth-flow-session';
import { generateCodeVerifier, generateCodeChallenge, generateState } from './pkce';
import { parseOAuthCallbackMessage } from './oauth-message-validation';
import { assertNotRedirectUri } from './oauth-guards';
import {
  OAuthPopupBlockedError,
  OAuthPopupClosedError,
  OAuthProviderReturnedError,
  OAuthCallbackMissingCodeError,
  OAuthTokenExchangeError,
  OAuthFlowTimeoutError,
} from './oauth-errors';
import { createInMemoryFlowSessionStore } from './oauth-flow-session';

const POPUP_POLL_INTERVAL_MS = 500;
const FLOW_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

interface PendingFlow {
  resolve: (result: SkillOAuthTokenResult) => void;
  reject: (error: Error) => void;
  codeVerifier: string | null;
  definition: SkillOAuthDefinition;
  popupRef: Window | null;
  timeoutTimer: ReturnType<typeof setTimeout>;
  pollTimer: ReturnType<typeof setInterval>;
  exchanging: boolean;
}

export interface BrowserOAuthFlowDeps {
  resolveBindingFn: (bindingName: string) => Promise<string>;
  fetchFn: typeof fetch;
  flowSessionStore?: OAuthFlowSessionStore;
}

// --- Named primitives (exported for testing) ---

/**
 * Prepares an OAuth flow without opening any browser windows.
 * Pure setup: generates state, PKCE parameters, and authorization URL.
 */
export async function prepareOAuthFlow(
  definition: SkillOAuthDefinition,
  clientId: string,
): Promise<{
  state: string;
  codeVerifier: string | null;
  authorizationUrl: string;
  redirectUri: string;
}> {
  const state = generateState();
  const redirectUri = `${window.location.origin}${definition.redirectPath}`;

  let codeVerifier: string | null = null;
  let codeChallenge: string | null = null;

  if (definition.pkceRequired) {
    codeVerifier = generateCodeVerifier();
    codeChallenge = await generateCodeChallenge(codeVerifier);
  }

  const authUrl = new URL(definition.authorizationUrl);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', definition.scopes.join(' '));
  authUrl.searchParams.set('state', state);

  if (codeChallenge) {
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
  }

  return { state, codeVerifier, authorizationUrl: authUrl.toString(), redirectUri };
}

/**
 * Opens an OAuth popup window.
 *
 * @throws {OAuthPopupBlockedError} if the browser blocks the popup
 */
export function openOAuthPopup(authorizationUrl: string): Window {
  const popup = window.open(
    authorizationUrl,
    'oauth_popup',
    'width=600,height=700,popup=yes',
  );

  if (!popup) {
    throw new OAuthPopupBlockedError(authorizationUrl);
  }

  return popup;
}

/**
 * Exchanges an authorization code for tokens by POSTing to the provider's tokenUrl.
 *
 * INVARIANT: This function asserts that tokenUrl is NOT a redirect URI.
 * Token exchange always targets the provider's token endpoint.
 *
 * @throws {OAuthTokenExchangeError} if the HTTP request fails
 */
export async function exchangeCodeForTokens(
  params: {
    definition: SkillOAuthDefinition;
    code: string;
    codeVerifier: string | null;
    clientId: string;
    clientSecret: string | undefined;
    redirectUri: string;
  },
  fetchFn: typeof fetch,
): Promise<SkillOAuthTokenResult> {
  // Static guardrail: tokenUrl must never be a redirect URI
  assertNotRedirectUri(params.definition.tokenUrl, 'token exchange');

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: params.clientId,
  });

  if (params.clientSecret) {
    body.set('client_secret', params.clientSecret);
  }

  if (params.codeVerifier) {
    body.set('code_verifier', params.codeVerifier);
  }

  const response = await fetchFn(params.definition.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    let detail: string | undefined;
    try {
      detail = await response.text();
    } catch { /* ignore */ }
    throw new OAuthTokenExchangeError(response.status, detail);
  }

  const data = (await response.json()) as Record<string, unknown>;
  const expiresAt =
    typeof data.expires_in === 'number'
      ? new Date(Date.now() + (data.expires_in as number) * 1000).toISOString()
      : new Date(Date.now() + 3600 * 1000).toISOString();

  return {
    accessToken: data.access_token as string,
    refreshToken: data.refresh_token as string | undefined,
    expiresAt: expiresAt as IsoDateString,
  };
}

// --- Composed flow initiator ---

export function createBrowserOAuthFlowInitiator(deps: BrowserOAuthFlowDeps): OAuthFlowInitiator & {
  abortFlow(state: string): void;
} {
  const pendingFlows = new Map<string, PendingFlow>();
  const flowSessionStore = deps.flowSessionStore ?? createInMemoryFlowSessionStore();
  let listenerRegistered = false;

  function registerMessageListener(): void {
    if (listenerRegistered) return;
    listenerRegistered = true;

    window.addEventListener('message', (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;

      const message = parseOAuthCallbackMessage(event.data);
      if (!message) return;

      const pending = pendingFlows.get(message.state);
      if (!pending) return;

      // Guard against duplicate postMessage (e.g. React StrictMode double-fire)
      if (pending.exchanging) return;
      pending.exchanging = true;

      if (message.error) {
        cleanupFlow(message.state);
        pending.reject(
          new OAuthProviderReturnedError(message.error, message.errorDescription, message.state),
        );
        return;
      }

      if (!message.code) {
        cleanupFlow(message.state);
        pending.reject(new OAuthCallbackMissingCodeError(message.state));
        return;
      }

      handleTokenExchange(pending, message.code, message.state);
    });
  }

  function cleanupFlow(state: string): void {
    const pending = pendingFlows.get(state);
    if (!pending) return;

    clearTimeout(pending.timeoutTimer);
    clearInterval(pending.pollTimer);

    if (pending.popupRef && !pending.popupRef.closed) {
      pending.popupRef.close();
    }

    pendingFlows.delete(state);
    flowSessionStore.remove(state);
  }

  async function handleTokenExchange(
    pending: PendingFlow,
    code: string,
    state: string,
  ): Promise<void> {
    try {
      const clientId = await deps.resolveBindingFn(pending.definition.clientIdBinding);
      const redirectUri = `${window.location.origin}${pending.definition.redirectPath}`;

      let clientSecret: string | undefined;
      if (pending.definition.clientSecretBinding) {
        clientSecret = await deps.resolveBindingFn(pending.definition.clientSecretBinding);
      }

      const result = await exchangeCodeForTokens(
        {
          definition: pending.definition,
          code,
          codeVerifier: pending.codeVerifier,
          clientId,
          clientSecret,
          redirectUri,
        },
        deps.fetchFn,
      );

      cleanupFlow(state);
      pending.resolve(result);
    } catch (err) {
      cleanupFlow(state);
      pending.reject(
        err instanceof Error ? err : new Error(String(err)),
      );
    }
  }

  function abortFlow(state: string): void {
    const pending = pendingFlows.get(state);
    if (!pending) return;
    cleanupFlow(state);
    pending.reject(new OAuthPopupClosedError(pending.definition.providerId, state));
  }

  return {
    abortFlow,

    async startFlow(definition: SkillOAuthDefinition): Promise<SkillOAuthTokenResult> {
      registerMessageListener();

      const clientId = await deps.resolveBindingFn(definition.clientIdBinding);
      const prepared = await prepareOAuthFlow(definition, clientId);

      let popup: Window;
      try {
        popup = openOAuthPopup(prepared.authorizationUrl);
      } catch (err) {
        throw err;
      }

      // Store flow session for potential same-window fallback recovery
      flowSessionStore.save({
        state: prepared.state,
        codeVerifier: prepared.codeVerifier,
        providerId: definition.providerId,
        definition,
        createdAt: new Date().toISOString(),
        redirectMode: definition.redirectMode ?? 'popup',
      });

      return new Promise<SkillOAuthTokenResult>((resolve, reject) => {
        const pollTimer = setInterval(() => {
          if (popup && popup.closed) {
            const pending = pendingFlows.get(prepared.state);
            if (pending) {
              cleanupFlow(prepared.state);
              reject(new OAuthPopupClosedError(definition.providerId, prepared.state));
            }
          }
        }, POPUP_POLL_INTERVAL_MS);

        const timeoutTimer = setTimeout(() => {
          if (pendingFlows.has(prepared.state)) {
            cleanupFlow(prepared.state);
            reject(new OAuthFlowTimeoutError(definition.providerId, FLOW_TIMEOUT_MS));
          }
        }, FLOW_TIMEOUT_MS);

        pendingFlows.set(prepared.state, {
          resolve,
          reject,
          codeVerifier: prepared.codeVerifier,
          definition,
          popupRef: popup,
          timeoutTimer,
          pollTimer,
          exchanging: false,
        });
      });
    },
  };
}
