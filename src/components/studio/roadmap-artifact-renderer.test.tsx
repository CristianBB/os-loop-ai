import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RoadmapArtifactRenderer } from './roadmap-artifact-renderer';

function buildCanonicalContent(): Record<string, unknown> {
  return {
    projectId: 'proj-1',
    projectName: 'TaskFlow',
    productSummary: {
      description: 'A collaborative task management platform',
      targetUsers: ['Engineering managers', 'Developers'],
      coreValueProposition: 'Reduce context-switching by 40%',
    },
    productScope: {
      included: ['Task board with kanban views', 'GitHub integration'],
      excluded: ['CI/CD pipeline management', 'Code hosting'],
    },
    projectTopology: [
      { projectId: 'web-app', name: 'Web Application', purpose: 'Primary UI', techConsiderations: ['React', 'TypeScript'] },
      { projectId: 'backend-api', name: 'Backend API', purpose: 'Business logic', techConsiderations: ['Node.js'] },
    ],
    phases: [
      {
        id: 'discovery',
        name: 'Discovery & Validation',
        description: 'Validate product-market fit',
        goals: ['Identify pain points', 'Map competitive landscape'],
        deliverables: ['Competitive analysis report', 'User interview summary'],
        involvedProjects: [],
        dependencies: [],
        riskLevel: 'low',
        estimatedComplexity: 'medium',
        validationCriteria: ['At least 10 user interviews completed'],
      },
      {
        id: 'implementation-phase',
        name: 'Implementation',
        description: 'Build the MVP',
        goals: ['Implement core features'],
        deliverables: ['Functional web-app', 'Backend API'],
        involvedProjects: ['web-app', 'backend-api'],
        dependencies: ['discovery'],
        riskLevel: 'high',
        estimatedComplexity: 'high',
        validationCriteria: ['All MVP features functional in staging'],
      },
    ],
    milestones: [
      {
        id: 'market-validated',
        name: 'Market Validated',
        description: 'Product concept validated',
        phaseIds: ['discovery'],
        successCriteria: ['Go/no-go decision made'],
      },
    ],
    assumptions: ['Team has GitHub API access'],
    openQuestions: ['Should mobile app be part of MVP?'],
    generatedAt: '2026-03-29T00:00:00.000Z',
  };
}

describe('RoadmapArtifactRenderer', () => {
  describe('structured rendering', () => {
    it('renders the structured view for canonical content', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      expect(screen.getByTestId('roadmap-structured-view')).toBeDefined();
      expect(screen.queryByTestId('roadmap-raw-json')).toBeNull();
    });

    it('renders all 7 sections', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      expect(screen.getByTestId('roadmap-product-summary')).toBeDefined();
      expect(screen.getByTestId('roadmap-scope')).toBeDefined();
      expect(screen.getByTestId('roadmap-topology')).toBeDefined();
      expect(screen.getByTestId('roadmap-phases')).toBeDefined();
      expect(screen.getByTestId('roadmap-milestones')).toBeDefined();
      expect(screen.getByTestId('roadmap-assumptions')).toBeDefined();
      expect(screen.getByTestId('roadmap-open-questions')).toBeDefined();
    });
  });

  describe('fallback rendering', () => {
    it('falls back to raw JSON for non-canonical content', () => {
      const legacy = { roadmap: [{ phase: 'discovery' }] };
      render(<RoadmapArtifactRenderer content={legacy} />);
      expect(screen.getByTestId('roadmap-raw-json')).toBeDefined();
      expect(screen.queryByTestId('roadmap-structured-view')).toBeNull();
    });
  });

  describe('risk level badges', () => {
    it('renders low risk with green styling', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      const lowRiskBadge = screen.getByText('low risk');
      expect(lowRiskBadge.className).toContain('bg-green-100');
    });

    it('renders high risk with red styling', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      const highRiskBadge = screen.getByText('high risk');
      expect(highRiskBadge.className).toContain('bg-red-100');
    });
  });

  describe('scope section', () => {
    it('renders included items with checkmark', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      expect(screen.getByText('Task board with kanban views')).toBeDefined();
      expect(screen.getByText('GitHub integration')).toBeDefined();
    });

    it('renders excluded items', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      expect(screen.getByText('CI/CD pipeline management')).toBeDefined();
      expect(screen.getByText('Code hosting')).toBeDefined();
    });
  });

  describe('phase expansion', () => {
    it('phase details are hidden by default', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      expect(screen.queryByTestId('phase-details-discovery')).toBeNull();
    });

    it('expands phase details on click', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      fireEvent.click(screen.getByTestId('phase-toggle-discovery'));
      expect(screen.getByTestId('phase-details-discovery')).toBeDefined();
    });
  });

  describe('milestones', () => {
    it('renders milestone names and descriptions', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      expect(screen.getByText('Market Validated')).toBeDefined();
      expect(screen.getByText('Product concept validated')).toBeDefined();
    });

    it('renders milestone phase references as phase names', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      // The milestone references 'discovery' phase, which should show as phase name.
      // The name appears both in the phases section and the milestones section.
      const matches = screen.getAllByText('Discovery & Validation');
      expect(matches.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('assumptions and open questions', () => {
    it('renders assumptions', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      expect(screen.getByText('Team has GitHub API access')).toBeDefined();
    });

    it('renders open questions with amber styling', () => {
      render(<RoadmapArtifactRenderer content={buildCanonicalContent()} />);
      const question = screen.getByText('Should mobile app be part of MVP?');
      expect(question.closest('li')?.className).toContain('text-amber-700');
    });

    it('hides assumptions section when array is empty', () => {
      const content = buildCanonicalContent();
      (content as Record<string, unknown>).assumptions = [];
      render(<RoadmapArtifactRenderer content={content} />);
      expect(screen.queryByTestId('roadmap-assumptions')).toBeNull();
    });

    it('hides open questions section when array is empty', () => {
      const content = buildCanonicalContent();
      (content as Record<string, unknown>).openQuestions = [];
      render(<RoadmapArtifactRenderer content={content} />);
      expect(screen.queryByTestId('roadmap-open-questions')).toBeNull();
    });
  });
});
