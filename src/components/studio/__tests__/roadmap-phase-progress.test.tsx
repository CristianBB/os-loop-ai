import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RoadmapPhaseProgress } from '../roadmap-phase-progress';
import type { ImplementationPhaseRecord } from '@/types/studio';

function buildRecord(overrides?: Partial<ImplementationPhaseRecord>): ImplementationPhaseRecord {
  return {
    id: 'ipr-1',
    roadmapEntryPhase: 'implementation-phase',
    label: 'Backend API',
    status: 'not_started',
    planArtifactId: null,
    implementationReportArtifactId: null,
    qaReportArtifactId: null,
    pmAlignmentDecision: null,
    userDecision: null,
    bridgeJobIds: [],
    ...overrides,
  };
}

describe('RoadmapPhaseProgress', () => {
  it('renders nothing when records are empty', () => {
    const { container } = render(
      <RoadmapPhaseProgress records={[]} activeIndex={null} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('renders sub-phase rows with labels and status badges', () => {
    const records = [
      buildRecord({ id: 'r1', label: 'Backend API', status: 'completed' }),
      buildRecord({ id: 'r2', label: 'Frontend UI', status: 'implementing' }),
      buildRecord({ id: 'r3', label: 'Integration', status: 'not_started' }),
    ];

    render(<RoadmapPhaseProgress records={records} activeIndex={1} />);

    expect(screen.getByText('Backend API')).toBeDefined();
    expect(screen.getByText('Frontend UI')).toBeDefined();
    expect(screen.getByText('Integration')).toBeDefined();

    expect(screen.getByText('Completed')).toBeDefined();
    expect(screen.getByText('Implementing')).toBeDefined();
    expect(screen.getByText('Not Started')).toBeDefined();
  });

  it('highlights the active phase record', () => {
    const records = [
      buildRecord({ id: 'r1', label: 'Phase A', status: 'completed' }),
      buildRecord({ id: 'r2', label: 'Phase B', status: 'implementing' }),
    ];

    render(<RoadmapPhaseProgress records={records} activeIndex={1} />);

    const activeRow = screen.getByTestId('phase-record-r2');
    expect(activeRow.className).toContain('ring-2');
  });

  it('shows artifact indicators when artifact IDs are present', () => {
    const records = [
      buildRecord({
        id: 'r1',
        label: 'Phase A',
        status: 'qa_validating',
        planArtifactId: 'art-1',
        implementationReportArtifactId: 'art-2',
        qaReportArtifactId: null,
      }),
    ];

    render(<RoadmapPhaseProgress records={records} activeIndex={0} />);

    expect(screen.getByTestId('artifact-plan')).toBeDefined();
    expect(screen.getByTestId('artifact-report')).toBeDefined();
    expect(screen.queryByTestId('artifact-qa')).toBeNull();
  });

  it('shows all status types correctly', () => {
    const statuses = [
      'planning', 'plan_approved', 'qa_validating',
      'pm_reviewing', 'user_reviewing', 'failed',
    ] as const;

    const records = statuses.map((status, i) =>
      buildRecord({ id: `r${i}`, label: `Phase ${i}`, status }),
    );

    render(<RoadmapPhaseProgress records={records} activeIndex={null} />);

    expect(screen.getByText('Planning')).toBeDefined();
    expect(screen.getByText('Plan Approved')).toBeDefined();
    expect(screen.getByText('QA Validating')).toBeDefined();
    expect(screen.getByText('PM Reviewing')).toBeDefined();
    expect(screen.getByText('Awaiting Review')).toBeDefined();
    expect(screen.getByText('Failed')).toBeDefined();
  });
});
