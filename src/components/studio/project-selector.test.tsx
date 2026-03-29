import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProjectSelector } from './project-selector';
import type { ProjectRecord } from '@/types/studio';

function buildProject(overrides?: Partial<ProjectRecord>): ProjectRecord {
  return {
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
    ...overrides,
  };
}

describe('ProjectSelector', () => {
  it('renders nothing when only one project', () => {
    const { container } = render(
      <ProjectSelector projects={[buildProject()]} activeProjectId="p1" onSelect={vi.fn()} />,
    );
    expect(container.querySelector('select')).toBeNull();
  });

  it('renders a select with multiple projects', () => {
    const projects = [
      buildProject({ id: 'p1', name: 'Alpha' }),
      buildProject({ id: 'p2', name: 'Beta', currentPhase: 'ux-definition' }),
    ];
    render(<ProjectSelector projects={projects} activeProjectId="p1" onSelect={vi.fn()} />);

    const select = screen.getByTestId('project-selector');
    expect(select).toBeInTheDocument();
    expect(screen.getByText(/Alpha/)).toBeInTheDocument();
    expect(screen.getByText(/Beta/)).toBeInTheDocument();
  });

  it('has the active project selected', () => {
    const projects = [
      buildProject({ id: 'p1', name: 'Alpha' }),
      buildProject({ id: 'p2', name: 'Beta' }),
    ];
    render(<ProjectSelector projects={projects} activeProjectId="p2" onSelect={vi.fn()} />);

    const select = screen.getByTestId('project-selector') as HTMLSelectElement;
    expect(select.value).toBe('p2');
  });

  it('calls onSelect when selection changes', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const projects = [
      buildProject({ id: 'p1', name: 'Alpha' }),
      buildProject({ id: 'p2', name: 'Beta' }),
    ];
    render(<ProjectSelector projects={projects} activeProjectId="p1" onSelect={onSelect} />);

    await user.selectOptions(screen.getByTestId('project-selector'), 'p2');

    expect(onSelect).toHaveBeenCalledWith('p2');
  });
});
