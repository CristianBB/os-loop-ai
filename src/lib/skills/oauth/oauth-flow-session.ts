/**
 * Pending OAuth flow session storage.
 *
 * Manages the state of in-progress OAuth flows so they can be correlated
 * with callbacks. Two implementations:
 *
 * - In-memory (Map-based): for popup mode where the flow completes in the
 *   same page session.
 * - SessionStorage-backed: for same-window redirect mode where the page
 *   reloads and the flow must survive navigation.
 */

import type { SkillOAuthDefinition, OAuthRedirectMode } from '@/types/skill-manifest';

export interface OAuthPendingFlowSession {
  state: string;
  codeVerifier: string | null;
  providerId: string;
  definition: SkillOAuthDefinition;
  createdAt: string;
  redirectMode: OAuthRedirectMode;
}

export interface OAuthFlowSessionStore {
  save(session: OAuthPendingFlowSession): void;
  get(state: string): OAuthPendingFlowSession | null;
  remove(state: string): void;
  removeExpired(maxAgeMs: number): void;
}

export function createInMemoryFlowSessionStore(): OAuthFlowSessionStore {
  const sessions = new Map<string, OAuthPendingFlowSession>();

  return {
    save(session) {
      sessions.set(session.state, session);
    },
    get(state) {
      return sessions.get(state) ?? null;
    },
    remove(state) {
      sessions.delete(state);
    },
    removeExpired(maxAgeMs) {
      const cutoff = Date.now() - maxAgeMs;
      for (const [state, session] of sessions) {
        if (new Date(session.createdAt).getTime() < cutoff) {
          sessions.delete(state);
        }
      }
    },
  };
}

const SESSION_STORAGE_KEY = 'osloop_oauth_pending_flows';

function readFromStorage(): Map<string, OAuthPendingFlowSession> {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return new Map();
    const entries = JSON.parse(raw) as Array<[string, OAuthPendingFlowSession]>;
    return new Map(entries);
  } catch {
    return new Map();
  }
}

function writeToStorage(sessions: Map<string, OAuthPendingFlowSession>): void {
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify([...sessions.entries()]));
}

export function createSessionStorageFlowSessionStore(): OAuthFlowSessionStore {
  return {
    save(session) {
      const sessions = readFromStorage();
      sessions.set(session.state, session);
      writeToStorage(sessions);
    },
    get(state) {
      const sessions = readFromStorage();
      return sessions.get(state) ?? null;
    },
    remove(state) {
      const sessions = readFromStorage();
      sessions.delete(state);
      writeToStorage(sessions);
    },
    removeExpired(maxAgeMs) {
      const sessions = readFromStorage();
      const cutoff = Date.now() - maxAgeMs;
      for (const [state, session] of sessions) {
        if (new Date(session.createdAt).getTime() < cutoff) {
          sessions.delete(state);
        }
      }
      writeToStorage(sessions);
    },
  };
}
