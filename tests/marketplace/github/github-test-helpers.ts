import type { GitHubHttpClient } from '@/lib/marketplace/github/github-http-client';
import type { SkillManifest } from '@/types';

export class StubNotFoundError extends Error {
  constructor(public readonly url: string) {
    super(`Stub 404: ${url}`);
    this.name = 'StubNotFoundError';
  }

  get status(): number {
    return 404;
  }
}

export function createStubGitHubHttpClient(
  responses: Map<string, string | object>,
): GitHubHttpClient {
  function getResponse(url: string): string | object {
    const match = responses.get(url);
    if (match === undefined) {
      throw new StubNotFoundError(url);
    }
    return match;
  }

  return {
    async fetchJson<T>(url: string): Promise<T> {
      const res = getResponse(url);
      if (typeof res === 'string') {
        return JSON.parse(res) as T;
      }
      return res as T;
    },

    async fetchText(url: string): Promise<string> {
      const res = getResponse(url);
      return typeof res === 'string' ? res : JSON.stringify(res);
    },

    async fetchOptionalText(url: string): Promise<string | null> {
      try {
        const res = getResponse(url);
        return typeof res === 'string' ? res : JSON.stringify(res);
      } catch (err) {
        if (err instanceof StubNotFoundError) {
          return null;
        }
        throw err;
      }
    },
  };
}

export const MOCK_MANIFEST: SkillManifest & {
  name: string;
  description: string;
  version: string;
  author: string;
} = {
  name: 'summarize-text',
  description: 'Summarizes long text into key points',
  version: '1.2.0',
  author: 'CristianBB',
  schemaVersion: '2.0',
  capabilities: ['text-summarization'],
  requiredBindings: [],
  permissions: [],
  inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  outputSchema: { type: 'object', properties: { summary: { type: 'string' } }, required: ['summary'] },
  compatibilityRequirements: [],
  oauth: [],
  llmUsage: [],
  wasm: [],
  views: [],
  tools: [],
  lifecycleHooks: [],
  sandbox: { isolation: 'standard', maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
};

export const MOCK_MANIFEST_JSON = JSON.stringify(MOCK_MANIFEST);

export const MOCK_MODULE_SOURCE = 'export async function execute(args, host) { const result = await host.llm.complete({ purposeId: "summarize", systemPrompt: "Summarize the following text", messages: [{ role: "user", content: args.text }] }); return { summary: result }; }';

export const MOCK_DOCS_MD = '# Summarize Text\n\nThis skill summarizes long text into key points.\n';

export const MOCK_CONFIG_SCHEMA = {
  type: 'object',
  properties: {
    maxLength: { type: 'number', default: 200 },
  },
};

export const MOCK_CONFIG_SCHEMA_JSON = JSON.stringify(MOCK_CONFIG_SCHEMA);

export const MOCK_INDEX_JSON = JSON.stringify([
  {
    name: 'summarize-text',
    description: 'Summarizes long text into key points',
    version: '1.2.0',
    author: 'CristianBB',
    folderPath: 'skills/summarize-text',
    tags: ['text', 'ai'],
  },
  {
    name: 'translate-text',
    description: 'Translates text between languages',
    version: '1.0.0',
    author: 'CristianBB',
    folderPath: 'skills/translate-text',
    tags: ['text', 'translation'],
  },
]);

export const MOCK_UI_MODULE_SOURCE = 'export function WorkspaceListView() { return null; }\nexport function WorkspaceDetailView() { return null; }';

export const MOCK_MANIFEST_WITH_VIEWS: typeof MOCK_MANIFEST = {
  ...MOCK_MANIFEST,
  name: 'skill-with-views',
  views: [
    { viewId: 'workspace-list', kind: 'panel', entryComponent: 'WorkspaceListView', description: 'Workspace list' },
    { viewId: 'workspace-detail', kind: 'panel', entryComponent: 'WorkspaceDetailView', description: 'Workspace detail' },
  ],
};

export const MOCK_MANIFEST_WITH_VIEWS_JSON = JSON.stringify(MOCK_MANIFEST_WITH_VIEWS);

export const MOCK_CONTENTS_API_RESPONSE = [
  { name: 'summarize-text', type: 'dir', path: 'skills/summarize-text' },
  { name: 'translate-text', type: 'dir', path: 'skills/translate-text' },
  { name: 'README.md', type: 'file', path: 'skills/README.md' },
];

export const MOCK_REPO_API_RESPONSE = {
  stargazers_count: 42,
  pushed_at: '2025-06-15T10:30:00Z',
};

export const MOCK_MANIFEST_B: SkillManifest & {
  name: string;
  description: string;
  version: string;
  author: string;
} = {
  name: 'translate-text',
  description: 'Translates text between languages',
  version: '1.0.0',
  author: 'CristianBB',
  schemaVersion: '2.0',
  capabilities: ['translation'],
  requiredBindings: [],
  permissions: [],
  inputSchema: { type: 'object', properties: { text: { type: 'string' }, lang: { type: 'string' } }, required: ['text', 'lang'] },
  outputSchema: { type: 'object', properties: { translated: { type: 'string' } }, required: ['translated'] },
  compatibilityRequirements: [],
  oauth: [],
  llmUsage: [],
  wasm: [],
  views: [],
  tools: [],
  lifecycleHooks: [],
  sandbox: { isolation: 'standard', maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
};

export const MOCK_MANIFEST_B_JSON = JSON.stringify(MOCK_MANIFEST_B);
