import type { SkillHostOAuth, SkillOAuthTokenResult, OAuthAuthStatus, UUIDv7, IsoDateString, RuntimeEventType, RuntimeEventOf } from '@/types';
import type { SkillOAuthDefinition } from '@/types/skill-manifest';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export interface OAuthTokenStore {
  getToken(providerId: string): Promise<{ accessToken: string; refreshToken?: string; expiresAt: string } | null>;
  storeToken(providerId: string, token: SkillOAuthTokenResult): Promise<void>;
}

export interface OAuthFlowInitiator {
  startFlow(definition: SkillOAuthDefinition): Promise<SkillOAuthTokenResult>;
}

export interface HostOAuthDeps {
  declaredOAuth: SkillOAuthDefinition[];
  tokenStore: OAuthTokenStore;
  flowInitiator: OAuthFlowInitiator;
  fetchFn: typeof fetch;
  resolveBindingFn: (bindingName: string) => Promise<string>;
  eventBus: RuntimeEventBus;
  skillId: UUIDv7;
  runId: UUIDv7;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

function makeEvent<T extends RuntimeEventType>(
  deps: HostOAuthDeps,
  type: T,
  payload: RuntimeEventOf<T>['payload'],
): RuntimeEventOf<T> {
  return {
    eventId: deps.idGen(),
    runId: deps.runId,
    timestamp: deps.tsGen(),
    type,
    payload,
  } as RuntimeEventOf<T>;
}

function computeExpiresAt(expiresInSeconds: number, tsGen: () => IsoDateString): IsoDateString {
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
  return expiresAt.toISOString() as IsoDateString;
}

export function createHostOAuth(deps: HostOAuthDeps): SkillHostOAuth {
  function getDefinition(providerId: string): SkillOAuthDefinition {
    const definition = deps.declaredOAuth.find((o) => o.providerId === providerId);
    if (!definition) {
      throw new Error(
        `OAuth provider "${providerId}" is not declared in the skill manifest. ` +
        `Declared providers: ${deps.declaredOAuth.map((o) => o.providerId).join(', ') || '(none)'}`,
      );
    }
    return definition;
  }

  async function authorize(providerId: string): Promise<SkillOAuthTokenResult> {
    const definition = getDefinition(providerId);

    deps.eventBus.emit(
      makeEvent(deps, 'skill.oauth.initiated', {
        skillId: deps.skillId,
        providerId,
      }),
    );

    const result = await deps.flowInitiator.startFlow(definition);
    await deps.tokenStore.storeToken(providerId, result);
    return result;
  }

  async function refresh(providerId: string): Promise<SkillOAuthTokenResult> {
    const definition = getDefinition(providerId);

    const stored = await deps.tokenStore.getToken(providerId);
    if (!stored?.refreshToken) {
      throw new Error(
        `No refresh token available for OAuth provider "${providerId}". Call authorize() to re-authenticate.`,
      );
    }

    const clientId = await deps.resolveBindingFn(definition.clientIdBinding);
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: stored.refreshToken,
      client_id: clientId,
    });

    if (definition.clientSecretBinding) {
      const clientSecret = await deps.resolveBindingFn(definition.clientSecretBinding);
      body.set('client_secret', clientSecret);
    }

    let response: Response;
    try {
      response = await deps.fetchFn(definition.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      deps.eventBus.emit(
        makeEvent(deps, 'skill.oauth.refresh_failed', {
          skillId: deps.skillId,
          providerId,
          error: `Token refresh network error: ${errorMsg}`,
        }),
      );
      throw new Error(
        `Token refresh failed for provider "${providerId}": ${errorMsg}. Call authorize() to re-authenticate.`,
      );
    }

    if (!response.ok) {
      const errorMsg = `Token refresh failed: HTTP ${response.status}`;
      deps.eventBus.emit(
        makeEvent(deps, 'skill.oauth.refresh_failed', {
          skillId: deps.skillId,
          providerId,
          error: errorMsg,
        }),
      );
      throw new Error(
        `Token refresh failed for provider "${providerId}" (HTTP ${response.status}). Call authorize() to re-authenticate.`,
      );
    }

    const data = await response.json() as Record<string, unknown>;
    const result: SkillOAuthTokenResult = {
      accessToken: data.access_token as string,
      refreshToken: (data.refresh_token as string | undefined) ?? stored.refreshToken,
      expiresAt: typeof data.expires_in === 'number'
        ? computeExpiresAt(data.expires_in, deps.tsGen)
        : stored.expiresAt as IsoDateString,
    };

    await deps.tokenStore.storeToken(providerId, result);

    deps.eventBus.emit(
      makeEvent(deps, 'skill.oauth.refreshed', {
        skillId: deps.skillId,
        providerId,
      }),
    );

    return result;
  }

  async function getToken(providerId: string): Promise<string> {
    getDefinition(providerId);

    const stored = await deps.tokenStore.getToken(providerId);
    if (!stored) {
      // No token exists — auto-trigger authorization flow
      const result = await authorize(providerId);
      return result.accessToken;
    }

    const expiresAt = new Date(stored.expiresAt).getTime();
    if (Date.now() < expiresAt) {
      return stored.accessToken;
    }

    // Expired — attempt auto-refresh if refresh token exists
    if (stored.refreshToken) {
      try {
        const refreshed = await refresh(providerId);
        return refreshed.accessToken;
      } catch {
        // Refresh failed — fall through to re-authorize
      }
    }

    // Expired without refresh token, or refresh failed — re-authorize
    const result = await authorize(providerId);
    return result.accessToken;
  }

  async function authStatus(providerId: string): Promise<OAuthAuthStatus> {
    getDefinition(providerId);

    const stored = await deps.tokenStore.getToken(providerId);
    if (!stored) {
      return { status: 'none', providerId };
    }

    const expiresAt = new Date(stored.expiresAt).getTime();
    if (Date.now() < expiresAt) {
      return { status: 'valid', accessToken: stored.accessToken, expiresAt: stored.expiresAt as IsoDateString };
    }

    if (stored.refreshToken) {
      return { status: 'expired_refreshable', providerId };
    }

    return { status: 'expired', providerId };
  }

  return { authorize, getToken, refresh, authStatus };
}
