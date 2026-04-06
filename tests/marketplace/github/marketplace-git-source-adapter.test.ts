import { describe, it, expect } from 'vitest';
import { createGitSourceAdapter } from '@/lib/marketplace/github/marketplace-git-source-adapter';
import {
  createStubGitHubHttpClient,
  MOCK_INDEX_JSON,
  MOCK_MANIFEST_JSON,
  MOCK_MODULE_SOURCE,
  MOCK_DOCS_MD,
  MOCK_CONFIG_SCHEMA_JSON,
  MOCK_REPO_API_RESPONSE,
} from './github-test-helpers';

const repoUrl = 'https://github.com/CristianBB/os-loop-skills';
const baseRaw = 'https://raw.githubusercontent.com/CristianBB/os-loop-skills/main/skills';

function fullAdapter() {
  const responses = new Map<string, string | object>();
  responses.set(`${baseRaw}/index.json`, MOCK_INDEX_JSON);
  responses.set(`${baseRaw}/summarize-text/manifest.json`, MOCK_MANIFEST_JSON);
  responses.set(`${baseRaw}/summarize-text/module.ts`, MOCK_MODULE_SOURCE);
  responses.set(`${baseRaw}/summarize-text/docs.md`, MOCK_DOCS_MD);
  responses.set(`${baseRaw}/summarize-text/config-schema.json`, MOCK_CONFIG_SCHEMA_JSON);
  responses.set('https://api.github.com/repos/CristianBB/os-loop-skills', MOCK_REPO_API_RESPONSE);
  const httpClient = createStubGitHubHttpClient(responses);
  return createGitSourceAdapter({ httpClient });
}

describe('MarketplaceGitSourceAdapter', () => {
  describe('listSkills', () => {
    it('returns skill entries from the repository', async () => {
      const adapter = fullAdapter();
      const entries = await adapter.listSkills(repoUrl);

      expect(entries).toHaveLength(2);
      expect(entries[0].name).toBe('summarize-text');
      expect(entries[0].folderPath).toBe('skills/summarize-text');
      expect(entries[1].name).toBe('translate-text');
    });
  });

  describe('getSkillManifest', () => {
    it('returns parsed manifest for a skill', async () => {
      const adapter = fullAdapter();
      const manifest = await adapter.getSkillManifest(repoUrl, 'summarize-text');

      expect(manifest.capabilities).toEqual(['text-summarization']);
      expect(manifest.inputSchema).toBeDefined();
    });
  });

  describe('getSkillExecution', () => {
    it('returns module source', async () => {
      const adapter = fullAdapter();
      const execution = await adapter.getSkillExecution(repoUrl, 'summarize-text');

      expect(execution).toBeDefined();
      expect(typeof execution).toBe('string');
    });
  });

  describe('getSkillDocs', () => {
    it('returns docs content', async () => {
      const adapter = fullAdapter();
      const docs = await adapter.getSkillDocs(repoUrl, 'summarize-text');

      expect(docs).toContain('Summarize Text');
    });

    it('returns null when docs are missing', async () => {
      const httpClient = createStubGitHubHttpClient(new Map());
      const adapter = createGitSourceAdapter({ httpClient });
      const docs = await adapter.getSkillDocs(repoUrl, 'no-docs-skill');

      expect(docs).toBeNull();
    });
  });

  describe('fetchSkillArtifacts', () => {
    it('returns complete skill artifacts', async () => {
      const adapter = fullAdapter();
      const artifacts = await adapter.fetchSkillArtifacts(repoUrl, 'summarize-text', '1.2.0');

      expect(artifacts.name).toBe('summarize-text');
      expect(artifacts.version).toBe('1.2.0');
      expect(artifacts.manifest.capabilities).toEqual(['text-summarization']);
      expect(artifacts.moduleSource).toBeDefined();
      expect(artifacts.docs).toContain('Summarize Text');
      expect(artifacts.configSchema).toBeDefined();
    });
  });

  describe('getRepositoryMetadata', () => {
    it('returns stars and lastCommitAt from GitHub API', async () => {
      const adapter = fullAdapter();
      const meta = await adapter.getRepositoryMetadata(repoUrl);

      expect(meta.stars).toBe(42);
      expect(meta.lastCommitAt).toBe('2025-06-15T10:30:00Z');
    });

    it('degrades gracefully when API is unreachable', async () => {
      const httpClient = createStubGitHubHttpClient(new Map());
      const adapter = createGitSourceAdapter({ httpClient });
      const meta = await adapter.getRepositoryMetadata(repoUrl);

      expect(meta.stars).toBeNull();
      expect(meta.lastCommitAt).toBeNull();
    });
  });

  describe('interface compliance', () => {
    it('implements all MarketplaceRepositoryAdapter methods', () => {
      const adapter = fullAdapter();
      expect(typeof adapter.listSkills).toBe('function');
      expect(typeof adapter.getSkillManifest).toBe('function');
      expect(typeof adapter.getSkillExecution).toBe('function');
      expect(typeof adapter.getSkillDocs).toBe('function');
      expect(typeof adapter.fetchSkillArtifacts).toBe('function');
      expect(typeof adapter.getRepositoryMetadata).toBe('function');
      expect(typeof adapter.getSkillVersion).toBe('function');
    });
  });
});
