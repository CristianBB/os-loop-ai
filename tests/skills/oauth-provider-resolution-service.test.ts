import { describe, it, expect } from 'vitest';
import {
  resolveOAuthProvider,
  enrichOAuthDefinition,
  buildOAuthQuestions,
} from '@/lib/skills/oauth-provider-resolution-service';
import type { SkillOAuthDefinition } from '@/types';

describe('OAuthProviderResolutionService', () => {
  describe('resolveOAuthProvider', () => {
    it('resolves by exact providerId', () => {
      const result = resolveOAuthProvider('google');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('google');
      expect(result!.authorizationUrl).toBe('https://accounts.google.com/o/oauth2/v2/auth');
      expect(result!.tokenUrl).toBe('https://oauth2.googleapis.com/token');
    });

    it('resolves by alias (gmail → google)', () => {
      const result = resolveOAuthProvider('gmail');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('google');
    });

    it('resolves by alias (youtube → google)', () => {
      const result = resolveOAuthProvider('youtube');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('google');
    });

    it('resolves case-insensitively', () => {
      const result = resolveOAuthProvider('GitHub');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('github');
    });

    it('resolves by domain hint in URL', () => {
      const result = resolveOAuthProvider('https://api.github.com/repos');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('github');
    });

    it('resolves microsoft by alias (outlook)', () => {
      const result = resolveOAuthProvider('outlook');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('microsoft');
    });

    it('resolves microsoft by alias (azure)', () => {
      const result = resolveOAuthProvider('azure');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('microsoft');
    });

    it('resolves slack', () => {
      const result = resolveOAuthProvider('slack');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('slack');
      expect(result!.authorizationUrl).toBeTruthy();
      expect(result!.tokenUrl).toBeTruthy();
    });

    it('resolves spotify', () => {
      const result = resolveOAuthProvider('spotify');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('spotify');
    });

    it('resolves discord', () => {
      const result = resolveOAuthProvider('discord');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('discord');
    });

    it('resolves notion', () => {
      const result = resolveOAuthProvider('notion');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('notion');
    });

    it('resolves atlassian by alias (jira)', () => {
      const result = resolveOAuthProvider('jira');
      expect(result).not.toBeNull();
      expect(result!.providerId).toBe('atlassian');
    });

    it('returns null for unknown provider', () => {
      expect(resolveOAuthProvider('some-unknown-provider')).toBeNull();
    });

    it('returns null for empty string', () => {
      expect(resolveOAuthProvider('')).toBeNull();
    });

    it('returns all required fields for each resolved provider', () => {
      const providers = ['google', 'github', 'microsoft', 'slack', 'spotify', 'discord', 'notion', 'atlassian', 'stripe', 'zoom', 'twitch', 'dropbox', 'linkedin'];
      for (const id of providers) {
        const p = resolveOAuthProvider(id);
        expect(p, `Provider '${id}' should be resolvable`).not.toBeNull();
        expect(p!.authorizationUrl, `${id} authorizationUrl`).toBeTruthy();
        expect(p!.tokenUrl, `${id} tokenUrl`).toBeTruthy();
        expect(p!.displayName, `${id} displayName`).toBeTruthy();
        expect(p!.defaultScopes.length, `${id} defaultScopes`).toBeGreaterThan(0);
      }
    });
  });

  describe('enrichOAuthDefinition', () => {
    it('fills all missing fields when only providerId is given', () => {
      const partial: Partial<SkillOAuthDefinition> = { providerId: 'google' };
      const result = enrichOAuthDefinition(partial);

      expect(result.resolved).toBe(true);
      expect(result.missingFields).toEqual([]);
      expect(result.definition.authorizationUrl).toBe('https://accounts.google.com/o/oauth2/v2/auth');
      expect(result.definition.tokenUrl).toBe('https://oauth2.googleapis.com/token');
      expect(result.definition.displayName).toBeTruthy();
      expect(result.definition.grantType).toBeTruthy();
      expect(result.definition.pkceRequired).toBeDefined();
      expect(result.definition.clientIdBinding).toBeTruthy();
      expect(result.definition.redirectPath).toBeTruthy();
      expect(result.definition.scopes!.length).toBeGreaterThan(0);
    });

    it('preserves existing fields and does not overwrite them', () => {
      const partial: Partial<SkillOAuthDefinition> = {
        providerId: 'google',
        scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
        clientIdBinding: 'MY_CUSTOM_CLIENT_ID',
      };
      const result = enrichOAuthDefinition(partial);

      expect(result.resolved).toBe(true);
      expect(result.definition.scopes).toEqual(['https://www.googleapis.com/auth/gmail.readonly']);
      expect(result.definition.clientIdBinding).toBe('MY_CUSTOM_CLIENT_ID');
      expect(result.definition.authorizationUrl).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    });

    it('returns resolved: true when all fields present after enrichment', () => {
      const full: Partial<SkillOAuthDefinition> = {
        providerId: 'github',
        displayName: 'GitHub',
        grantType: 'authorization_code',
        authorizationUrl: 'https://github.com/login/oauth/authorize',
        tokenUrl: 'https://github.com/login/oauth/access_token',
        scopes: ['repo'],
        pkceRequired: false,
        clientIdBinding: 'GITHUB_CLIENT_ID',
        redirectPath: '/oauth/callback/github',
      };
      const result = enrichOAuthDefinition(full);
      expect(result.resolved).toBe(true);
      expect(result.missingFields).toEqual([]);
    });

    it('returns resolved: false with correct missingFields for unknown provider', () => {
      const partial: Partial<SkillOAuthDefinition> = {
        providerId: 'custom-provider',
      };
      const result = enrichOAuthDefinition(partial);

      expect(result.resolved).toBe(false);
      expect(result.missingFields).toContain('authorizationUrl');
      expect(result.missingFields).toContain('tokenUrl');
      expect(result.missingFields).toContain('scopes');
      expect(result.missingFields).toContain('clientIdBinding');
    });

    it('extracts provider from hint parameter when providerId is missing', () => {
      const partial: Partial<SkillOAuthDefinition> = {};
      const result = enrichOAuthDefinition(partial, 'github');

      expect(result.resolved).toBe(true);
      expect(result.definition.providerId).toBe('github');
      expect(result.definition.authorizationUrl).toBe('https://github.com/login/oauth/authorize');
    });

    it('extracts provider from tokenUrl domain when providerId is missing', () => {
      const partial: Partial<SkillOAuthDefinition> = {
        tokenUrl: 'https://oauth2.googleapis.com/token',
      };
      const result = enrichOAuthDefinition(partial);

      expect(result.definition.providerId).toBe('google');
      expect(result.definition.authorizationUrl).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    });

    it('extracts provider from authorizationUrl domain when providerId is missing', () => {
      const partial: Partial<SkillOAuthDefinition> = {
        authorizationUrl: 'https://github.com/login/oauth/authorize',
      };
      const result = enrichOAuthDefinition(partial);

      expect(result.definition.providerId).toBe('github');
      expect(result.definition.tokenUrl).toBe('https://github.com/login/oauth/access_token');
    });

    it('does not overwrite non-empty scopes with defaults', () => {
      const partial: Partial<SkillOAuthDefinition> = {
        providerId: 'google',
        scopes: ['https://www.googleapis.com/auth/drive.readonly'],
      };
      const result = enrichOAuthDefinition(partial);

      expect(result.definition.scopes).toEqual(['https://www.googleapis.com/auth/drive.readonly']);
    });

    it('fills scopes from defaults when scopes array is empty', () => {
      const partial: Partial<SkillOAuthDefinition> = {
        providerId: 'google',
        scopes: [],
      };
      const result = enrichOAuthDefinition(partial);

      expect(result.definition.scopes!.length).toBeGreaterThan(0);
    });

    it('handles completely empty partial with no hint', () => {
      const result = enrichOAuthDefinition({});

      expect(result.resolved).toBe(false);
      expect(result.missingFields.length).toBeGreaterThan(0);
      expect(result.missingFields).toContain('providerId');
    });
  });

  describe('buildOAuthQuestions', () => {
    it('produces a question for each missing field', () => {
      const questions = buildOAuthQuestions(
        ['authorizationUrl', 'tokenUrl', 'scopes'],
        'custom-provider',
      );
      expect(questions).toHaveLength(3);
    });

    it('includes provider hint in questions', () => {
      const questions = buildOAuthQuestions(['authorizationUrl'], 'acme-api');
      expect(questions[0]).toContain('acme-api');
    });

    it('generates human-readable questions', () => {
      const questions = buildOAuthQuestions(
        ['authorizationUrl', 'tokenUrl', 'scopes', 'clientIdBinding'],
        'my-provider',
      );
      expect(questions[0]).toMatch(/authorization/i);
      expect(questions[1]).toMatch(/token/i);
      expect(questions[2]).toMatch(/scope/i);
      expect(questions[3]).toMatch(/client.?id/i);
    });

    it('returns empty array for no missing fields', () => {
      expect(buildOAuthQuestions([], 'google')).toEqual([]);
    });
  });
});
