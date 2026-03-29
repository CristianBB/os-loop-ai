import { describe, it, expect } from 'vitest';
import { parseStudioState, getActiveProject } from './use-studio-state';
import type { StudioState, ProjectRecord, PhaseId, RoadmapVersion, ImplementationPhaseRecord } from '@/types/studio';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildProject(overrides?: Partial<ProjectRecord>): ProjectRecord {
  return {
    id: 'proj-1',
    name: 'Test Product',
    description: 'A test product',
    currentPhase: 'discovery' as PhaseId,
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

function buildStudioState(overrides?: Partial<StudioState>): Record<string, unknown> {
  const project = buildProject();
  return {
    studioName: 'Test Studio',
    projects: [project],
    activeProjectId: 'proj-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// parseStudioState
// ---------------------------------------------------------------------------

describe('parseStudioState', () => {
  it('parses a valid studio state from a Record', () => {
    const raw = buildStudioState();
    const result = parseStudioState(raw);

    expect(result).not.toBeNull();
    expect(result!.studioName).toBe('Test Studio');
    expect(result!.projects).toHaveLength(1);
    expect(result!.activeProjectId).toBe('proj-1');
  });

  it('returns null for null input', () => {
    expect(parseStudioState(null)).toBeNull();
  });

  it('returns null for undefined input', () => {
    expect(parseStudioState(undefined)).toBeNull();
  });

  it('returns null when studioName is missing', () => {
    const raw = buildStudioState();
    delete (raw as Record<string, unknown>).studioName;
    expect(parseStudioState(raw)).toBeNull();
  });

  it('returns null when projects is not an array', () => {
    const raw = buildStudioState({ projects: 'not-an-array' as unknown as ProjectRecord[] });
    expect(parseStudioState(raw)).toBeNull();
  });

  it('returns null when studioName is not a string', () => {
    const raw = { ...buildStudioState(), studioName: 123 };
    expect(parseStudioState(raw)).toBeNull();
  });

  it('parses state with multiple projects', () => {
    const proj1 = buildProject({ id: 'p1', name: 'Product A' });
    const proj2 = buildProject({ id: 'p2', name: 'Product B', currentPhase: 'ux-definition' });
    const raw = buildStudioState({
      projects: [proj1, proj2],
      activeProjectId: 'p2',
    });

    const result = parseStudioState(raw);
    expect(result).not.toBeNull();
    expect(result!.projects).toHaveLength(2);
    expect(result!.activeProjectId).toBe('p2');
  });

  it('handles activeProjectId as null', () => {
    const raw = buildStudioState({ activeProjectId: null });
    const result = parseStudioState(raw);
    expect(result).not.toBeNull();
    expect(result!.activeProjectId).toBeNull();
  });

  it('parses project with roadmap entries', () => {
    const project = buildProject({
      roadmap: [
        {
          phase: 'discovery',
          milestones: ['Market analysis complete'],
          deliverables: ['business-context'],
          estimatedDuration: '1 week',
          dependencies: [],
        },
      ],
      completedPhases: ['discovery'],
      currentPhase: 'roadmap-definition',
    });
    const raw = buildStudioState({ projects: [project] });
    const result = parseStudioState(raw);

    expect(result).not.toBeNull();
    expect(result!.projects[0].roadmap).toHaveLength(1);
    expect(result!.projects[0].roadmap![0].phase).toBe('discovery');
    expect(result!.projects[0].completedPhases).toContain('discovery');
  });

  it('normalizes code projects with missing bootstrap fields', () => {
    const project = buildProject({
      codeProjects: [
        { id: 'cp-1', name: 'web-app', type: 'web', techStack: 'Next.js', repoPath: null } as never,
      ],
    });
    const raw = buildStudioState({ projects: [project] });
    const result = parseStudioState(raw);

    expect(result).not.toBeNull();
    const cp = result!.projects[0].codeProjects[0];
    expect(cp.bootstrapStatus).toBeNull();
    expect(cp.bootstrapBridgeJobId).toBeNull();
  });

  it('preserves code project bootstrap fields when present', () => {
    const project = buildProject({
      codeProjects: [
        { id: 'cp-1', name: 'web-app', type: 'web', techStack: 'Next.js', repoPath: '/tmp/web', bootstrapStatus: 'git_initialized', bootstrapBridgeJobId: 'bj-001' },
      ],
    });
    const raw = buildStudioState({ projects: [project] });
    const result = parseStudioState(raw);

    const cp = result!.projects[0].codeProjects[0];
    expect(cp.bootstrapStatus).toBe('git_initialized');
    expect(cp.bootstrapBridgeJobId).toBe('bj-001');
  });

  it('normalizes implementation status with missing execution phase fields', () => {
    const project = buildProject({
      implementationStatus: { totalTasks: 5, completedTasks: 2, blockers: [] } as never,
    });
    const raw = buildStudioState({ projects: [project] });
    const result = parseStudioState(raw);

    const status = result!.projects[0].implementationStatus!;
    expect(status.executionPhases).toEqual([]);
    expect(status.activeExecutionPhaseIndex).toBeNull();
  });

  it('parses project with validation history', () => {
    const project = buildProject({
      validationHistory: [
        { phase: 'discovery', decision: 'approve', feedback: null, timestamp: '2026-01-02T00:00:00Z' },
        { phase: 'roadmap-definition', decision: 'revise', feedback: 'Add mobile timeline', timestamp: '2026-01-03T00:00:00Z' },
      ],
    });
    const raw = buildStudioState({ projects: [project] });
    const result = parseStudioState(raw);

    expect(result).not.toBeNull();
    expect(result!.projects[0].validationHistory).toHaveLength(2);
    expect(result!.projects[0].validationHistory[1].decision).toBe('revise');
  });
});

// ---------------------------------------------------------------------------
// getActiveProject
// ---------------------------------------------------------------------------

describe('getActiveProject', () => {
  it('returns the active project by ID', () => {
    const raw = buildStudioState();
    const studio = parseStudioState(raw)!;
    const project = getActiveProject(studio);

    expect(project).not.toBeNull();
    expect(project!.id).toBe('proj-1');
    expect(project!.name).toBe('Test Product');
  });

  it('returns null when studio is null', () => {
    expect(getActiveProject(null)).toBeNull();
  });

  it('returns null when activeProjectId is null', () => {
    const raw = buildStudioState({ activeProjectId: null });
    const studio = parseStudioState(raw)!;
    expect(getActiveProject(studio)).toBeNull();
  });

  it('returns null when activeProjectId does not match any project', () => {
    const raw = buildStudioState({ activeProjectId: 'nonexistent' });
    const studio = parseStudioState(raw)!;
    expect(getActiveProject(studio)).toBeNull();
  });

  it('returns the correct project from multiple projects', () => {
    const proj1 = buildProject({ id: 'p1', name: 'Alpha' });
    const proj2 = buildProject({ id: 'p2', name: 'Beta' });
    const raw = buildStudioState({ projects: [proj1, proj2], activeProjectId: 'p2' });
    const studio = parseStudioState(raw)!;
    const project = getActiveProject(studio);

    expect(project).not.toBeNull();
    expect(project!.name).toBe('Beta');
  });
});

// ---------------------------------------------------------------------------
// Roadmap versioning
// ---------------------------------------------------------------------------

describe('roadmap versioning normalization', () => {
  it('parses project with roadmapVersions array', () => {
    const versions: RoadmapVersion[] = [
      {
        id: 'rv-1',
        version: 1,
        entries: [
          { phase: 'discovery', milestones: ['M1'], deliverables: ['D1'], estimatedDuration: '1w', dependencies: [] },
        ],
        createdAt: '2026-01-05T00:00:00Z',
        decision: 'approve',
      },
      {
        id: 'rv-2',
        version: 2,
        entries: [
          { phase: 'discovery', milestones: ['M1 revised'], deliverables: ['D1'], estimatedDuration: '1w', dependencies: [] },
        ],
        createdAt: '2026-01-06T00:00:00Z',
        decision: null,
      },
    ];
    const project = buildProject({ roadmapVersions: versions });
    const raw = buildStudioState({ projects: [project] });
    const result = parseStudioState(raw);

    expect(result).not.toBeNull();
    expect(result!.projects[0].roadmapVersions).toHaveLength(2);
    expect(result!.projects[0].roadmapVersions[0].version).toBe(1);
    expect(result!.projects[0].roadmapVersions[0].decision).toBe('approve');
    expect(result!.projects[0].roadmapVersions[1].decision).toBeNull();
  });

  it('defaults roadmapVersions to empty array when missing', () => {
    const project = buildProject();
    // Simulate workspace state that predates roadmapVersions
    const raw = buildStudioState({ projects: [project] });
    delete (raw.projects as Record<string, unknown>[])[0].roadmapVersions;
    const result = parseStudioState(raw);

    expect(result).not.toBeNull();
    expect(result!.projects[0].roadmapVersions).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Implementation phase records
// ---------------------------------------------------------------------------

describe('implementation phase records normalization', () => {
  it('parses ImplementationStatus with roadmapPhaseRecords', () => {
    const records: ImplementationPhaseRecord[] = [
      {
        id: 'ipr-1',
        roadmapEntryPhase: 'implementation-phase',
        label: 'Backend API',
        status: 'qa_validating',
        planArtifactId: 'art-1',
        implementationReportArtifactId: 'art-2',
        qaReportArtifactId: null,
        pmAlignmentDecision: null,
        userDecision: null,
        bridgeJobIds: ['bj-1'],
      },
    ];
    const project = buildProject({
      implementationStatus: {
        totalTasks: 10,
        completedTasks: 3,
        currentIteration: 1,
        totalIterationsPlanned: 2,
        blockers: [],
        executionPhases: [],
        activeExecutionPhaseIndex: null,
        roadmapPhaseRecords: records,
        activeRoadmapPhaseIndex: 0,
      },
    });
    const raw = buildStudioState({ projects: [project] });
    const result = parseStudioState(raw);

    const status = result!.projects[0].implementationStatus!;
    expect(status.roadmapPhaseRecords).toHaveLength(1);
    expect(status.roadmapPhaseRecords[0].status).toBe('qa_validating');
    expect(status.roadmapPhaseRecords[0].planArtifactId).toBe('art-1');
    expect(status.activeRoadmapPhaseIndex).toBe(0);
    expect(status.currentIteration).toBe(1);
    expect(status.totalIterationsPlanned).toBe(2);
  });

  it('defaults roadmapPhaseRecords to empty array when missing', () => {
    const project = buildProject({
      implementationStatus: { totalTasks: 5, completedTasks: 2, blockers: [] } as never,
    });
    const raw = buildStudioState({ projects: [project] });
    const result = parseStudioState(raw);

    const status = result!.projects[0].implementationStatus!;
    expect(status.roadmapPhaseRecords).toEqual([]);
    expect(status.activeRoadmapPhaseIndex).toBeNull();
    expect(status.currentIteration).toBe(1);
    expect(status.totalIterationsPlanned).toBe(1);
  });
});
