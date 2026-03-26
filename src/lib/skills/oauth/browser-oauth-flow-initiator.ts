/**
 * Browser-based OAuth flow initiator using popup windows.
 *
 * Opens a popup to the OAuth provider's authorization URL, listens for
 * a postMessage callback from the /oauth/callback page, then exchanges
 * the authorization code for tokens.
 */
import type { OAuthFlowInitiator } from '../host/host-oauth-capability';
import type { SkillOAuthDefinition } from '@/types/skill-manifest';
import type { SkillOAuthTokenResult, IsoDateString } from '@/types';
import { generateCodeVerifier, generateCodeChallenge, generateState } from './pkce';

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
}

export function createBrowserOAuthFlowInitiator(deps: BrowserOAuthFlowDeps): OAuthFlowInitiator {
  const pendingFlows = new Map<string, PendingFlow>();
  let listenerRegistered = false;

  function registerMessageListener(): void {
    if (listenerRegistered) return;
    listenerRegistered = true;

    window.addEventListener('message', (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!event.data || event.data.type !== 'oauth_callback') return;

      const state = event.data.state as string | undefined;
      if (!state) return;

      const pending = pendingFlows.get(state);
      if (!pending) return;

      // Guard against duplicate postMessage (e.g. React StrictMode double-fire)
      if (pending.exchanging) return;
      pending.exchanging = true;

      if (event.data.error) {
        const errorMsg = event.data.errorDescription
          ? `${event.data.error}: ${event.data.errorDescription}`
          : String(event.data.error);
        cleanupFlow(state);
        pending.reject(new Error(`OAuth authorization failed: ${errorMsg}`));
        return;
      }

      const code = event.data.code as string | undefined;
      if (!code) {
        cleanupFlow(state);
        pending.reject(new Error('OAuth callback missing authorization code'));
        return;
      }

      exchangeCodeForTokens(pending, code, state);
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
  }

  async function exchangeCodeForTokens(
    pending: PendingFlow,
    code: string,
    state: string,
  ): Promise<void> {
    try {
      const clientId = await deps.resolveBindingFn(pending.definition.clientIdBinding);
      const redirectUri = `${window.location.origin}${pending.definition.redirectPath}`;

      const body = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
      });

      if (pending.definition.clientSecretBinding) {
        const clientSecret = await deps.resolveBindingFn(pending.definition.clientSecretBinding);
        body.set('client_secret', clientSecret);
      }

      if (pending.codeVerifier) {
        body.set('code_verifier', pending.codeVerifier);
      }

      const response = await deps.fetchFn(pending.definition.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });

      if (!response.ok) {
        let detail = '';
        try {
          const errBody = await response.text();
          detail = ` — ${errBody}`;
        } catch { /* ignore */ }
        cleanupFlow(state);
        pending.reject(
          new Error(`Token exchange failed: HTTP ${response.status}${detail}`),
        );
        return;
      }

      const data = (await response.json()) as Record<string, unknown>;
      const expiresAt =
        typeof data.expires_in === 'number'
          ? new Date(Date.now() + (data.expires_in as number) * 1000).toISOString()
          : new Date(Date.now() + 3600 * 1000).toISOString();

      const result: SkillOAuthTokenResult = {
        accessToken: data.access_token as string,
        refreshToken: data.refresh_token as string | undefined,
        expiresAt: expiresAt as IsoDateString,
      };

      cleanupFlow(state);
      pending.resolve(result);
    } catch (err) {
      cleanupFlow(state);
      pending.reject(
        err instanceof Error ? err : new Error(String(err)),
      );
    }
  }

  return {
    async startFlow(definition: SkillOAuthDefinition): Promise<SkillOAuthTokenResult> {
      registerMessageListener();

      const clientId = await deps.resolveBindingFn(definition.clientIdBinding);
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

      return new Promise<SkillOAuthTokenResult>((resolve, reject) => {
        const popup = window.open(
          authUrl.toString(),
          'oauth_popup',
          'width=600,height=700,popup=yes',
        );

        if (!popup) {
          reject(new Error(
            'OAuth popup was blocked by the browser. Please allow popups for this site and try again.',
          ));
          return;
        }

        const pollTimer = setInterval(() => {
          if (popup && popup.closed) {
            const pending = pendingFlows.get(state);
            if (pending) {
              cleanupFlow(state);
              reject(new Error('OAuth flow cancelled by user'));
            }
          }
        }, POPUP_POLL_INTERVAL_MS);

        const timeoutTimer = setTimeout(() => {
          if (pendingFlows.has(state)) {
            cleanupFlow(state);
            reject(new Error('OAuth flow timed out'));
          }
        }, FLOW_TIMEOUT_MS);

        pendingFlows.set(state, {
          resolve,
          reject,
          codeVerifier,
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
