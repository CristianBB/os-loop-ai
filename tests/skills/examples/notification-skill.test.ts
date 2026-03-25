import { describe, it, expect, beforeEach, vi } from 'vitest';
import { executeSkillModule } from '@/lib/skills/skill-module-executor';
import type { SkillModuleExecutorDeps, SkillModulePackage } from '@/lib/skills/skill-module-executor';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, SkillExecutionDefinition, LlmProvider } from '@/types';
import { makeSkillId, resetSkillIdCounter, makeSkillManifest } from '../skill-test-helpers';

/**
 * Notification Skill Integration Test
 *
 * Demonstrates a skill that:
 * 1. Declares browser permissions (notifications)
 * 2. Uses host.storage for user preferences
 * 3. Emits progress events during execution
 */

const NOTIFICATION_MODULE_SOURCE = `
export async function execute(args: Record<string, unknown>, host: any): Promise<unknown> {
  host.events.emitProgress(0.1, "Loading preferences");

  // Load user preferences from storage
  const rawPrefs = await host.storage.get("notification-prefs");
  const prefs = rawPrefs ? JSON.parse(rawPrefs) : { enabled: true, quiet: false };

  if (!prefs.enabled) {
    host.log.info("Notifications disabled by user preference");
    return { sent: false, reason: "disabled" };
  }

  host.events.emitProgress(0.5, "Preparing notification");

  const title = args.title || "Notification";
  const body = args.body || "You have a new notification";
  const priority = prefs.quiet ? "low" : "normal";

  host.events.emitProgress(0.9, "Sending notification");

  // Store last notification time
  await host.storage.set("last-notification", JSON.stringify({
    title: title,
    body: body,
    sentAt: new Date().toISOString(),
  }));

  host.log.info("Notification sent", { title: title, priority: priority });

  return { sent: true, title: title, body: body, priority: priority };
}

export async function onConfigure(config: Record<string, unknown>, host: any): Promise<void> {
  await host.storage.set("notification-prefs", JSON.stringify(config));
}
`;

function makeDeps(overrides: Partial<SkillModuleExecutorDeps> = {}): SkillModuleExecutorDeps {
  return {
    toolRegistry: createToolRegistry(),
    eventBus: createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString }),
    llmProvider: { generateResponse: vi.fn() } as unknown as LlmProvider,
    idGen: () => makeSkillId(),
    tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString,
    resolveBindingFn: vi.fn(),
    storageFns: {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
      list: vi.fn().mockResolvedValue([]),
    },
    oauthTokenStore: { getToken: vi.fn().mockResolvedValue(null), storeToken: vi.fn() },
    oauthFlowInitiator: { startFlow: vi.fn() },
    wasmModuleCache: { get: vi.fn().mockResolvedValue(null), set: vi.fn() },
    wasmFetchFn: vi.fn(),
    fetchFn: vi.fn(),
    ...overrides,
  };
}

function makeNotificationManifest() {
  return makeSkillManifest({
    capabilities: ['notifications'],
    permissions: [
      { kind: 'browser', scope: 'notifications', description: 'Show desktop notifications', browserPermissions: ['notifications'] },
      { kind: 'storage', scope: 'local', description: 'Store notification preferences' },
    ],
    lifecycleHooks: ['onConfigure'],
    sandbox: {
      isolation: 'standard',
      maxExecutionMs: 5000,
      maxMemoryMB: 32,
      allowedGlobals: [],
      networkRules: [],
    },
  });
}

describe('Notification Skill (Browser Permissions + Storage)', () => {
  beforeEach(() => resetSkillIdCounter());

  it('sends notification with default preferences', async () => {
    const deps = makeDeps();
    const pkg: SkillModulePackage = {
      manifest: makeNotificationManifest(),
      moduleSource: NOTIFICATION_MODULE_SOURCE,
      compiledModule: null,
      skillName: 'notifier',
    };
    const def: SkillExecutionDefinition = {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: { title: 'Test Alert', body: 'Something happened' },
      timeout: 5000,
    };

    const result = await executeSkillModule(deps, def, pkg);
    expect(result.status).toBe('completed');

    const output = result.result as { sent: boolean; title: string; body: string; priority: string };
    expect(output.sent).toBe(true);
    expect(output.title).toBe('Test Alert');
    expect(output.body).toBe('Something happened');
    expect(output.priority).toBe('normal');
  });

  it('respects disabled preference from storage', async () => {
    const storageFns = {
      get: vi.fn().mockImplementation(async (key: string) => {
        if (key.includes('notification-prefs')) {
          return JSON.stringify({ enabled: false, quiet: false });
        }
        return null;
      }),
      set: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
      list: vi.fn().mockResolvedValue([]),
    };
    const deps = makeDeps({ storageFns });
    const pkg: SkillModulePackage = {
      manifest: makeNotificationManifest(),
      moduleSource: NOTIFICATION_MODULE_SOURCE,
      compiledModule: null,
      skillName: 'notifier',
    };

    const result = await executeSkillModule(deps, {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: { title: 'Test' },
      timeout: 5000,
    }, pkg);

    expect(result.status).toBe('completed');
    const output = result.result as { sent: boolean; reason: string };
    expect(output.sent).toBe(false);
    expect(output.reason).toBe('disabled');
  });

  it('uses quiet priority when preference is set', async () => {
    const storageFns = {
      get: vi.fn().mockImplementation(async (key: string) => {
        if (key.includes('notification-prefs')) {
          return JSON.stringify({ enabled: true, quiet: true });
        }
        return null;
      }),
      set: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
      list: vi.fn().mockResolvedValue([]),
    };
    const deps = makeDeps({ storageFns });
    const pkg: SkillModulePackage = {
      manifest: makeNotificationManifest(),
      moduleSource: NOTIFICATION_MODULE_SOURCE,
      compiledModule: null,
      skillName: 'notifier',
    };

    const result = await executeSkillModule(deps, {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: { title: 'Quiet Alert' },
      timeout: 5000,
    }, pkg);

    const output = result.result as { priority: string };
    expect(output.priority).toBe('low');
  });

  it('requires zero LLM calls', async () => {
    const deps = makeDeps();
    const pkg: SkillModulePackage = {
      manifest: makeNotificationManifest(),
      moduleSource: NOTIFICATION_MODULE_SOURCE,
      compiledModule: null,
      skillName: 'notifier',
    };

    const result = await executeSkillModule(deps, {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: {},
      timeout: 5000,
    }, pkg);

    expect(result.llmCallCount).toBe(0);
    expect(result.toolCallCount).toBe(0);
  });
});
