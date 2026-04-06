import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createHostLlm } from '@/lib/skills/host/host-llm-capability';
import type { HostLlmDeps } from '@/lib/skills/host/host-llm-capability';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEvent, LlmProvider, LlmResponse, UUIDv7, IsoDateString } from '@/types';
import type { SkillLlmUsageDeclaration } from '@/types/skill-manifest';

function createMockEventBus(): RuntimeEventBus & { events: RuntimeEvent[] } {
  const events: RuntimeEvent[] = [];
  return {
    events,
    subscribe: vi.fn(() => () => {}),
    subscribeAll: vi.fn(() => () => {}),
    emit: vi.fn((e) => events.push(e)),
  };
}

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
let counter = 0;
const idGen = () => `id-${++counter}` as UUIDv7;
const tsGen = () => ts;

function createMockLlmProvider(textContent = 'LLM response text'): LlmProvider {
  const response: LlmResponse = {
    textContent,
    toolCalls: [],
    stopReason: 'end_turn',
  };
  return {
    id: 'mock-provider',
    name: 'Mock LLM',
    capabilities: { streaming: false, functionCalling: false, structuredOutput: false, vision: false, maxContextTokens: 4096 },
    generateResponse: vi.fn().mockResolvedValue(response),
    generateStructuredResponse: vi.fn().mockResolvedValue({}),
    generateResponseStream: vi.fn(),
  };
}

function makeDeclaredUsage(purposeId = 'classify-intent'): SkillLlmUsageDeclaration {
  return {
    purposeId,
    kind: 'classification',
    description: 'Classifies user intent',
    estimatedTokenBudget: 1000,
    modelPreference: null,
    temperatureHint: null,
  };
}

describe('createHostLlm', () => {
  let eventBus: ReturnType<typeof createMockEventBus>;
  let llmProvider: LlmProvider;
  let onLlmCall: ReturnType<typeof vi.fn>;
  let deps: HostLlmDeps;

  beforeEach(() => {
    counter = 0;
    eventBus = createMockEventBus();
    llmProvider = createMockLlmProvider();
    onLlmCall = vi.fn();
    deps = {
      llmProvider,
      declaredUsage: [makeDeclaredUsage('classify-intent')],
      eventBus,
      runId: 'run-1' as UUIDv7,
      skillId: 'skill-1' as UUIDv7,
      idGen,
      tsGen,
      onLlmCall,
    };
  });

  it('completes LLM call with valid purposeId', async () => {
    const host = createHostLlm(deps);
    const result = await host.complete({
      purposeId: 'classify-intent',
      systemPrompt: 'You are a classifier',
      messages: [{ role: 'user', content: 'Hello world' }],
    });

    expect(result.text).toBe('LLM response text');
    expect(result.tokensUsed).toBeDefined();
    expect(result.tokensUsed.prompt).toBeGreaterThan(0);
    expect(result.tokensUsed.completion).toBe('LLM response text'.length);
  });

  it('rejects LLM call with undeclared purposeId', async () => {
    const host = createHostLlm(deps);
    await expect(
      host.complete({
        purposeId: 'unknown-purpose',
        systemPrompt: 'test',
        messages: [{ role: 'user', content: 'test' }],
      }),
    ).rejects.toThrow('LLM call with purposeId "unknown-purpose" is not declared');
  });

  it('emits skill.llm.called event', async () => {
    const host = createHostLlm(deps);
    await host.complete({
      purposeId: 'classify-intent',
      systemPrompt: 'You classify things',
      messages: [{ role: 'user', content: 'Classify this' }],
    });

    expect(eventBus.events).toHaveLength(1);
    const event = eventBus.events[0];
    expect(event.type).toBe('skill.llm.called');
    expect(event.payload).toEqual({
      skillId: 'skill-1',
      purposeId: 'classify-intent',
      tokensUsed: {
        prompt: 'Classify this'.length,
        completion: 'LLM response text'.length,
      },
    });
  });

  it('calls onLlmCall counter', async () => {
    const host = createHostLlm(deps);
    await host.complete({
      purposeId: 'classify-intent',
      systemPrompt: 'test',
      messages: [{ role: 'user', content: 'test' }],
    });

    expect(onLlmCall).toHaveBeenCalledTimes(1);
  });

  it('routes through LLM provider', async () => {
    const host = createHostLlm(deps);
    await host.complete({
      purposeId: 'classify-intent',
      systemPrompt: 'System prompt here',
      messages: [
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Hi' },
      ],
    });

    expect(llmProvider.generateResponse).toHaveBeenCalledWith(
      'System prompt here',
      [
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Hi' },
      ],
      [],
    );
  });

  it('lists declared purposes in error message when purposeId is undeclared', async () => {
    deps.declaredUsage = [makeDeclaredUsage('purpose-a'), makeDeclaredUsage('purpose-b')];
    const host = createHostLlm(deps);

    await expect(
      host.complete({
        purposeId: 'not-declared',
        systemPrompt: 'test',
        messages: [{ role: 'user', content: 'x' }],
      }),
    ).rejects.toThrow('Declared purposes: purpose-a, purpose-b');
  });

  describe('structured output', () => {
    const outputSchema = {
      name: 'PhaseArtifactOutput',
      schema: {
        type: 'object',
        properties: {
          body: { type: 'string' },
        },
        required: ['body'],
      },
    };

    it('routes to generateStructuredResponse when outputSchema is present', async () => {
      const structuredResult = { body: '# Summary\n\nAll good.' };
      (llmProvider.generateStructuredResponse as ReturnType<typeof vi.fn>).mockResolvedValue(structuredResult);

      const host = createHostLlm(deps);
      const result = await host.complete({
        purposeId: 'classify-intent',
        systemPrompt: 'You produce structured output',
        messages: [{ role: 'user', content: 'Generate artifact' }],
        outputSchema,
      });

      expect(result.structured).toEqual(structuredResult);
      expect(result.text).toBe(JSON.stringify(structuredResult));
      expect(llmProvider.generateStructuredResponse).toHaveBeenCalledTimes(1);
      expect(llmProvider.generateResponse).not.toHaveBeenCalled();
    });

    it('passes converted Zod schema to provider', async () => {
      (llmProvider.generateStructuredResponse as ReturnType<typeof vi.fn>).mockResolvedValue({ body: 'test' });

      const host = createHostLlm(deps);
      await host.complete({
        purposeId: 'classify-intent',
        systemPrompt: 'test',
        messages: [{ role: 'user', content: 'test' }],
        outputSchema,
      });

      const call = (llmProvider.generateStructuredResponse as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(call[0]).toBe('test');
      expect(call[2].name).toBe('PhaseArtifactOutput');
      expect(call[2].zodSchema).toBeDefined();
    });

    it('emits audit event for structured output calls', async () => {
      (llmProvider.generateStructuredResponse as ReturnType<typeof vi.fn>).mockResolvedValue({ body: 'x' });

      const host = createHostLlm(deps);
      await host.complete({
        purposeId: 'classify-intent',
        systemPrompt: 'test',
        messages: [{ role: 'user', content: 'test' }],
        outputSchema,
      });

      expect(eventBus.events).toHaveLength(1);
      expect(eventBus.events[0].type).toBe('skill.llm.called');
    });

    it('calls onLlmCall for structured output', async () => {
      (llmProvider.generateStructuredResponse as ReturnType<typeof vi.fn>).mockResolvedValue({ body: 'x' });

      const host = createHostLlm(deps);
      await host.complete({
        purposeId: 'classify-intent',
        systemPrompt: 'test',
        messages: [{ role: 'user', content: 'test' }],
        outputSchema,
      });

      expect(onLlmCall).toHaveBeenCalledTimes(1);
    });

    it('does not set structured field when no outputSchema', async () => {
      const host = createHostLlm(deps);
      const result = await host.complete({
        purposeId: 'classify-intent',
        systemPrompt: 'test',
        messages: [{ role: 'user', content: 'test' }],
      });

      expect(result.structured).toBeUndefined();
    });
  });
});
