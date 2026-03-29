'use client';

import type { ImplementationPhaseRecord, RoadmapPhaseStatus } from '@/types/studio';

interface RoadmapPhaseProgressProps {
  records: ImplementationPhaseRecord[];
  activeIndex: number | null;
}

const STATUS_CONFIG: Record<RoadmapPhaseStatus, { label: string; className: string }> = {
  not_started: { label: 'Not Started', className: 'bg-muted text-muted-foreground' },
  planning: { label: 'Planning', className: 'bg-blue-100 text-blue-800' },
  plan_approved: { label: 'Plan Approved', className: 'bg-blue-200 text-blue-900' },
  implementing: { label: 'Implementing', className: 'bg-indigo-100 text-indigo-800' },
  qa_validating: { label: 'QA Validating', className: 'bg-purple-100 text-purple-800' },
  pm_reviewing: { label: 'PM Reviewing', className: 'bg-amber-100 text-amber-800' },
  user_reviewing: { label: 'Awaiting Review', className: 'bg-orange-100 text-orange-800' },
  completed: { label: 'Completed', className: 'bg-green-100 text-green-800' },
  failed: { label: 'Failed', className: 'bg-red-100 text-red-800' },
};

export function RoadmapPhaseProgress({ records, activeIndex }: RoadmapPhaseProgressProps) {
  if (records.length === 0) return null;

  return (
    <div data-testid="roadmap-phase-progress" className="rounded-lg border bg-card p-4 space-y-3">
      <h3 className="text-sm font-medium">Implementation Sub-Phases</h3>
      <div className="space-y-2">
        {records.map((record, index) => {
          const config = STATUS_CONFIG[record.status];
          const isActive = index === activeIndex;

          return (
            <div
              key={record.id}
              data-testid={`phase-record-${record.id}`}
              className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs ${
                isActive ? 'ring-2 ring-primary border-primary' : ''
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-medium truncate">{record.label}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {record.planArtifactId && (
                  <span data-testid="artifact-plan" className="text-muted-foreground" title="Plan artifact">
                    P
                  </span>
                )}
                {record.implementationReportArtifactId && (
                  <span data-testid="artifact-report" className="text-muted-foreground" title="Implementation report">
                    I
                  </span>
                )}
                {record.qaReportArtifactId && (
                  <span data-testid="artifact-qa" className="text-muted-foreground" title="QA report">
                    Q
                  </span>
                )}
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${config.className}`}>
                  {config.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
