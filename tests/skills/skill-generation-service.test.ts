import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  generateSkill,
  parseModuleFromLlm,
  validateGeneratedModule,
  buildGenerationSystemPrompt,
} from '@/lib/skills/skill-generation-service';
import type { SkillGenerationDeps } from '@/lib/skills/skill-generation-service';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import type { SkillDraft, SkillPackage, UUIDv7, IsoDateString, LlmProvider, LlmResponse } from '@/types';
import type { SkillDraftRepository, SkillPackageRepository } from '@/lib/db/repositories/interfaces';
import { makeSkillId, resetSkillIdCounter } from './skill-test-helpers';

function createInMemoryRepo<T extends { id: string }>() {
  const store = new Map<string, T>();
  return {
    async get(id: string) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(entity: T) { store.set(entity.id, entity); return entity.id; },
    async bulkPut(entities: T[]) { entities.forEach((e) => store.set(e.id, e)); return entities.map((e) => e.id); },
    async delete(id: string) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
  };
}

function createDraftRepo(): SkillDraftRepository {
  const base = createInMemoryRepo<SkillDraft>();
  return {
    ...base,
    async getBySourceType() { return []; },
    async getByAuthorshipOrigin() { return []; },
  };
}

function createPackageRepo(): SkillPackageRepository {
  const base = createInMemoryRepo<SkillPackage>();
  return {
    ...base,
    async getByLifecycleState() { return []; },
    async getBySourceType() { return []; },
  };
}

const VALID_SKILL_JSON = JSON.stringify({
  name: 'gmail-reader',
  description: 'Reads emails from Gmail inbox',
  capabilities: ['email-read'],
  inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  outputSchema: { type: 'object', properties: { emails: { type: 'array' } }, required: ['emails'] },
  moduleSource: 'export async function execute(args, host) { const result = await host.llm.complete({ purposeId: "search", systemPrompt: "Search Gmail", messages: [{ role: "user", content: args.query }] }); return { emails: [result] }; }',
});

function createMockLlmProvider(textContent: string | null = VALID_SKILL_JSON): LlmProvider {
  return {
    id: 'test-provider',
    name: 'Test Provider',
    capabilities: {
      streaming: false,
      functionCalling: true,
      vision: false,
      maxContextTokens: 8000,
    },
    generateResponse: vi.fn(async (): Promise<LlmResponse> => ({
      textContent,
      toolCalls: [],
      stopReason: 'end_turn',
    })),
    async *generateResponseStream() {
      yield { type: 'done' as const, stopReason: 'end_turn' as const };
    },
  };
}

describe('SkillGenerationService', () => {
  let deps: SkillGenerationDeps;
  let draftRepo: SkillDraftRepository;
  let packageRepo: SkillPackageRepository;
  let mockLlm: LlmProvider;

  beforeEach(() => {
    resetSkillIdCounter();
    draftRepo = createDraftRepo();
    packageRepo = createPackageRepo();
    mockLlm = createMockLlmProvider();
    deps = {
      llmProvider: mockLlm,
      draftRepo,
      packageRepo,
      skillRegistry: createSkillRegistry(),
      toolRegistry: createToolRegistry(),
      idGen: () => makeSkillId(),
      tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString,
    };
  });

  describe('parseModuleFromLlm', () => {
    it('parses direct JSON', () => {
      const result = parseModuleFromLlm(VALID_SKILL_JSON);
      expect(result.name).toBe('gmail-reader');
      expect(result.moduleSource).toContain('execute');
    });

    it('extracts JSON from markdown fences', () => {
      const wrapped = `Here is the skill:\n\`\`\`json\n${VALID_SKILL_JSON}\n\`\`\`\nDone!`;
      const result = parseModuleFromLlm(wrapped);
      expect(result.name).toBe('gmail-reader');
    });

    it('extracts JSON by brace-matching', () => {
      const wrapped = `Sure! ${VALID_SKILL_JSON} Hope this helps.`;
      const result = parseModuleFromLlm(wrapped);
      expect(result.name).toBe('gmail-reader');
    });

    it('throws on completely invalid output', () => {
      expect(() => parseModuleFromLlm("I can't generate skills.")).toThrow(
        /Failed to parse LLM output/,
      );
    });
  });

  describe('validateGeneratedModule', () => {
    it('accepts valid module source', () => {
      expect(() => validateGeneratedModule(
        'export async function execute(args, host) { return { result: "ok" }; }',
      )).not.toThrow();
    });

    it('rejects empty module source', () => {
      expect(() => validateGeneratedModule('')).toThrow(/non-empty moduleSource/);
    });

    it('rejects module without execute function', () => {
      expect(() => validateGeneratedModule('export function run() { return 1; }')).toThrow(
        /execute/,
      );
    });
  });

  describe('generateSkill', () => {
    it('creates and activates a skill from valid LLM output', async () => {
      const result = await generateSkill(deps, 'Read Gmail emails', ['Must use Gmail API v1']);

      expect(result.skillId).toBeTruthy();
      expect(result.skillName).toBe('gmail-reader');

      // Draft was created and persisted
      const drafts = await draftRepo.getAll();
      expect(drafts.length).toBe(1);
      expect(drafts[0].sourceType).toBe('generated');
      expect(drafts[0].authorship.origin).toBe('agent');

      // Package was activated
      const packages = await packageRepo.getAll();
      expect(packages.length).toBe(1);
      expect(packages[0].lifecycleState).toBe('ready');
      expect(packages[0].name).toBe('gmail-reader');

      // Registered in skill registry
      const resolved = deps.skillRegistry.resolve(result.skillId);
      expect(resolved).toBeTruthy();
      expect(resolved!.package.name).toBe('gmail-reader');
    });

    it('passes constraints to LLM user message', async () => {
      await generateSkill(deps, 'Read emails', ['Must use OAuth2', 'Handle rate limits']);

      const generateFn = mockLlm.generateResponse as ReturnType<typeof vi.fn>;
      const [, messages] = generateFn.mock.calls[0];
      expect(messages[0].content).toContain('Must use OAuth2');
      expect(messages[0].content).toContain('Handle rate limits');
    });

    it('includes tool and skill summaries in system prompt', async () => {
      await generateSkill(deps, 'Test skill', []);

      const generateFn = mockLlm.generateResponse as ReturnType<typeof vi.fn>;
      const [systemPrompt] = generateFn.mock.calls[0];
      expect(systemPrompt).toContain('Available tools:');
      expect(systemPrompt).toContain('Available skills:');
    });

    it('throws on empty LLM response', async () => {
      deps.llmProvider = createMockLlmProvider(null);
      await expect(generateSkill(deps, 'Test', [])).rejects.toThrow(/empty response/);
    });

    it('throws on completely invalid LLM output', async () => {
      deps.llmProvider = createMockLlmProvider('Sorry, I cannot do that.');
      await expect(generateSkill(deps, 'Test', [])).rejects.toThrow(/Failed to parse/);
    });

    it('throws on LLM output with missing moduleSource', async () => {
      const badJson = JSON.stringify({
        name: 'bad-skill',
        description: 'Bad',
        capabilities: ['test'],
        moduleSource: '',
      });
      deps.llmProvider = createMockLlmProvider(badJson);
      await expect(generateSkill(deps, 'Test', [])).rejects.toThrow(/non-empty moduleSource/);
    });

    it('throws when generated skill has empty name', async () => {
      const badJson = JSON.stringify({
        name: '',
        description: 'Test',
        capabilities: ['test'],
        moduleSource: 'export async function execute(args, host) { return {}; }',
      });
      deps.llmProvider = createMockLlmProvider(badJson);
      await expect(generateSkill(deps, 'Test', [])).rejects.toThrow(/missing required field "name"/);
    });

    it('throws when generated skill has no capabilities', async () => {
      const badJson = JSON.stringify({
        name: 'test',
        description: 'Test',
        capabilities: [],
        moduleSource: 'export async function execute(args, host) { return {}; }',
      });
      deps.llmProvider = createMockLlmProvider(badJson);
      await expect(generateSkill(deps, 'Test', [])).rejects.toThrow(/at least one capability/);
    });

    it('handles JSON wrapped in markdown fences', async () => {
      deps.llmProvider = createMockLlmProvider(`\`\`\`json\n${VALID_SKILL_JSON}\n\`\`\``);
      const result = await generateSkill(deps, 'Test', []);
      expect(result.skillName).toBe('gmail-reader');
    });
  });

  describe('buildGenerationSystemPrompt', () => {
    it('includes tool names in prompt', () => {
      const prompt = buildGenerationSystemPrompt(
        [{ name: 'my_tool', description: 'Does things' }],
        [],
      );
      expect(prompt).toContain('my_tool');
      expect(prompt).toContain('Does things');
    });

    it('includes skill names in prompt', () => {
      const prompt = buildGenerationSystemPrompt(
        [],
        [{ name: 'existing-skill', description: 'Already installed' }],
      );
      expect(prompt).toContain('existing-skill');
      expect(prompt).toContain('Already installed');
    });

    it('shows (none) when no tools or skills available', () => {
      const prompt = buildGenerationSystemPrompt([], []);
      expect(prompt).toContain('(none)');
    });
  });
});
