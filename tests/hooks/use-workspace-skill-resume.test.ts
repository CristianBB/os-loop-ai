import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useWorkspaceSkillResume } from '@/hooks/use-workspace-skill-resume';
import type { SkillWorkspace } from '@/types/skill-workspace';
import type { WorkspaceRun } from '@/types/workspace-run';
import type { UUIDv7 } from '@/types';

const mockSkillDefGet = vi.fn();

vi.mock('@/lib/db/database', () => ({
  getDatabase: () => ({
    skillDefinitions: {
      get: mockSkillDefGet,
    },
  }),
}));

function makeWorkspace(overrides?: Partial<SkillWorkspace>): SkillWorkspace {
  return {
    id: 'ws-1' as UUIDv7,
    skillId: 'def-1' as UUIDv7,
    name: 'Test Workspace',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  } as SkillWorkspace;
}

function makeRun(overrides?: Partial<WorkspaceRun>): WorkspaceRun {
  return {
    id: 'run-1' as UUIDv7,
    workspaceId: 'ws-1' as UUIDv7,
    skillId: 'def-1' as UUIDv7,
    status: 'waiting_user_input',
    ...overrides,
  } as WorkspaceRun;
}

function createMockActions() {
  return {
    answerUserInput: vi.fn().mockResolvedValue(undefined),
    completeRun: vi.fn().mockResolvedValue(undefined),
    continueRun: vi.fn().mockResolvedValue(undefined),
    loadWorkspaceDetail: vi.fn().mockResolvedValue(undefined),
    executeSkillAction: vi.fn().mockResolvedValue(undefined),
  };
}

describe('useWorkspaceSkillResume', () => {
  let mockActions: ReturnType<typeof createMockActions>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockActions = createMockActions();
    mockSkillDefGet.mockResolvedValue({
      id: 'def-1',
      defaultInstanceId: 'inst-1',
    });
  });

  it('answerUserInput calls store answer, completes old run, re-executes skill, and reloads', async () => {
    const workspace = makeWorkspace();
    const activeRun = makeRun();

    const { result } = renderHook(() =>
      useWorkspaceSkillResume({
        workspace,
        activeRun,
        ...mockActions,
      }),
    );

    // Wait for instance ID resolution
    await act(async () => {});

    await act(async () => {
      await result.current.answerUserInput('req-1' as UUIDv7, { answer: 'yes' });
    });

    expect(mockActions.answerUserInput).toHaveBeenCalledWith('req-1', { answer: 'yes' });
    expect(mockActions.completeRun).toHaveBeenCalledWith('run-1');
    expect(mockActions.executeSkillAction).toHaveBeenCalledWith(
      'inst-1',
      { action: 'resume-after-input', inputResponse: { answer: 'yes' } },
      'ws-1',
    );
    expect(mockActions.loadWorkspaceDetail).toHaveBeenCalledWith('ws-1');
  });

  it('continueRun calls store continue, re-executes skill, and reloads', async () => {
    const workspace = makeWorkspace();
    const activeRun = makeRun({ status: 'paused' });

    const { result } = renderHook(() =>
      useWorkspaceSkillResume({
        workspace,
        activeRun,
        ...mockActions,
      }),
    );

    await act(async () => {});

    await act(async () => {
      await result.current.continueRun('run-1' as UUIDv7);
    });

    expect(mockActions.continueRun).toHaveBeenCalledWith('run-1');
    expect(mockActions.executeSkillAction).toHaveBeenCalledWith(
      'inst-1',
      { action: 'resume' },
      'ws-1',
    );
    expect(mockActions.loadWorkspaceDetail).toHaveBeenCalledWith('ws-1');
  });

  it('resolves defaultInstanceId from DB using workspace.skillId', async () => {
    const workspace = makeWorkspace({ skillId: 'def-42' as UUIDv7 });

    mockSkillDefGet.mockResolvedValue({
      id: 'def-42',
      defaultInstanceId: 'inst-42',
    });

    const { result } = renderHook(() =>
      useWorkspaceSkillResume({
        workspace,
        activeRun: makeRun(),
        ...mockActions,
      }),
    );

    await act(async () => {});

    await act(async () => {
      await result.current.answerUserInput('req-1' as UUIDv7, { data: 'test' });
    });

    expect(mockSkillDefGet).toHaveBeenCalledWith('def-42');
    expect(mockActions.executeSkillAction).toHaveBeenCalledWith(
      'inst-42',
      expect.objectContaining({ action: 'resume-after-input' }),
      expect.anything(),
    );
  });

  it('falls back to definition.id when defaultInstanceId is null', async () => {
    mockSkillDefGet.mockResolvedValue({
      id: 'def-1',
      defaultInstanceId: null,
    });

    const { result } = renderHook(() =>
      useWorkspaceSkillResume({
        workspace: makeWorkspace(),
        activeRun: makeRun(),
        ...mockActions,
      }),
    );

    await act(async () => {});

    await act(async () => {
      await result.current.answerUserInput('req-1' as UUIDv7, {});
    });

    expect(mockActions.executeSkillAction).toHaveBeenCalledWith(
      'def-1',
      expect.anything(),
      expect.anything(),
    );
  });

  it('skips re-execution when workspace is null', async () => {
    const { result } = renderHook(() =>
      useWorkspaceSkillResume({
        workspace: null,
        activeRun: null,
        ...mockActions,
      }),
    );

    await act(async () => {
      await result.current.answerUserInput('req-1' as UUIDv7, {});
    });

    expect(mockActions.answerUserInput).toHaveBeenCalled();
    expect(mockActions.executeSkillAction).not.toHaveBeenCalled();
  });

  it('completeRun errors are swallowed gracefully', async () => {
    mockActions.completeRun.mockRejectedValue(new Error('already terminal'));

    const { result } = renderHook(() =>
      useWorkspaceSkillResume({
        workspace: makeWorkspace(),
        activeRun: makeRun(),
        ...mockActions,
      }),
    );

    await act(async () => {});

    // Should not throw
    await act(async () => {
      await result.current.answerUserInput('req-1' as UUIDv7, {});
    });

    expect(mockActions.executeSkillAction).toHaveBeenCalled();
  });
});
