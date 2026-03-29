import { describe, it, expect } from 'vitest';
import { parseStudioState, getActiveProject } from '@/hooks/use-studio-state';
import type { StudioState, ProjectRecord } from '@/types/studio';

function buildFullStudioState(): StudioState {
  const project: ProjectRecord = {
    id: 'proj-1',
    name: 'TestApp',
    description: 'A test product',
    currentPhase: 'implementation-phase',
    completedPhases: ['discovery', 'roadmap-definition', 'product-definition', 'ux-definition', 'architecture-definition'],
    roadmap: [
      {
        phase: 'implementation-phase',
        milestones: ['Core features', 'API integration'],
        deliverables: ['Working app', 'API endpoints'],
        estimatedDuration: '4 weeks',
        dependencies: [],
      },
      {
        phase: 'qa-validation',
        milestones: ['Test coverage 80%'],
        deliverables: ['QA report'],
        estimatedDuration: '2 weeks',
        dependencies: ['implementation-phase'],
      },
    ],
    codeProjects: [
      {
        id: 'cp-1',
        name: 'web-app',
        type: 'web',
        techStack: 'Next.js, TypeScript',
        repoPath: '/repos/web-app',
        bootstrapStatus: 'ready',
        bootstrapBridgeJobId: 'bridge-job-1',
      },
      {
        id: 'cp-2',
        name: 'api-server',
        type: 'backend',
        techStack: 'Node.js, Express',
        repoPath: null,
        bootstrapStatus: 'pending',
        bootstrapBridgeJobId: null,
      },
    ],
    artifactIds: ['art-1', 'art-2', 'art-3'],
    businessContext: {
      industry: 'SaaS',
      marketSegment: 'SMB productivity',
      revenueModel: 'Subscription',
      competitiveAdvantage: 'AI-powered automation',
    },
    targetUsers: [
      {
        persona: 'Project Manager',
        description: 'Manages cross-functional teams',
        painPoints: ['Manual tracking', 'Scattered tools'],
      },
    ],
    constraints: {
      timeline: '3 months',
      budget: '$50k',
      technical: ['Must support offline mode'],
      regulatory: ['GDPR'],
    },
    implementationStatus: {
      totalTasks: 20,
      completedTasks: 8,
      currentIteration: 2,
      totalIterationsPlanned: 3,
      blockers: ['API rate limiting'],
      executionPhases: [
        {
          id: 'ep-1',
          label: 'Core Features',
          goals: ['Implement auth', 'Build dashboard'],
          targetCodeProjectIds: ['cp-1'],
          status: 'completed',
          bridgeJobIds: ['bj-1'],
        },
        {
          id: 'ep-2',
          label: 'API Integration',
          goals: ['Connect endpoints'],
          targetCodeProjectIds: ['cp-1', 'cp-2'],
          status: 'running',
          bridgeJobIds: [],
        },
      ],
      activeExecutionPhaseIndex: 1,
      roadmapPhaseRecords: [
        {
          id: 'rpr-1',
          roadmapEntryPhase: 'implementation-phase',
          label: 'Implementation Phase 1',
          status: 'implementing',
          planArtifactId: 'art-plan-1',
          implementationReportArtifactId: null,
          qaReportArtifactId: null,
          pmAlignmentDecision: null,
          userDecision: null,
          bridgeJobIds: ['bj-2'],
        },
      ],
      activeRoadmapPhaseIndex: 0,
    },
    validationHistory: [
      { phase: 'discovery', decision: 'approve', feedback: null, timestamp: '2026-03-01T00:00:00Z' },
      { phase: 'roadmap-definition', decision: 'approve', feedback: 'Looks great', timestamp: '2026-03-05T00:00:00Z' },
      { phase: 'architecture-definition', decision: 'revise', feedback: 'Add caching layer', timestamp: '2026-03-10T00:00:00Z' },
      { phase: 'architecture-definition', decision: 'approve', feedback: null, timestamp: '2026-03-12T00:00:00Z' },
    ],
    roadmapVersions: [
      {
        id: 'rv-1',
        version: 1,
        entries: [
          { phase: 'implementation-phase', milestones: ['v1'], deliverables: ['MVP'], estimatedDuration: '6 weeks', dependencies: [] },
        ],
        createdAt: '2026-03-05T00:00:00Z',
        decision: 'approve',
      },
      {
        id: 'rv-2',
        version: 2,
        entries: [
          { phase: 'implementation-phase', milestones: ['v1', 'v1.1'], deliverables: ['MVP', 'API'], estimatedDuration: '8 weeks', dependencies: [] },
        ],
        createdAt: '2026-03-15T00:00:00Z',
        decision: null,
      },
    ],
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-20T00:00:00Z',
  };

  return {
    studioName: 'Test Studio',
    projects: [project],
    activeProjectId: 'proj-1',
    createdAt: '2026-03-01T00:00:00Z',
  };
}

describe('StudioState roundtrip', () => {
  it('parses a full StudioState from raw Record and preserves all fields', () => {
    const original = buildFullStudioState();
    const raw = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;

    const parsed = parseStudioState(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.studioName).toBe('Test Studio');
    expect(parsed!.activeProjectId).toBe('proj-1');
    expect(parsed!.projects).toHaveLength(1);

    const project = parsed!.projects[0];
    expect(project.id).toBe('proj-1');
    expect(project.currentPhase).toBe('implementation-phase');
    expect(project.completedPhases).toHaveLength(5);
    expect(project.roadmap).toHaveLength(2);
    expect(project.codeProjects).toHaveLength(2);
    expect(project.artifactIds).toEqual(['art-1', 'art-2', 'art-3']);
  });

  it('preserves CodeProject bootstrap fields through roundtrip', () => {
    const original = buildFullStudioState();
    const raw = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    const parsed = parseStudioState(raw)!;

    const webApp = parsed.projects[0].codeProjects[0];
    expect(webApp.bootstrapStatus).toBe('ready');
    expect(webApp.bootstrapBridgeJobId).toBe('bridge-job-1');

    const apiServer = parsed.projects[0].codeProjects[1];
    expect(apiServer.bootstrapStatus).toBe('pending');
    expect(apiServer.bootstrapBridgeJobId).toBeNull();
  });

  it('preserves implementationStatus fields through roundtrip', () => {
    const original = buildFullStudioState();
    const raw = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    const parsed = parseStudioState(raw)!;

    const status = parsed.projects[0].implementationStatus!;
    expect(status.totalTasks).toBe(20);
    expect(status.completedTasks).toBe(8);
    expect(status.blockers).toEqual(['API rate limiting']);
    expect(status.executionPhases).toHaveLength(2);
    expect(status.activeExecutionPhaseIndex).toBe(1);
    expect(status.roadmapPhaseRecords).toHaveLength(1);
    expect(status.roadmapPhaseRecords[0].status).toBe('implementing');
    expect(status.roadmapPhaseRecords[0].planArtifactId).toBe('art-plan-1');
  });

  it('preserves roadmapVersions through roundtrip', () => {
    const original = buildFullStudioState();
    const raw = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    const parsed = parseStudioState(raw)!;

    const versions = parsed.projects[0].roadmapVersions;
    expect(versions).toHaveLength(2);
    expect(versions[0].version).toBe(1);
    expect(versions[0].decision).toBe('approve');
    expect(versions[1].version).toBe(2);
    expect(versions[1].decision).toBeNull();
  });

  it('preserves businessContext and constraints through roundtrip', () => {
    const original = buildFullStudioState();
    const raw = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    const parsed = parseStudioState(raw)!;

    expect(parsed.projects[0].businessContext).toEqual({
      industry: 'SaaS',
      marketSegment: 'SMB productivity',
      revenueModel: 'Subscription',
      competitiveAdvantage: 'AI-powered automation',
    });
    expect(parsed.projects[0].constraints.regulatory).toEqual(['GDPR']);
  });

  it('getActiveProject resolves the correct project', () => {
    const original = buildFullStudioState();
    const raw = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    const parsed = parseStudioState(raw)!;

    const active = getActiveProject(parsed);
    expect(active).not.toBeNull();
    expect(active!.id).toBe('proj-1');
    expect(active!.name).toBe('TestApp');
  });

  it('returns null for invalid raw input', () => {
    expect(parseStudioState(null)).toBeNull();
    expect(parseStudioState(undefined)).toBeNull();
    expect(parseStudioState({} as Record<string, unknown>)).toBeNull();
    expect(parseStudioState({ studioName: 123 } as unknown as Record<string, unknown>)).toBeNull();
  });

  it('normalizes missing bootstrapStatus to null', () => {
    const raw = {
      studioName: 'S',
      projects: [{
        id: 'p1',
        name: 'P',
        description: 'D',
        currentPhase: 'discovery',
        completedPhases: [],
        roadmap: null,
        codeProjects: [{ id: 'c1', name: 'app', type: 'web', techStack: 'React', repoPath: null }],
        artifactIds: [],
        businessContext: null,
        targetUsers: [],
        constraints: { timeline: null, budget: null, technical: [], regulatory: [] },
        implementationStatus: null,
        validationHistory: [],
        roadmapVersions: [],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      }],
      activeProjectId: 'p1',
      createdAt: '2026-01-01',
    };

    const parsed = parseStudioState(raw as Record<string, unknown>)!;
    const cp = parsed.projects[0].codeProjects[0];
    expect(cp.bootstrapStatus).toBeNull();
    expect(cp.bootstrapBridgeJobId).toBeNull();
  });
});
