import { describe, it, expect } from 'vitest';
import { SkillWorkspaceService } from '@/lib/skill-workspace/skill-workspace-service';
import {
  buildRuntimeCapabilitySnapshot,
  formatCapabilitySnapshotForPrompt,
} from '@/lib/runtime/runtime-capability-snapshot';
import type { RuntimeCapabilitySnapshotInput } from '@/lib/runtime/runtime-capability-snapshot';
import type { UUIDv7, IsoDateString, LlmProvider, LlmResponse, LlmResponseChunk, NormalizedMessage, ToolDefinition } from '@/types';
import type {
  SkillWorkspaceRepository,
  SkillWorkspaceArtifactRepository,
  SkillWorkspaceApprovalRefRepository,
} from '@/lib/db/repositories/interfaces';
import { makeAgentSettings } from '../runtime/runtime-test-helpers';

const skillId = '01942e8f-0000-7000-8000-000000000001' as UUIDv7;

function createInMemoryRepo<T extends { id: string }>() {
  const items = new Map<string, T>();
  return {
    get: async (id: string) => items.get(id),
    getAll: async () => [...items.values()],
    put: async (item: T) => { items.set(item.id, item); return item.id; },
    bulkPut: async (batch: T[]) => { batch.forEach(i => items.set(i.id, i)); return batch.map(i => i.id); },
    delete: async (id: string) => { items.delete(id); },
    count: async () => items.size,
    clear: async () => items.clear(),
  };
}

function createWorkspaceRepo(): SkillWorkspaceRepository {
  const base = createInMemoryRepo<any>();
  return {
    ...base,
    getBySkillId: async (sid: string) => [...(await base.getAll())].filter((w: any) => w.skillId === sid),
    getByStatus: async (status: string) => [...(await base.getAll())].filter((w: any) => w.status === status),
    getByName: async (name: string) => [...(await base.getAll())].filter((w: any) => w.name === name),
  } as unknown as SkillWorkspaceRepository;
}

function createArtifactRepo(): SkillWorkspaceArtifactRepository {
  const base = createInMemoryRepo<any>();
  return {
    ...base,
    getByWorkspaceId: async (wid: string) => [...(await base.getAll())].filter((a: any) => a.workspaceId === wid),
    getByStatus: async () => [],
    getBySkillId: async () => [],
  } as unknown as SkillWorkspaceArtifactRepository;
}

function createApprovalRefRepo(): SkillWorkspaceApprovalRefRepository {
  const base = createInMemoryRepo<any>();
  return {
    ...base,
    getByWorkspaceId: async () => [],
    getByApprovalId: async () => [],
  } as unknown as SkillWorkspaceApprovalRefRepository;
}

function makeMockProvider(): LlmProvider {
  return {
    id: 'openai', name: 'OpenAI',
    capabilities: { streaming: true, functionCalling: true, structuredOutput: true, vision: false, maxContextTokens: 128000 },
    async generateResponse(): Promise<LlmResponse> { return { textContent: '', toolCalls: [], stopReason: 'end_turn' }; },
    async generateStructuredResponse(): Promise<Record<string, unknown>> { return {}; },
    async *generateResponseStream(): AsyncGenerator<LlmResponseChunk> { yield { type: 'done', stopReason: 'end_turn' }; },
  };
}

function makeSnapshotInput(activeWorkspaces: RuntimeCapabilitySnapshotInput['activeWorkspaces'] = []): RuntimeCapabilitySnapshotInput {
  return {
    llmProvider: makeMockProvider(),
    settings: makeAgentSettings(),
    toolSummaries: [],
    skillSummaries: [],
    memoryCount: 0,
    hasApiKey: true,
    vaultHasSecrets: false,
    onboardingStage: 'onboarding_complete',
    locale: 'en',
    pendingApprovalCount: 0,
    activeWorkspaces,
  };
}

describe('Workspace lifecycle behavior', () => {
  it('paused workspace does not appear in active workspace snapshot', async () => {
    const wsRepo = createWorkspaceRepo();
    const service = new SkillWorkspaceService(wsRepo, createArtifactRepo(), createApprovalRefRepo());

    const ws = await service.create({ skillId, name: 'My Project' });
    await service.pause(ws.id);

    // Simulate what chat-runtime-runner does: query active workspaces
    const activeWorkspaces = await wsRepo.getByStatus('active');

    const snapshot = buildRuntimeCapabilitySnapshot(
      makeSnapshotInput(
        activeWorkspaces.map((w: any) => ({
          workspaceId: w.id,
          skillId: w.skillId,
          skillName: 'project-tracker',
          name: w.name,
          status: w.status,
          currentPhase: w.currentPhase,
        })),
      ),
    );

    expect(snapshot.activeWorkspaces).toHaveLength(0);
    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).not.toContain('### Active Workspaces');
  });

  it('archived workspace does not appear in active workspace snapshot', async () => {
    const wsRepo = createWorkspaceRepo();
    const service = new SkillWorkspaceService(wsRepo, createArtifactRepo(), createApprovalRefRepo());

    const ws = await service.create({ skillId, name: 'Old Project' });
    await service.archive(ws.id);

    const activeWorkspaces = await wsRepo.getByStatus('active');

    const snapshot = buildRuntimeCapabilitySnapshot(
      makeSnapshotInput(
        activeWorkspaces.map((w: any) => ({
          workspaceId: w.id,
          skillId: w.skillId,
          skillName: 'project-tracker',
          name: w.name,
          status: w.status,
          currentPhase: w.currentPhase,
        })),
      ),
    );

    expect(snapshot.activeWorkspaces).toHaveLength(0);
  });

  it('only active workspaces appear in snapshot when mixed statuses exist', async () => {
    const wsRepo = createWorkspaceRepo();
    const service = new SkillWorkspaceService(wsRepo, createArtifactRepo(), createApprovalRefRepo());

    const ws1 = await service.create({ skillId, name: 'Active Project' });
    const ws2 = await service.create({ skillId, name: 'Paused Project' });
    const ws3 = await service.create({ skillId, name: 'Archived Project' });
    await service.pause(ws2.id);
    await service.archive(ws3.id);

    const activeWorkspaces = await wsRepo.getByStatus('active');

    const snapshot = buildRuntimeCapabilitySnapshot(
      makeSnapshotInput(
        activeWorkspaces.map((w: any) => ({
          workspaceId: w.id,
          skillId: w.skillId,
          skillName: 'project-tracker',
          name: w.name,
          status: w.status,
          currentPhase: w.currentPhase,
        })),
      ),
    );

    expect(snapshot.activeWorkspaces).toHaveLength(1);
    expect(snapshot.activeWorkspaces[0].name).toBe('Active Project');

    const text = formatCapabilitySnapshotForPrompt(snapshot);
    expect(text).toContain('Active Project');
    expect(text).not.toContain('Paused Project');
    expect(text).not.toContain('Archived Project');
  });

  it('resumed workspace reappears in active snapshot', async () => {
    const wsRepo = createWorkspaceRepo();
    const service = new SkillWorkspaceService(wsRepo, createArtifactRepo(), createApprovalRefRepo());

    const ws = await service.create({ skillId, name: 'Toggleable' });
    await service.pause(ws.id);

    let active = await wsRepo.getByStatus('active');
    expect(active).toHaveLength(0);

    await service.resume(ws.id);

    active = await wsRepo.getByStatus('active');
    expect(active).toHaveLength(1);
    expect(active[0].name).toBe('Toggleable');
  });
});
