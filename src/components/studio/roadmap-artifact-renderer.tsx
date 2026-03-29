'use client';

import { useState } from 'react';
import { isRoadmapArtifactContent } from '@/types/studio';
import type { RoadmapArtifactContent, RoadmapPhase, RoadmapPhaseRiskLevel, RoadmapPhaseComplexity } from '@/types/studio';

const RISK_STYLES: Record<RoadmapPhaseRiskLevel, string> = {
  low: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
  high: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
};

const COMPLEXITY_STYLES: Record<RoadmapPhaseComplexity, string> = {
  low: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  medium: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
  high: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200',
};

interface RoadmapArtifactRendererProps {
  content: Record<string, unknown>;
}

export function RoadmapArtifactRenderer({ content }: RoadmapArtifactRendererProps) {
  if (!isRoadmapArtifactContent(content)) {
    return (
      <pre data-testid="roadmap-raw-json" className="whitespace-pre-wrap text-xs text-muted-foreground">
        {JSON.stringify(content, null, 2)}
      </pre>
    );
  }

  const roadmap = content as RoadmapArtifactContent;

  return (
    <div data-testid="roadmap-structured-view" className="space-y-4 text-xs">
      <ProductSummarySection summary={roadmap.productSummary} />
      <ScopeSection scope={roadmap.productScope} />
      <TopologySection topology={roadmap.projectTopology} />
      <PhasesSection phases={roadmap.phases} />
      <MilestonesSection milestones={roadmap.milestones} phases={roadmap.phases} />
      {roadmap.assumptions.length > 0 && <AssumptionsSection assumptions={roadmap.assumptions} />}
      {roadmap.openQuestions.length > 0 && <OpenQuestionsSection questions={roadmap.openQuestions} />}
    </div>
  );
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-semibold text-foreground uppercase tracking-wide">{children}</h3>;
}

function ProductSummarySection({ summary }: { summary: RoadmapArtifactContent['productSummary'] }) {
  return (
    <div data-testid="roadmap-product-summary" className="space-y-2">
      <SectionHeader>Product Summary</SectionHeader>
      <p className="text-muted-foreground">{summary.description}</p>
      <div className="flex flex-wrap gap-1">
        {summary.targetUsers.map((user) => (
          <span key={user} className="inline-flex rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium">
            {user}
          </span>
        ))}
      </div>
      <p className="text-muted-foreground italic">{summary.coreValueProposition}</p>
    </div>
  );
}

function ScopeSection({ scope }: { scope: RoadmapArtifactContent['productScope'] }) {
  return (
    <div data-testid="roadmap-scope" className="space-y-2">
      <SectionHeader>Scope</SectionHeader>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="font-medium text-green-700 dark:text-green-400 mb-1">Included</p>
          <ul className="space-y-0.5">
            {scope.included.map((item) => (
              <li key={item} className="flex items-start gap-1 text-muted-foreground">
                <span className="text-green-600 shrink-0">&#10003;</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-medium text-red-700 dark:text-red-400 mb-1">Excluded</p>
          <ul className="space-y-0.5">
            {scope.excluded.map((item) => (
              <li key={item} className="flex items-start gap-1 text-muted-foreground">
                <span className="text-red-600 shrink-0">&#10007;</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function TopologySection({ topology }: { topology: RoadmapArtifactContent['projectTopology'] }) {
  return (
    <div data-testid="roadmap-topology" className="space-y-2">
      <SectionHeader>Project Topology</SectionHeader>
      <div className="grid gap-2">
        {topology.map((project) => (
          <div key={project.projectId} className="rounded-md border bg-card p-2 space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-medium">{project.name}</span>
              <span className="text-muted-foreground">({project.projectId})</span>
            </div>
            <p className="text-muted-foreground">{project.purpose}</p>
            {project.techConsiderations.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {project.techConsiderations.map((tech) => (
                  <span key={tech} className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
                    {tech}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function PhasesSection({ phases }: { phases: RoadmapPhase[] }) {
  return (
    <div data-testid="roadmap-phases" className="space-y-2">
      <SectionHeader>Phases</SectionHeader>
      <div className="space-y-2">
        {phases.map((phase) => (
          <PhaseCard key={phase.id} phase={phase} />
        ))}
      </div>
    </div>
  );
}

function PhaseCard({ phase }: { phase: RoadmapPhase }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-md border bg-card">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between px-3 py-2 hover:bg-accent transition-colors text-left"
        data-testid={`phase-toggle-${phase.id}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-medium truncate">{phase.name}</span>
          <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${RISK_STYLES[phase.riskLevel]}`}>
            {phase.riskLevel} risk
          </span>
          <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${COMPLEXITY_STYLES[phase.estimatedComplexity]}`}>
            {phase.estimatedComplexity} complexity
          </span>
        </div>
        <span className="text-muted-foreground ml-2">{expanded ? '\u25B2' : '\u25BC'}</span>
      </button>
      {expanded && (
        <div data-testid={`phase-details-${phase.id}`} className="border-t px-3 py-2 space-y-2 bg-muted/30">
          <p className="text-muted-foreground">{phase.description}</p>

          {phase.goals.length > 0 && (
            <div>
              <p className="font-medium mb-0.5">Goals</p>
              <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
                {phase.goals.map((g) => <li key={g}>{g}</li>)}
              </ul>
            </div>
          )}

          {phase.deliverables.length > 0 && (
            <div>
              <p className="font-medium mb-0.5">Deliverables</p>
              <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
                {phase.deliverables.map((d) => <li key={d}>{d}</li>)}
              </ul>
            </div>
          )}

          {phase.involvedProjects.length > 0 && (
            <div>
              <p className="font-medium mb-0.5">Involved Projects</p>
              <div className="flex flex-wrap gap-1">
                {phase.involvedProjects.map((p) => (
                  <span key={p} className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium">{p}</span>
                ))}
              </div>
            </div>
          )}

          {phase.dependencies.length > 0 && (
            <div>
              <p className="font-medium mb-0.5">Dependencies</p>
              <div className="flex flex-wrap gap-1">
                {phase.dependencies.map((d) => (
                  <span key={d} className="rounded bg-muted px-1.5 py-0.5 text-[10px]">{d}</span>
                ))}
              </div>
            </div>
          )}

          {phase.validationCriteria.length > 0 && (
            <div>
              <p className="font-medium mb-0.5">Validation Criteria</p>
              <ul className="space-y-0.5 text-muted-foreground">
                {phase.validationCriteria.map((c) => (
                  <li key={c} className="flex items-start gap-1">
                    <span className="shrink-0">&#9744;</span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MilestonesSection({ milestones, phases }: { milestones: RoadmapArtifactContent['milestones']; phases: RoadmapPhase[] }) {
  const phaseNameMap = new Map(phases.map((p) => [p.id, p.name]));

  return (
    <div data-testid="roadmap-milestones" className="space-y-2">
      <SectionHeader>Milestones</SectionHeader>
      <div className="space-y-2">
        {milestones.map((ms) => (
          <div key={ms.id} className="rounded-md border bg-card p-2 space-y-1">
            <p className="font-medium">{ms.name}</p>
            <p className="text-muted-foreground">{ms.description}</p>
            <div className="flex flex-wrap gap-1">
              {ms.phaseIds.map((pid) => (
                <span key={pid} className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
                  {phaseNameMap.get(pid) ?? pid}
                </span>
              ))}
            </div>
            <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
              {ms.successCriteria.map((sc) => <li key={sc}>{sc}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function AssumptionsSection({ assumptions }: { assumptions: string[] }) {
  return (
    <div data-testid="roadmap-assumptions" className="space-y-2">
      <SectionHeader>Assumptions</SectionHeader>
      <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
        {assumptions.map((a) => <li key={a}>{a}</li>)}
      </ul>
    </div>
  );
}

function OpenQuestionsSection({ questions }: { questions: string[] }) {
  return (
    <div data-testid="roadmap-open-questions" className="space-y-2">
      <SectionHeader>Open Questions</SectionHeader>
      <ul className="space-y-0.5">
        {questions.map((q) => (
          <li key={q} className="flex items-start gap-1 text-amber-700 dark:text-amber-400">
            <span className="shrink-0">?</span>
            <span>{q}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
