import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StudioArtifactPanel } from './studio-artifact-panel';
import type { SkillWorkspaceArtifact } from '@/types/skill-workspace';
import type { ProjectRecord } from '@/types/studio';
import type { UUIDv7, IsoDateString } from '@/types/common';

function buildArtifact(overrides?: Partial<SkillWorkspaceArtifact>): SkillWorkspaceArtifact {
  return {
    id: '019000aa-0000-7000-8000-000000000020' as UUIDv7,
    workspaceId: '019000aa-0000-7000-8000-000000000001' as UUIDv7,
    skillId: '019000aa-0000-7000-8000-000000000002' as UUIDv7,
    type: 'business-context',
    title: 'Business Context',
    status: 'approved',
    content: { problem: 'Solving X', market: 'B2B SaaS' },
    parentArtifactId: null,
    version: 1,
    createdByRunId: null,
    createdByRole: 'ceo',
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

function buildProject(artifactIds: string[]): ProjectRecord {
  return {
    id: 'p1',
    name: 'Test',
    description: 'Test',
    currentPhase: 'discovery',
    completedPhases: [],
    roadmap: null,
    codeProjects: [],
    artifactIds,
    businessContext: null,
    targetUsers: [],
    constraints: { timeline: null, budget: null, technical: [], regulatory: [] },
    implementationStatus: null,
    validationHistory: [],
    roadmapVersions: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

describe('StudioArtifactPanel', () => {
  it('renders nothing when no artifacts match the project', () => {
    const artifact = buildArtifact({ id: 'art-1' as UUIDv7 });
    const project = buildProject([]);
    const { container } = render(
      <StudioArtifactPanel artifacts={[artifact]} project={project} />,
    );
    expect(container.querySelector('[data-testid="studio-artifact-panel"]')).toBeNull();
  });

  it('renders artifacts that match project artifactIds', () => {
    const art1 = buildArtifact({ id: 'art-1' as UUIDv7, title: 'Business Context' });
    const art2 = buildArtifact({ id: 'art-2' as UUIDv7, title: 'Roadmap', type: 'roadmap' });
    const art3 = buildArtifact({ id: 'art-3' as UUIDv7, title: 'Other Artifact' });
    const project = buildProject(['art-1', 'art-2']);

    render(<StudioArtifactPanel artifacts={[art1, art2, art3]} project={project} />);

    expect(screen.getByText('Business Context')).toBeInTheDocument();
    expect(screen.getByText('Roadmap')).toBeInTheDocument();
    expect(screen.queryByText('Other Artifact')).not.toBeInTheDocument();
  });

  it('groups artifacts by type', () => {
    const art1 = buildArtifact({ id: 'art-1' as UUIDv7, title: 'Vision A', type: 'product-vision' });
    const art2 = buildArtifact({ id: 'art-2' as UUIDv7, title: 'Vision B', type: 'product-vision' });
    const art3 = buildArtifact({ id: 'art-3' as UUIDv7, title: 'Business Context', type: 'business-context' });
    const project = buildProject(['art-1', 'art-2', 'art-3']);

    render(<StudioArtifactPanel artifacts={[art1, art2, art3]} project={project} />);

    expect(screen.getByText('product-vision')).toBeInTheDocument();
    expect(screen.getByText('business-context')).toBeInTheDocument();
  });

  it('expands artifact content on click', async () => {
    const user = userEvent.setup();
    const art = buildArtifact({
      id: 'art-1' as UUIDv7,
      title: 'Business Context',
      content: { problem: 'Solving healthcare access' },
    });
    const project = buildProject(['art-1']);

    render(<StudioArtifactPanel artifacts={[art]} project={project} />);

    await user.click(screen.getByText('Business Context'));

    expect(screen.getByText(/Solving healthcare access/)).toBeInTheDocument();
  });

  it('shows artifact status badges', () => {
    const art = buildArtifact({ id: 'art-1' as UUIDv7, status: 'pending_approval' });
    const project = buildProject(['art-1']);

    render(<StudioArtifactPanel artifacts={[art]} project={project} />);

    expect(screen.getByText('pending approval')).toBeInTheDocument();
  });
});
