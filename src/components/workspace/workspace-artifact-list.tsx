'use client';

import { useState } from 'react';
import Markdown from 'react-markdown';
import type { SkillWorkspaceArtifact } from '@/types/skill-workspace';

const ARTIFACT_STATUS_STYLES: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
  pending_approval: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
  approved: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  rejected: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
  superseded: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
};

/** Extract the best markdown string from artifact content. */
function extractMarkdown(content: Record<string, unknown>): string | null {
  // Support common field names used by skills: raw, body, markdown, content, text
  for (const key of ['raw', 'body', 'markdown', 'content', 'text']) {
    const val = content[key];
    if (typeof val === 'string' && val.length > 0) return val;
  }
  return null;
}

export function WorkspaceArtifactList({ artifacts }: { artifacts: SkillWorkspaceArtifact[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (artifacts.length === 0) return null;

  return (
    <div data-testid="workspace-artifact-list" className="space-y-3">
      <h2 className="text-sm font-medium">Artifacts</h2>
      <div className="space-y-2">
        {artifacts.map((artifact) => {
          const isExpanded = expandedId === artifact.id;
          const md = extractMarkdown(artifact.content);

          return (
            <div key={artifact.id} className="rounded-md border bg-card text-xs">
              <button
                type="button"
                className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-accent/50 transition-colors"
                onClick={() => setExpandedId(isExpanded ? null : artifact.id)}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-muted-foreground">{isExpanded ? '▾' : '▸'}</span>
                  <span className="font-medium truncate">{artifact.title}</span>
                  <span className="text-muted-foreground">({artifact.type})</span>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${ARTIFACT_STATUS_STYLES[artifact.status] ?? ''}`}
                >
                  {artifact.status.replace(/_/g, ' ')}
                </span>
              </button>

              {isExpanded && (
                <div className="border-t px-3 py-3">
                  {md ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none">
                      <Markdown>{md}</Markdown>
                    </div>
                  ) : (
                    <pre className="max-h-64 overflow-auto rounded bg-muted p-2 text-xs whitespace-pre-wrap">
                      {JSON.stringify(artifact.content, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
