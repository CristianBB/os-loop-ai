import { describe, it, expect, beforeEach, vi } from 'vitest';
import { updateSkillWithLlm } from '@/lib/skills/skill-update-service';
import type { SkillUpdateDeps } from '@/lib/skills/skill-update-service';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { buildFromLegacyPackage } from './skill-test-helpers';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import type { SkillPackage, UUIDv7, IsoDateString, LlmProvider, LlmResponse } from '@/types';
import type { SkillPackageRepository } from '@/lib/db/repositories/interfaces';
import { makeSkillId, makeSkillPackage, makeSkillManifest, resetSkillIdCounter } from './skill-test-helpers';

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

function createPackageRepo(): SkillPackageRepository {
  const base = createInMemoryRepo<SkillPackage>();
  return {
    ...base,
    async getByLifecycleState() { return []; },
    async getBySourceType() { return []; },
    async getByAuthorshipOrigin() { return []; },
  };
}

const UPDATED_SKILL_RAW_JSON = JSON.stringify({
  name: 'gmail-reader-v2',
  description: 'Reads and filters emails from Gmail',
  capabilities: ['email-read', 'email-filter'],
  inputSchema: [{ name: 'query', type: 'string', description: 'Search query', required: true }],
  outputSchema: [{ name: 'emails', type: 'array', description: 'Email results', required: true }],
  moduleSource: 'export async function execute(args, host) { const result = await host.llm.complete({ purposeId: "search-filter", systemPrompt: "Search and filter Gmail", messages: [{ role: "user", content: args.query }] }); return { emails: [result] }; }',
  manifestJson: JSON.stringify({
    oauth: [],
    llmUsage: [],
    wasm: [],
    permissions: [],
    requiredBindings: [],
    sandbox: { isolation: 'standard', maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
  }),
});

function createMockLlmProvider(textContent: string | null = UPDATED_SKILL_RAW_JSON): LlmProvider {
  return {
    id: 'test-provider',
    name: 'Test Provider',
    capabilities: {
      streaming: false,
      functionCalling: true,
      structuredOutput: true,
      vision: false,
      maxContextTokens: 8000,
    },
    generateResponse: vi.fn(async (): Promise<LlmResponse> => ({
      textContent,
      toolCalls: [],
      stopReason: 'end_turn',
    })),
    generateStructuredResponse: vi.fn(async (): Promise<Record<string, unknown>> => {
      if (!textContent) throw new Error('LLM returned empty response when updating skill');
      return JSON.parse(textContent) as Record<string, unknown>;
    }),
    async *generateResponseStream() {
      yield { type: 'done' as const, stopReason: 'end_turn' as const };
    },
  };
}

describe('SkillUpdateService', () => {
  let deps: SkillUpdateDeps;
  let packageRepo: SkillPackageRepository;
  let mockLlm: LlmProvider;
  let existingPkg: SkillPackage;

  beforeEach(async () => {
    resetSkillIdCounter();
    packageRepo = createPackageRepo();
    mockLlm = createMockLlmProvider();

    existingPkg = makeSkillPackage({
      name: 'gmail-reader',
      description: 'Reads emails from Gmail',
      version: '1.0.0',
      manifest: makeSkillManifest({ capabilities: ['email-read'] }),
      moduleSource: 'export async function execute(args, host) { return "original"; }',
    });
    await packageRepo.put(existingPkg);

    const skillRegistry = createSkillRegistry();
    const { definition, version, instance } = buildFromLegacyPackage(existingPkg);
    skillRegistry.register(definition, version, instance);

    deps = {
      llmProvider: mockLlm,
      packageRepo,
      skillRegistry,
      toolRegistry: createToolRegistry(),
      idGen: () => makeSkillId(),
      tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString,
    };
  });

  it('updates existing skill successfully', async () => {
    const result = await updateSkillWithLlm(deps, existingPkg.id, { addFilter: true });

    expect(result.skillId).toBeTruthy();
    expect(result.skillId).not.toBe(existingPkg.id);
    expect(result.newVersion).toBe('1.1.0');

    // New package created
    const packages = await packageRepo.getAll();
    const newPkg = packages.find((p) => p.id === result.skillId);
    expect(newPkg).toBeTruthy();
    expect(newPkg!.name).toBe('gmail-reader-v2');
    expect(newPkg!.lifecycleState).toBe('ready');

    // Old package disabled
    const oldPkg = packages.find((p) => p.id === existingPkg.id);
    expect(oldPkg!.lifecycleState).toBe('disabled');
  });

  it('throws when skill not found', async () => {
    await expect(
      updateSkillWithLlm(deps, 'nonexistent-id', {}),
    ).rejects.toThrow(/Skill package not found/);
  });

  it('includes current skill definition in LLM prompt', async () => {
    await updateSkillWithLlm(deps, existingPkg.id, { description: 'add filter' });

    const generateFn = mockLlm.generateStructuredResponse as ReturnType<typeof vi.fn>;
    const [, messages] = generateFn.mock.calls[0];
    expect(messages[0].content).toContain('gmail-reader');
    expect(messages[0].content).toContain('email-read');
  });

  it('includes requested changes in LLM prompt', async () => {
    await updateSkillWithLlm(deps, existingPkg.id, { addFilter: true, maxResults: 50 });

    const generateFn = mockLlm.generateStructuredResponse as ReturnType<typeof vi.fn>;
    const [, messages] = generateFn.mock.calls[0];
    expect(messages[0].content).toContain('addFilter');
    expect(messages[0].content).toContain('50');
  });

  it('propagates structured output errors', async () => {
    const errorProvider: LlmProvider = {
      ...createMockLlmProvider(),
      generateStructuredResponse: vi.fn(async () => { throw new Error('Failed to parse structured output'); }),
    };
    deps.llmProvider = errorProvider;
    await expect(
      updateSkillWithLlm(deps, existingPkg.id, {}),
    ).rejects.toThrow(/Failed to parse/);
  });

  it('throws on empty LLM response', async () => {
    deps.llmProvider = createMockLlmProvider(null);
    await expect(
      updateSkillWithLlm(deps, existingPkg.id, {}),
    ).rejects.toThrow(/empty response/);
  });

  it('creates new package with agent authorship', async () => {
    await updateSkillWithLlm(deps, existingPkg.id, {});

    const allPackages = await packageRepo.getAll();
    // Original (disabled) + new activated package
    expect(allPackages.length).toBe(2);
    const newPkg = allPackages.find((p) => p.id !== existingPkg.id);
    expect(newPkg).toBeDefined();
    expect(newPkg!.authorship.origin).toBe('agent');
  });
});
