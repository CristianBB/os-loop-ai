import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../tool-handler';

const SENSITIVE_PATTERNS = /key|secret|token|password/i;
const VALID_SCOPES = new Set(['sessions', 'memories', 'settings']);

export interface StorageInspectorDeps {
  getSessionCount: () => Promise<number>;
  getRecentSessionTitles: (limit: number) => Promise<string[]>;
  getMemoryCount: () => Promise<number>;
  getMemoryCategoryCounts: () => Promise<Record<string, number>>;
  getSettingsSummary: () => Promise<Record<string, unknown>>;
}

export const LOCAL_STORAGE_INSPECTOR_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000103' as UUIDv7,
  name: 'local_storage_inspector',
  description:
    'Reads permitted local application state summaries for debugging and runtime use. Cannot expose secrets.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      scope: { type: 'string', enum: ['sessions', 'memories', 'settings'] },
    },
    required: ['scope'],
  },
  outputSchema: {
    type: 'object',
    properties: {
      scope: { type: 'string' },
      summary: { type: 'object' },
    },
    required: ['scope', 'summary'],
  },
  permissions: [
    { type: 'storage', scope: 'read_only', description: 'Read local storage summaries' },
  ],
  requiredBindings: [],
  networkRequirements: [],
};

function sanitizeSettings(raw: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!SENSITIVE_PATTERNS.test(key)) {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

export function createLocalStorageInspectorHandler(deps: StorageInspectorDeps): ToolHandler {
  return {
    manifest: LOCAL_STORAGE_INSPECTOR_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const scope = args.scope as string;

      if (!VALID_SCOPES.has(scope)) {
        throw new Error(`Invalid scope "${scope}". Must be one of: ${[...VALID_SCOPES].join(', ')}`);
      }

      switch (scope) {
        case 'sessions': {
          const totalSessions = await deps.getSessionCount();
          const recentTitles = await deps.getRecentSessionTitles(5);
          return { scope, summary: { totalSessions, recentTitles } };
        }
        case 'memories': {
          const totalMemories = await deps.getMemoryCount();
          const categoryCounts = await deps.getMemoryCategoryCounts();
          return { scope, summary: { totalMemories, categoryCounts } };
        }
        case 'settings': {
          const raw = await deps.getSettingsSummary();
          return { scope, summary: sanitizeSettings(raw) };
        }
        default:
          throw new Error(`Invalid scope "${scope}"`);
      }
    },
  };
}
