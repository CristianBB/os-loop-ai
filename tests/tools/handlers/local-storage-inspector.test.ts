import { describe, it, expect } from 'vitest';
import {
  createLocalStorageInspectorHandler,
  LOCAL_STORAGE_INSPECTOR_MANIFEST,
} from '@/lib/tools/handlers/local-storage-inspector';
import type { StorageInspectorDeps } from '@/lib/tools/handlers/local-storage-inspector';
import { validateManifest } from '@/lib/tools/validate-manifest';
import { validateAgainstSchema } from '@/lib/tools/validate-schema';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
  policySet: null,
};

function makeStubDeps(overrides: Partial<StorageInspectorDeps> = {}): StorageInspectorDeps {
  return {
    getSessionCount: async () => 5,
    getRecentSessionTitles: async () => ['Chat 1', 'Chat 2', 'Chat 3'],
    getMemoryCount: async () => 42,
    getMemoryCategoryCounts: async () => ({ episodic: 20, semantic: 15, user: 5, checkpoint: 2 }),
    getSettingsSummary: async () => ({
      defaultProvider: 'openai',
      model: 'gpt-5.4',
      temperature: 0.7,
    }),
    ...overrides,
  };
}

describe('local_storage_inspector tool', () => {
  it('has a valid manifest', () => {
    const result = validateManifest(LOCAL_STORAGE_INSPECTOR_MANIFEST);
    expect(result.valid).toBe(true);
  });

  it('declares storage permission', () => {
    expect(LOCAL_STORAGE_INSPECTOR_MANIFEST.permissions).toContainEqual(
      expect.objectContaining({ type: 'storage' }),
    );
  });

  it('returns session summary for sessions scope', async () => {
    const handler = createLocalStorageInspectorHandler(makeStubDeps());
    const result = (await handler.execute({ scope: 'sessions' }, context)) as Record<string, unknown>;

    expect(result.scope).toBe('sessions');
    const summary = result.summary as Record<string, unknown>;
    expect(summary.totalSessions).toBe(5);
    expect(summary.recentTitles).toEqual(['Chat 1', 'Chat 2', 'Chat 3']);
  });

  it('returns memory summary for memories scope', async () => {
    const handler = createLocalStorageInspectorHandler(makeStubDeps());
    const result = (await handler.execute({ scope: 'memories' }, context)) as Record<string, unknown>;

    expect(result.scope).toBe('memories');
    const summary = result.summary as Record<string, unknown>;
    expect(summary.totalMemories).toBe(42);
    expect(summary.categoryCounts).toEqual({ episodic: 20, semantic: 15, user: 5, checkpoint: 2 });
  });

  it('returns sanitized settings summary', async () => {
    const handler = createLocalStorageInspectorHandler(makeStubDeps());
    const result = (await handler.execute({ scope: 'settings' }, context)) as Record<string, unknown>;

    expect(result.scope).toBe('settings');
    const summary = result.summary as Record<string, unknown>;
    expect(summary.defaultProvider).toBe('openai');
    expect(summary.model).toBe('gpt-5.4');
  });

  it('strips fields containing secret-related words from settings', async () => {
    const handler = createLocalStorageInspectorHandler(
      makeStubDeps({
        getSettingsSummary: async () => ({
          defaultProvider: 'openai',
          apiKey: 'sk-secret-123',
          api_secret: 'hidden',
          token: 'bearer-xyz',
          password: 'hunter2',
          model: 'gpt-5.4',
        }),
      }),
    );
    const result = (await handler.execute({ scope: 'settings' }, context)) as Record<string, unknown>;
    const summary = result.summary as Record<string, unknown>;

    expect(summary.defaultProvider).toBe('openai');
    expect(summary.model).toBe('gpt-5.4');
    expect(summary).not.toHaveProperty('apiKey');
    expect(summary).not.toHaveProperty('api_secret');
    expect(summary).not.toHaveProperty('token');
    expect(summary).not.toHaveProperty('password');
  });

  it('rejects invalid scope', async () => {
    const handler = createLocalStorageInspectorHandler(makeStubDeps());
    await expect(handler.execute({ scope: 'secrets' }, context)).rejects.toThrow(/invalid scope/i);
  });

  it('output validates against its own outputSchema for sessions', async () => {
    const handler = createLocalStorageInspectorHandler(makeStubDeps());
    const result = await handler.execute({ scope: 'sessions' }, context);
    const validation = validateAgainstSchema(result, LOCAL_STORAGE_INSPECTOR_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });
});
