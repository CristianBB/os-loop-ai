import { describe, it, expect, beforeEach, vi } from 'vitest';
import { executeSkillModule } from '@/lib/skills/skill-module-executor';
import type { SkillModuleExecutorDeps, SkillModulePackage } from '@/lib/skills/skill-module-executor';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, SkillExecutionDefinition, LlmProvider } from '@/types';
import { makeSkillId, resetSkillIdCounter, makeSkillManifest } from '../skill-test-helpers';
import { makeStubToolHandler, makeToolManifest, resetToolIdCounter } from '../../tools/tools-test-helpers';

/**
 * Classifier Skill Integration Test
 *
 * Demonstrates a skill that:
 * 1. Makes a classification LLM call to categorize input
 * 2. Routes to different tools based on classification result
 * 3. Makes a second LLM call for summarization
 * 4. Tracks multiple LLM calls and tool calls
 */

const CLASSIFIER_MODULE_SOURCE = `
export async function execute(args: Record<string, unknown>, host: any): Promise<unknown> {
  const input = args.text || "";

  host.events.emitProgress(0.2, "Classifying input");

  // Step 1: Classify the input
  const classification = await host.llm.complete({
    purposeId: "classify",
    systemPrompt: "Classify the following text into exactly one category: bug_report, feature_request, question, other. Respond with only the category name.",
    messages: [{ role: "user", content: input }],
  });

  const category = classification.text.trim().toLowerCase();
  host.log.info("Classification result", { category: category });

  host.events.emitProgress(0.5, "Processing based on category: " + category);

  // Step 2: Route to appropriate tool based on classification
  let toolResult;
  if (category.includes("bug")) {
    toolResult = await host.tools.callTool("create_issue", { type: "bug", text: input });
  } else if (category.includes("feature")) {
    toolResult = await host.tools.callTool("create_issue", { type: "feature", text: input });
  } else {
    toolResult = { action: "logged", category: category };
  }

  host.events.emitProgress(0.8, "Generating summary");

  // Step 3: Summarize the action taken
  const summary = await host.llm.complete({
    purposeId: "summarize-action",
    systemPrompt: "Summarize what action was taken for this input in one sentence.",
    messages: [
      { role: "user", content: "Input: " + input + "\\nCategory: " + category + "\\nAction: " + JSON.stringify(toolResult) },
    ],
  });

  return {
    category: category,
    toolResult: toolResult,
    summary: summary.text,
    llmCalls: 2,
  };
}
`;

function makeDeps(overrides: Partial<SkillModuleExecutorDeps> = {}): SkillModuleExecutorDeps {
  let llmCallCount = 0;
  return {
    toolRegistry: createToolRegistry(),
    eventBus: createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString }),
    llmProvider: {
      generateResponse: vi.fn().mockImplementation(async () => {
        llmCallCount++;
        if (llmCallCount === 1) {
          return { textContent: 'bug_report', toolCalls: [] };
        }
        return { textContent: 'Created a bug report issue for the reported problem.', toolCalls: [] };
      }),
    } as unknown as LlmProvider,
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

function makeClassifierManifest() {
  return makeSkillManifest({
    capabilities: ['text-classification', 'issue-creation'],
    permissions: [
      { kind: 'llm', scope: 'classify', description: 'Classify input text' },
      { kind: 'llm', scope: 'summarize-action', description: 'Summarize action taken' },
    ],
    llmUsage: [
      {
        purposeId: 'classify',
        kind: 'classification',
        description: 'Classify input text into categories',
        estimatedTokenBudget: 500,
        modelPreference: null,
        temperatureHint: 0.0,
      },
      {
        purposeId: 'summarize-action',
        kind: 'summarization',
        description: 'Summarize the action taken',
        estimatedTokenBudget: 1000,
        modelPreference: null,
        temperatureHint: 0.5,
      },
    ],
    sandbox: {
      isolation: 'standard',
      maxExecutionMs: 30000,
      maxMemoryMB: 64,
      allowedGlobals: [],
      networkRules: [],
    },
  });
}

describe('Classifier Skill (Multi-LLM-call + Tool Routing)', () => {
  beforeEach(() => {
    resetSkillIdCounter();
    resetToolIdCounter();
  });

  it('classifies as bug_report and routes to create_issue tool', async () => {
    const toolRegistry = createToolRegistry();
    const issueToolManifest = makeToolManifest({ name: 'create_issue' });
    toolRegistry.register(makeStubToolHandler(issueToolManifest, { issueId: 'BUG-123', created: true }));

    const deps = makeDeps({ toolRegistry });
    const pkg: SkillModulePackage = {
      manifest: makeClassifierManifest(),
      moduleSource: CLASSIFIER_MODULE_SOURCE,
      compiledModule: null,
      skillName: 'classifier',
    };
    const def: SkillExecutionDefinition = {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: { text: 'The app crashes when I click the save button' },
      timeout: 10000,
    };

    const result = await executeSkillModule(deps, def, pkg);

    expect(result.status).toBe('completed');
    expect(result.llmCallCount).toBe(2);
    expect(result.toolCallCount).toBe(1);

    const output = result.result as { category: string; toolResult: unknown; summary: string };
    expect(output.category).toBe('bug_report');
    expect(output.summary).toContain('bug report');
  });

  it('classifies as feature_request and routes to create_issue tool', async () => {
    let callIdx = 0;
    const llmProvider = {
      generateResponse: vi.fn().mockImplementation(async () => {
        callIdx++;
        if (callIdx === 1) return { textContent: 'feature_request', toolCalls: [] };
        return { textContent: 'Created a feature request for dark mode.', toolCalls: [] };
      }),
    } as unknown as LlmProvider;

    const toolRegistry = createToolRegistry();
    const issueToolManifest = makeToolManifest({ name: 'create_issue' });
    toolRegistry.register(makeStubToolHandler(issueToolManifest, { issueId: 'FEAT-456', created: true }));

    const deps = makeDeps({ toolRegistry, llmProvider });
    const pkg: SkillModulePackage = {
      manifest: makeClassifierManifest(),
      moduleSource: CLASSIFIER_MODULE_SOURCE,
      compiledModule: null,
      skillName: 'classifier',
    };

    const result = await executeSkillModule(deps, {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: { text: 'Please add dark mode support' },
      timeout: 10000,
    }, pkg);

    expect(result.status).toBe('completed');
    const output = result.result as { category: string };
    expect(output.category).toBe('feature_request');
    expect(result.llmCallCount).toBe(2);
    expect(result.toolCallCount).toBe(1);
  });

  it('classifies as question and skips tool call', async () => {
    let callIdx = 0;
    const llmProvider = {
      generateResponse: vi.fn().mockImplementation(async () => {
        callIdx++;
        if (callIdx === 1) return { textContent: 'question', toolCalls: [] };
        return { textContent: 'Logged the question for review.', toolCalls: [] };
      }),
    } as unknown as LlmProvider;

    const deps = makeDeps({ llmProvider });
    const pkg: SkillModulePackage = {
      manifest: makeClassifierManifest(),
      moduleSource: CLASSIFIER_MODULE_SOURCE,
      compiledModule: null,
      skillName: 'classifier',
    };

    const result = await executeSkillModule(deps, {
      skillId: makeSkillId(),
      executionId: makeSkillId(),
      runId: makeSkillId(),
      args: { text: 'How do I configure the database?' },
      timeout: 10000,
    }, pkg);

    expect(result.status).toBe('completed');
    const output = result.result as { category: string; toolResult: { action: string } };
    expect(output.category).toBe('question');
    expect(output.toolResult.action).toBe('logged');
    expect(result.llmCallCount).toBe(2);
    expect(result.toolCallCount).toBe(0);
  });
});
