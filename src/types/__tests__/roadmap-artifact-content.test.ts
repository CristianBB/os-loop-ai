import { describe, it, expect } from 'vitest';
import { isRoadmapArtifactContent } from '@/types/studio';

function buildValidContent(): Record<string, unknown> {
  return {
    projectId: 'proj-1',
    projectName: 'Test Product',
    productSummary: {
      description: 'A test product',
      targetUsers: ['Developers'],
      coreValueProposition: 'Saves time',
    },
    productScope: {
      included: ['Feature A'],
      excluded: ['Feature B'],
    },
    projectTopology: [
      { projectId: 'web', name: 'Web App', purpose: 'UI', techConsiderations: ['React'] },
    ],
    phases: [
      {
        id: 'discovery',
        name: 'Discovery',
        description: 'Research phase',
        goals: ['Validate idea'],
        deliverables: ['Research report'],
        involvedProjects: ['web'],
        dependencies: [],
        riskLevel: 'low',
        estimatedComplexity: 'medium',
        validationCriteria: ['Report completed'],
      },
    ],
    milestones: [
      {
        id: 'ms-1',
        name: 'Milestone 1',
        description: 'First milestone',
        phaseIds: ['discovery'],
        successCriteria: ['Done'],
      },
    ],
    assumptions: ['Team has access to tools'],
    openQuestions: ['Timeline for v2?'],
    generatedAt: '2026-03-29T00:00:00.000Z',
  };
}

describe('isRoadmapArtifactContent', () => {
  it('returns true for valid canonical roadmap content', () => {
    expect(isRoadmapArtifactContent(buildValidContent())).toBe(true);
  });

  it('returns false for legacy roadmap content (flat array)', () => {
    const legacy = {
      projectId: 'proj-1',
      projectName: 'Test',
      roadmap: [{ phase: 'discovery', milestones: ['M1'], deliverables: ['D1'], estimatedDuration: '1w', dependencies: [] }],
      generatedAt: '2026-03-29T00:00:00.000Z',
    };
    expect(isRoadmapArtifactContent(legacy)).toBe(false);
  });

  it('returns false when productSummary is missing', () => {
    const content = buildValidContent();
    delete content.productSummary;
    expect(isRoadmapArtifactContent(content)).toBe(false);
  });

  it('returns false when productScope is missing', () => {
    const content = buildValidContent();
    delete content.productScope;
    expect(isRoadmapArtifactContent(content)).toBe(false);
  });

  it('returns false when phases is not an array', () => {
    const content = buildValidContent();
    content.phases = 'not-an-array';
    expect(isRoadmapArtifactContent(content)).toBe(false);
  });

  it('returns false when milestones is missing', () => {
    const content = buildValidContent();
    delete content.milestones;
    expect(isRoadmapArtifactContent(content)).toBe(false);
  });

  it('returns false when assumptions is not an array', () => {
    const content = buildValidContent();
    content.assumptions = 'not-an-array';
    expect(isRoadmapArtifactContent(content)).toBe(false);
  });

  it('returns false when openQuestions is missing', () => {
    const content = buildValidContent();
    delete content.openQuestions;
    expect(isRoadmapArtifactContent(content)).toBe(false);
  });
});
