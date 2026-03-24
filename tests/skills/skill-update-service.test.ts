import { describe, it, expect, beforeEach, vi } from 'vitest';
import { updateSkillWithLlm } from '@/lib/skills/skill-update-service';
import type { SkillUpdateDeps } from '@/lib/skills/skill-update-service';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import type { SkillDraft, SkillPackage, UUIDv7, IsoDateString, LlmProvider, LlmResponse } from '@/types';
import type { SkillDraftRepository, SkillPackageRepository } from '@/lib/db/repositories/interfaces';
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

const UPDATED_SKILL_JSON = JSON.stringify({
  name: 'gmail-reader-v2',
  description: 'Reads and filters emails from Gmail',
  capabilities: ['email-read', 'email-filter'],
  inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  outputSchema: { type: 'object', properties: { emails: { type: 'array' } }, required: ['emails'] },
  moduleSource: 'export async function execute(args, host) { const result = await host.llm.complete({ purposeId: "search-filter", systemPrompt: "Search and filter Gmail", messages: [{ role: "user", content: args.query }] }); return { emails: [result] }; }',
});

function createMockLlmProvider(textContent: string | null = UPDATED_SKILL_JSON): LlmProvider {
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

describe('SkillUpdateService', () => {
  let deps: SkillUpdateDeps;
  let draftRepo: SkillDraftRepository;
  let packageRepo: SkillPackageRepository;
  let mockLlm: LlmProvider;
  let existingPkg: SkillPackage;

  beforeEach(async () => {
    resetSkillIdCounter();
    draftRepo = createDraftRepo();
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
    skillRegistry.register(existingPkg);

    deps = {
      llmProvider: mockLlm,
      packageRepo,
      draftRepo,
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

    const generateFn = mockLlm.generateResponse as ReturnType<typeof vi.fn>;
    const [, messages] = generateFn.mock.calls[0];
    expect(messages[0].content).toContain('gmail-reader');
    expect(messages[0].content).toContain('email-read');
  });

  it('includes requested changes in LLM prompt', async () => {
    await updateSkillWithLlm(deps, existingPkg.id, { addFilter: true, maxResults: 50 });

    const generateFn = mockLlm.generateResponse as ReturnType<typeof vi.fn>;
    const [, messages] = generateFn.mock.calls[0];
    expect(messages[0].content).toContain('addFilter');
    expect(messages[0].content).toContain('50');
  });

  it('propagates LLM parse errors', async () => {
    deps.llmProvider = createMockLlmProvider('This is not JSON at all');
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

  it('creates draft with agent authorship', async () => {
    await updateSkillWithLlm(deps, existingPkg.id, {});

    const drafts = await draftRepo.getAll();
    expect(drafts.length).toBe(1);
    expect(drafts[0].authorship.origin).toBe('agent');
  });
});
