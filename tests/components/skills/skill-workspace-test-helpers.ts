import React from 'react';
import { render } from '@testing-library/react';
import { createSkillWorkspaceStore } from '@/stores/skill-workspace-store';
import { SkillWorkspaceStoreContext } from '@/stores/skill-workspace-store-context';
import type { SkillWorkspaceStoreState } from '@/stores/skill-workspace-store';
import type { SkillWorkspace, SkillWorkspaceArtifact, SkillWorkspaceApprovalRef } from '@/types/skill-workspace';
import type { SkillWorkspaceOperations } from '@/types/skill-workspace-operations';
import type { UUIDv7, IsoDateString } from '@/types/common';
import { vi } from 'vitest';

function mockService(): SkillWorkspaceOperations {
  return {
    create: vi.fn(),
    list: vi.fn().mockResolvedValue([]),
    get: vi.fn(),
    update: vi.fn(),
    archive: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    setCurrentPhase: vi.fn(),
    setCurrentRole: vi.fn(),
    listArtifacts: vi.fn().mockResolvedValue([]),
    createArtifact: vi.fn(),
    updateArtifact: vi.fn(),
    listApprovalRefs: vi.fn().mockResolvedValue([]),
    attachApprovalRef: vi.fn(),
  };
}

export function renderWithWorkspaceStore(
  ui: React.ReactElement,
  stateOverrides: Partial<SkillWorkspaceStoreState> = {},
) {
  const store = createSkillWorkspaceStore({ workspaceService: mockService() });

  // Override loadWorkspaces to be a no-op so the useEffect does not
  // reset state that was injected for testing purposes.
  const noopLoadWorkspaces = vi.fn().mockResolvedValue(undefined);
  store.setState({
    loadWorkspaces: noopLoadWorkspaces,
    ...stateOverrides,
  });

  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(SkillWorkspaceStoreContext.Provider, { value: store }, children);

  return { ...render(ui, { wrapper: Wrapper }), store };
}

export function makeWorkspace(overrides: Partial<SkillWorkspace> = {}): SkillWorkspace {
  return {
    id: '0192d1f0-0000-7000-8000-000000000001' as UUIDv7,
    skillId: '0192d1f0-0000-7000-8000-000000000010' as UUIDv7,
    name: 'Test Workspace',
    description: null,
    status: 'active',
    metadata: {},
    state: {},
    currentPhase: null,
    currentRole: null,
    lockVersion: 0,
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

export function makeArtifact(overrides: Partial<SkillWorkspaceArtifact> = {}): SkillWorkspaceArtifact {
  return {
    id: '0192d1f0-0000-7000-8000-000000000002' as UUIDv7,
    workspaceId: '0192d1f0-0000-7000-8000-000000000001' as UUIDv7,
    skillId: '0192d1f0-0000-7000-8000-000000000010' as UUIDv7,
    type: 'document',
    title: 'Test Artifact',
    status: 'draft',
    content: { body: 'hello' },
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

export function makeApprovalRef(overrides: Partial<SkillWorkspaceApprovalRef> = {}): SkillWorkspaceApprovalRef {
  return {
    id: '0192d1f0-0000-7000-8000-000000000003' as UUIDv7,
    workspaceId: '0192d1f0-0000-7000-8000-000000000001' as UUIDv7,
    approvalId: '0192d1f0-0000-7000-8000-000000000099' as UUIDv7,
    kind: 'human_review',
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}
