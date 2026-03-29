import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PhaseTimeline } from './phase-timeline';
import type { ProjectRecord, PhaseId, RoadmapEntry, ValidationEntry } from '@/types/studio';
import { PHASE_ORDER, PHASE_LABELS } from '@/types/studio';

function buildProject(overrides?: Partial<ProjectRecord>): ProjectRecord {
  return {
    id: 'proj-1',
    name: 'Test Product',
    description: 'A test product',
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
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('PhaseTimeline', () => {
  it('renders all 8 phases', () => {
    const project = buildProject();
    render(<PhaseTimeline project={project} activePhase="discovery" />);

    for (const phase of PHASE_ORDER) {
      expect(screen.getByTestId(`phase-node-${phase}`)).toBeInTheDocument();
    }
  });

  it('renders phase labels', () => {
    const project = buildProject();
    render(<PhaseTimeline project={project} activePhase="discovery" />);

    for (const phase of PHASE_ORDER) {
      expect(screen.getByText(PHASE_LABELS[phase])).toBeInTheDocument();
    }
  });

  it('marks completed phases', () => {
    const project = buildProject({
      completedPhases: ['discovery', 'roadmap-definition'],
      currentPhase: 'product-definition',
    });
    render(<PhaseTimeline project={project} activePhase="product-definition" />);

    expect(screen.getByTestId('phase-indicator-discovery')).toHaveAttribute('data-status', 'completed');
    expect(screen.getByTestId('phase-indicator-roadmap-definition')).toHaveAttribute('data-status', 'completed');
  });

  it('marks the active phase', () => {
    const project = buildProject({ currentPhase: 'ux-definition' });
    render(<PhaseTimeline project={project} activePhase="ux-definition" />);

    expect(screen.getByTestId('phase-indicator-ux-definition')).toHaveAttribute('data-status', 'active');
  });

  it('marks upcoming phases', () => {
    const project = buildProject({
      completedPhases: ['discovery'],
      currentPhase: 'roadmap-definition',
    });
    render(<PhaseTimeline project={project} activePhase="roadmap-definition" />);

    expect(screen.getByTestId('phase-indicator-qa-validation')).toHaveAttribute('data-status', 'upcoming');
    expect(screen.getByTestId('phase-indicator-release-readiness')).toHaveAttribute('data-status', 'upcoming');
  });

  it('shows roadmap data for phases with entries', () => {
    const roadmap: RoadmapEntry[] = [
      {
        phase: 'discovery',
        milestones: ['Market analysis complete'],
        deliverables: ['business-context'],
        estimatedDuration: '1 week',
        dependencies: [],
      },
    ];
    const project = buildProject({ roadmap });
    render(<PhaseTimeline project={project} activePhase="discovery" />);

    expect(screen.getByText('Market analysis complete')).toBeInTheDocument();
    expect(screen.getByText('1 week')).toBeInTheDocument();
  });

  it('shows validation history for phases with gate decisions', () => {
    const validationHistory: ValidationEntry[] = [
      { phase: 'discovery', decision: 'approve', feedback: null, timestamp: '2026-01-02T00:00:00Z' },
      { phase: 'roadmap-definition', decision: 'revise', feedback: 'Need mobile timeline', timestamp: '2026-01-03T00:00:00Z' },
    ];
    const project = buildProject({
      completedPhases: ['discovery', 'roadmap-definition'],
      currentPhase: 'product-definition',
      validationHistory,
    });
    render(<PhaseTimeline project={project} activePhase="product-definition" />);

    expect(screen.getByText('approved')).toBeInTheDocument();
    expect(screen.getByText('revised')).toBeInTheDocument();
    expect(screen.getByText('Need mobile timeline')).toBeInTheDocument();
  });

  it('handles project with no roadmap', () => {
    const project = buildProject({ roadmap: null });
    render(<PhaseTimeline project={project} activePhase="discovery" />);

    // Should render without crashing
    expect(screen.getByTestId('phase-timeline')).toBeInTheDocument();
  });

  it('handles null activePhase', () => {
    const project = buildProject();
    render(<PhaseTimeline project={project} activePhase={null} />);

    // All phases should be upcoming except completed ones
    for (const phase of PHASE_ORDER) {
      expect(screen.getByTestId(`phase-node-${phase}`)).toBeInTheDocument();
    }
  });
});
