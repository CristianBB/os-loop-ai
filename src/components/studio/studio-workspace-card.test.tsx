import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StudioWorkspaceCard } from './studio-workspace-card';
import type { SkillWorkspace } from '@/types/skill-workspace';
import type { UUIDv7, IsoDateString } from '@/types/common';

function buildWorkspace(overrides?: Partial<SkillWorkspace>): SkillWorkspace {
  return {
    id: '019000aa-0000-7000-8000-000000000001' as UUIDv7,
    skillId: '019000aa-0000-7000-8000-000000000002' as UUIDv7,
    name: 'My Studio',
    description: 'A product studio',
    status: 'active',
    metadata: {},
    state: {
      studioName: 'My Studio',
      projects: [
        {
          id: 'p1',
          name: 'Alpha Product',
          description: 'First product',
          currentPhase: 'ux-definition',
          completedPhases: ['discovery', 'roadmap-definition', 'product-definition'],
          roadmap: null,
          codeProjects: [
            { id: 'c1', name: 'alpha-web', type: 'web', techStack: 'Next.js', repoPath: null },
          ],
          artifactIds: [],
          businessContext: null,
          targetUsers: [],
          constraints: { timeline: null, budget: null, technical: [], regulatory: [] },
          implementationStatus: null,
          validationHistory: [],
          roadmapVersions: [],
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      ],
      activeProjectId: 'p1',
      createdAt: '2026-01-01T00:00:00Z',
    },
    currentPhase: 'ux-definition',
    currentRole: 'ux-ui',
    lockVersion: 1,
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

describe('StudioWorkspaceCard', () => {
  it('renders the studio name', () => {
    render(<StudioWorkspaceCard workspace={buildWorkspace()} />);
    expect(screen.getByText('My Studio')).toBeInTheDocument();
  });

  it('renders the active project name and current phase', () => {
    render(<StudioWorkspaceCard workspace={buildWorkspace()} />);
    expect(screen.getByText('Alpha Product')).toBeInTheDocument();
    expect(screen.getByText('UX Definition')).toBeInTheDocument();
  });

  it('renders workspace status badge', () => {
    render(<StudioWorkspaceCard workspace={buildWorkspace()} />);
    expect(screen.getByText('active')).toBeInTheDocument();
  });

  it('renders project count', () => {
    render(<StudioWorkspaceCard workspace={buildWorkspace()} />);
    expect(screen.getByText('1 project')).toBeInTheDocument();
  });

  it('renders plural project count', () => {
    const ws = buildWorkspace();
    (ws.state as Record<string, unknown>).projects = [
      { id: 'p1', name: 'A', currentPhase: 'discovery' },
      { id: 'p2', name: 'B', currentPhase: 'discovery' },
    ];
    render(<StudioWorkspaceCard workspace={ws} />);
    expect(screen.getByText('2 projects')).toBeInTheDocument();
  });

  it('handles workspace with unparseable state gracefully', () => {
    const ws = buildWorkspace({ state: { invalid: true } });
    render(<StudioWorkspaceCard workspace={ws} />);
    expect(screen.getByText('My Studio')).toBeInTheDocument();
  });
});
