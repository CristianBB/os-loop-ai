import { describe, it, expect, beforeEach, vi } from 'vitest';
import { executeSkillModule } from '@/lib/skills/skill-module-executor';
import type { SkillModuleExecutorDeps, SkillModulePackage } from '@/lib/skills/skill-module-executor';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, SkillExecutionDefinition, RuntimeEvent, LlmProvider } from '@/types';
import { makeSkillId, resetSkillIdCounter, makeSkillManifest } from '../skill-test-helpers';

/**
 * Gmail Skill Integration Test
 *
 * Demonstrates a skill that:
 * 1. Uses OAuth to authenticate with Google
 * 2. Uses governed network access to call Gmail API
 * 3. Uses LLM to summarize retrieved emails
 */

const GMAIL_MODULE_SOURCE = `
export async function execute(args: Record<string, unknown>, host: any): Promise<unknown> {
  // Step 1: Get OAuth token for Gmail
  const token = await host.oauth.getToken("google-gmail");

  // Step 2: Fetch recent emails via governed network
  const response = await host.network.fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5", {
    method: "GET",
    headers: { Authorization: "Bearer " + token },
  });
  const data = await response.json();

  // Step 3: Summarize with LLM
  const summary = await host.llm.complete({
    purposeId: "email-summarize",
    systemPrompt: "Summarize the following email data concisely.",
    messages: [{ role: "user", content: JSON.stringify(data) }],
  });

  // Step 4: Store summary for later retrieval
  await host.storage.set("last-summary", summary.text);

  host.log.info("Gmail skill completed", { messageCount: data.messages?.length ?? 0 });

  return { summary: summary.text, messageCount: data.messages?.length ?? 0 };
}
`;

function makeDeps(overrides: Partial<SkillModuleExecutorDeps> = {}): SkillModuleExecutorDeps {
  return {
    toolRegistry: createToolRegistry(),
    eventBus: createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString }),
    llmProvider: {
      generateResponse: vi.fn().mockResolvedValue({
        textContent: 'You have 5 new emails: 2 from marketing, 1 urgent from boss, 2 newsletters.',
        toolCalls: [],
      }),
    } as unknown as LlmProvider,
    idGen: () => makeSkillId(),
    tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString,
    resolveBindingFn: vi.fn().mockResolvedValue('mock-client-id'),
    storageFns: {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
      list: vi.fn().mockResolvedValue([]),
    },
    oauthTokenStore: {
      getToken: vi.fn().mockResolvedValue({
        accessToken: 'ya29.mock-gmail-token',
        expiresAt: '2099-01-01T00:00:00.000Z',
      }),
      storeToken: vi.fn().mockResolvedValue(undefined),
    },
    oauthFlowInitiator: {
      startFlow: vi.fn().mockResolvedValue({
        accessToken: 'ya29.mock-gmail-token',
        expiresAt: '2099-01-01T00:00:00.000Z',
      }),
    },
    wasmModuleCache: { get: vi.fn().mockResolvedValue(null), set: vi.fn().mockResolvedValue(undefined) },
    wasmFetchFn: vi.fn(),
    fetchFn: vi.fn().mockResolvedValue(new Response(JSON.stringify({
      messages: [
        { id: '1', threadId: 't1' },
        { id: '2', threadId: 't2' },
        { id: '3', threadId: 't3' },
        { id: '4', threadId: 't4' },
        { id: '5', threadId: 't5' },
      ],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })),
    ...overrides,
  };
}

function makeGmailManifest() {
  return makeSkillManifest({
    capabilities: ['gmail-access', 'email-summarization'],
    permissions: [
      { kind: 'network', scope: 'gmail.googleapis.com', description: 'Access Gmail API' },
      { kind: 'llm', scope: 'email-summarize', description: 'Summarize emails' },
      { kind: 'storage', scope: 'local', description: 'Cache summaries' },
    ],
    oauth: [{
      providerId: 'google-gmail',
      displayName: 'Google Gmail',
      grantType: 'authorization_code',
      authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
      pkceRequired: true,
      clientIdBinding: 'google-client-id',
      redirectPath: '/oauth/callback/google',
    }],
    llmUsage: [{
      purposeId: 'email-summarize',
      kind: 'summarization',
      description: 'Summarize email contents',
      estimatedTokenBudget: 2000,
      modelPreference: null,
      temperatureHint: 0.3,
    }],
    sandbox: {
      isolation: 'standard',
      maxExecutionMs: 30000,
      maxMemoryMB: 64,
      allowedGlobals: [],
      networkRules: [
        { urlPattern: 'https://gmail.googleapis.com/**', methods: ['GET'], description: 'Gmail API read' },
      ],
    },
  });
}

describe('Gmail Skill (OAuth + Network + LLM)', () => {
  beforeEach(() => resetSkillIdCounter());

  it('authenticates via OAuth, fetches emails, and summarizes with LLM', async () => {
    const deps = makeDeps();
    const pkg: SkillModulePackage = {
      manifest: makeGmailManifest(),
      moduleSource: GMAIL_MODULE_SOURCE,
      compiledModule: null,
      skillName: 'gmail-summarizer',
    };
    const def: SkillExecutionDefinition = {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: {},
      timeout: 10000,
    };

    const result = await executeSkillModule(deps, def, pkg);

    expect(result.status).toBe('completed');
    expect(result.llmCallCount).toBe(1);

    const output = result.result as { summary: string; messageCount: number };
    expect(output.summary).toContain('5 new emails');
    expect(output.messageCount).toBe(5);
  });

  it('stores the summary via host.storage', async () => {
    const storageFns = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
      list: vi.fn().mockResolvedValue([]),
    };
    const deps = makeDeps({ storageFns });
    const pkg: SkillModulePackage = {
      manifest: makeGmailManifest(),
      moduleSource: GMAIL_MODULE_SOURCE,
      compiledModule: null,
      skillName: 'gmail-summarizer',
    };

    await executeSkillModule(deps, {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: {},
      timeout: 10000,
    }, pkg);

    expect(storageFns.set).toHaveBeenCalled();
  });

  it('emits skill lifecycle events', async () => {
    const events: RuntimeEvent[] = [];
    const eventBus = createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString });
    eventBus.subscribeAll((e) => events.push(e));
    const deps = makeDeps({ eventBus });
    const pkg: SkillModulePackage = {
      manifest: makeGmailManifest(),
      moduleSource: GMAIL_MODULE_SOURCE,
      compiledModule: null,
      skillName: 'gmail-summarizer',
    };

    await executeSkillModule(deps, {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: {},
      timeout: 10000,
    }, pkg);

    const types = events.map((e) => e.type);
    expect(types).toContain('skill.sandbox.started');
    expect(types).toContain('skill.started');
    expect(types).toContain('skill.llm.called');
    expect(types).toContain('skill.completed');
  });
});
