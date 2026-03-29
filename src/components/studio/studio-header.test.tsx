import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StudioHeader } from './studio-header';
import type { SkillWorkspace } from '@/types/skill-workspace';
import type { StudioState, ProjectRecord } from '@/types/studio';
import type { WorkspaceRun } from '@/types/workspace-run';
import type { UUIDv7, IsoDateString } from '@/types/common';

function buildWorkspace(overrides?: Partial<SkillWorkspace>): SkillWorkspace {
  return {
    id: '019000aa-0000-7000-8000-000000000001' as UUIDv7,
    skillId: '019000aa-0000-7000-8000-000000000002' as UUIDv7,
    name: 'Test Studio',
    description: 'Studio desc',
    status: 'active',
    metadata: {},
    state: {},
    currentPhase: 'discovery',
    currentRole: 'ceo',
    lockVersion: 1,
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

function buildStudioState(overrides?: Partial<StudioState>): StudioState {
  return {
    studioName: 'Test Studio',
    projects: [
      {
        id: 'p1',
        name: 'Alpha',
        description: 'First product',
        currentPhase: 'discovery',
        completedPhases: [],
        roadmap: null,
        codeProjects: [],
        artifactIds: [],
        businessContext: null,
        targetUsers: [],
        constraints: { timeline: null, budget: null, technical: [], regulatory: [] },
        implementationStatus: null,
        validationHistory: [],
        roadmapVersions: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      } as ProjectRecord,
    ],
    activeProjectId: 'p1',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function buildRun(overrides?: Partial<WorkspaceRun>): WorkspaceRun {
  return {
    id: '019000aa-0000-7000-8000-000000000010' as UUIDv7,
    workspaceId: '019000aa-0000-7000-8000-000000000001' as UUIDv7,
    skillId: '019000aa-0000-7000-8000-000000000002' as UUIDv7,
    status: 'running',
    startedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    completedAt: null,
    currentPhase: 'discovery',
    currentRole: 'ceo',
    currentStep: 'market-analysis',
    progress: { percent: 0.25, message: 'Analyzing market' },
    waitingFor: { kind: 'none', refId: null, prompt: null },
    recovery: { checkpointId: null, recoverable: false, dirty: false, reviewRequired: false, lastRecoveryError: null },
    executionMode: 'agentic',
    stepCount: 5,
    stepBudget: 40,
    supportsBackgroundExecution: true,
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

describe('StudioHeader', () => {
  it('renders studio name', () => {
    const studio = buildStudioState();
    const project = studio.projects[0];
    render(
      <StudioHeader workspace={buildWorkspace()} studioState={studio} activeProject={project} activeRun={null} />,
    );
    expect(screen.getByText('Test Studio')).toBeInTheDocument();
  });

  it('renders workspace status badge', () => {
    const studio = buildStudioState();
    render(
      <StudioHeader workspace={buildWorkspace()} studioState={studio} activeProject={studio.projects[0]} activeRun={null} />,
    );
    expect(screen.getByText('active')).toBeInTheDocument();
  });

  it('renders active project name and description', () => {
    const studio = buildStudioState();
    render(
      <StudioHeader workspace={buildWorkspace()} studioState={studio} activeProject={studio.projects[0]} activeRun={null} />,
    );
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('First product')).toBeInTheDocument();
  });

  it('renders current role badge when workspace has a role', () => {
    const studio = buildStudioState();
    render(
      <StudioHeader workspace={buildWorkspace({ currentRole: 'ceo' })} studioState={studio} activeProject={studio.projects[0]} activeRun={null} />,
    );
    expect(screen.getByTestId('role-badge-ceo')).toBeInTheDocument();
  });

  it('renders run status when activeRun is present', () => {
    const studio = buildStudioState();
    const run = buildRun();
    render(
      <StudioHeader workspace={buildWorkspace()} studioState={studio} activeProject={studio.projects[0]} activeRun={run} />,
    );
    expect(screen.getByTestId('run-status-badge')).toBeInTheDocument();
  });

  it('handles null activeProject', () => {
    const studio = buildStudioState({ activeProjectId: null });
    render(
      <StudioHeader workspace={buildWorkspace()} studioState={studio} activeProject={null} activeRun={null} />,
    );
    expect(screen.getByText('Test Studio')).toBeInTheDocument();
  });
});
