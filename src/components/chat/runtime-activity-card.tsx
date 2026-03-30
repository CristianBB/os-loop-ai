'use client';

import type { RuntimeEvent } from '@/types';
import { cn } from '@/lib/ui/cn';
import { SkillSetupCard } from './skill-setup-card';
import { McpServerProposalCard } from './mcp-server-proposal-card';
import { SystemCommandProposalCard } from './system-command-proposal-card';

export interface RuntimeActivityCardProps {
  event: RuntimeEvent;
  className?: string;
  onApprove?: (requestId: string) => void;
  onApproveAndWhitelist?: (requestId: string, command: string) => void;
  onDeny?: (requestId: string) => void;
}

export function RuntimeActivityCard({
  event,
  className,
  onApprove,
  onApproveAndWhitelist,
  onDeny,
}: RuntimeActivityCardProps) {
  return (
    <div className={cn('rounded-lg border border-border p-3 text-sm overflow-hidden', className)}>
      {renderContent(event, onApprove, onDeny, onApproveAndWhitelist)}
    </div>
  );
}

function renderContent(
  event: RuntimeEvent,
  onApprove?: (requestId: string) => void,
  onDeny?: (requestId: string) => void,
  onApproveAndWhitelist?: (requestId: string, command: string) => void,
) {
  switch (event.type) {
    case 'thinking.started':
      return (
        <div className="flex items-center gap-2 text-muted-foreground">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-blue-500" />
          <span>Thinking</span>
        </div>
      );

    case 'thinking.updated':
      return (
        <div className="flex items-center gap-2 text-muted-foreground">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-blue-500" />
          <span>{event.payload.summary}</span>
        </div>
      );

    case 'thinking.completed':
      return (
        <div className="flex items-center gap-2 text-muted-foreground">
          <CheckIcon className="h-3 w-3 text-green-500" />
          <span>Finished thinking</span>
        </div>
      );

    case 'tool.started':
      return (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <WrenchIcon className="h-3 w-3 text-blue-500" />
            <span className="font-medium">{event.payload.toolName}</span>
          </div>
          <pre className="overflow-x-auto text-xs text-muted-foreground">
            {JSON.stringify(event.payload.args, null, 2)}
          </pre>
        </div>
      );

    case 'tool.progress':
      return (
        <div className="flex items-center gap-2">
          <WrenchIcon className="h-3 w-3 text-blue-500" />
          <span>{event.payload.message}</span>
          <span className="text-xs text-muted-foreground">{event.payload.progress}%</span>
        </div>
      );

    case 'tool.completed':
      return (
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
            <CheckIcon className="h-3 w-3" />
            <span className="font-medium">{event.payload.toolName}</span>
            <span className="text-xs text-muted-foreground">{event.payload.duration}ms</span>
          </div>
          {event.payload.result != null && (
            <pre className="overflow-x-auto text-xs text-muted-foreground max-h-60 overflow-y-auto whitespace-pre-wrap break-words">
              {JSON.stringify(event.payload.result, null, 2)}
            </pre>
          )}
        </div>
      );

    case 'tool.failed':
      return (
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-destructive">
            <XIcon className="h-3 w-3" />
            <span className="font-medium">{event.payload.toolName}</span>
            <span className="text-xs text-muted-foreground">{event.payload.duration}ms</span>
          </div>
          <p className="text-xs text-destructive/80 pl-5">{event.payload.error}</p>
        </div>
      );

    case 'skill.started':
      return (
        <div className="flex items-center gap-2">
          <ZapIcon className="h-3 w-3 text-purple-500" />
          <span className="font-medium">{event.payload.skillName}</span>
        </div>
      );

    case 'skill.progress':
      return (
        <div className="flex items-center gap-2">
          <ZapIcon className="h-3 w-3 text-purple-500" />
          <span>{event.payload.message}</span>
          <span className="text-xs text-muted-foreground">{event.payload.progress}%</span>
        </div>
      );

    case 'skill.completed':
      return (
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
            <CheckIcon className="h-3 w-3" />
            <span>Skill completed</span>
            <span className="text-xs text-muted-foreground">{event.payload.duration}ms</span>
          </div>
          {event.payload.result != null && (
            <pre className="overflow-x-auto text-xs text-muted-foreground max-h-60 overflow-y-auto whitespace-pre-wrap break-words">
              {JSON.stringify(event.payload.result, null, 2)}
            </pre>
          )}
        </div>
      );

    case 'skill.failed':
      return (
        <div className="flex items-center gap-2 text-destructive">
          <XIcon className="h-3 w-3" />
          <span>Skill failed: {event.payload.error}</span>
        </div>
      );

    case 'marketplace.search.started':
      return (
        <div className="flex items-center gap-2">
          <SearchIcon className="h-3 w-3 text-amber-500" />
          <span>{event.payload.query}</span>
        </div>
      );

    case 'marketplace.search.completed':
      return (
        <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
          <CheckIcon className="h-3 w-3" />
          <span>Found {event.payload.resultCount} skills</span>
        </div>
      );

    case 'skill.install.started':
      return (
        <div className="flex items-center gap-2">
          <DownloadIcon className="h-3 w-3 text-blue-500" />
          <span>Installing {event.payload.skillName}</span>
        </div>
      );

    case 'skill.install.completed':
      return (
        <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
          <CheckIcon className="h-3 w-3" />
          <span>Installed {event.payload.skillName} v{event.payload.version}</span>
        </div>
      );

    case 'skill.generate.started':
      return (
        <div className="flex items-center gap-2">
          <ZapIcon className="h-3 w-3 text-purple-500 animate-pulse" />
          <span>Generating skill: {event.payload.description}</span>
        </div>
      );

    case 'skill.generate.completed':
      return (
        <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
          <CheckIcon className="h-3 w-3" />
          <span>Generated {event.payload.skillName}</span>
        </div>
      );

    case 'skill.setup.required':
      return <SkillSetupCard payload={event.payload} />;

    case 'approval.requested': {
      // Render domain-specific approval cards when gatedAction metadata is present
      if (event.payload.gatedAction?.mcpServerProposal) {
        return <McpServerProposalCard payload={event.payload} onApprove={onApprove} onDeny={onDeny} />;
      }

      if (event.payload.gatedAction?.systemCommandProposal) {
        return <SystemCommandProposalCard payload={event.payload} onApprove={onApprove} onApproveAndWhitelist={onApproveAndWhitelist} onDeny={onDeny} />;
      }

      const actionLabel = formatApprovalAction(event.payload.action);
      return (
        <div className="space-y-2 overflow-hidden">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldIcon className="h-3 w-3 shrink-0 text-amber-500" />
            <span className="font-medium truncate">{actionLabel}</span>
          </div>
          <p className="text-xs text-muted-foreground break-words">{event.payload.reason}</p>
          {(onApprove || onDeny) && event.payload.requestId ? (
            <div className="flex gap-2">
              {onApprove && (
                <button
                  type="button"
                  onClick={() => onApprove(event.payload.requestId)}
                  className="rounded-md border border-green-500/30 bg-green-500/10 px-3 py-1 text-xs font-medium text-green-600 hover:bg-green-500/20 dark:text-green-400"
                >
                  Approve
                </button>
              )}
              {onDeny && (
                <button
                  type="button"
                  onClick={() => onDeny(event.payload.requestId)}
                  className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-500/20 dark:text-red-400"
                >
                  Deny
                </button>
              )}
            </div>
          ) : (
            <div className="flex gap-2">
              {event.payload.options.map((opt: string) => (
                <span
                  key={opt}
                  className="rounded-md border border-border px-2 py-0.5 text-xs"
                >
                  {opt}
                </span>
              ))}
            </div>
          )}
        </div>
      );
    }

    case 'approval.resolved':
      return (
        <div className="flex items-center gap-2 text-muted-foreground">
          <CheckIcon className="h-3 w-3" />
          <span>Approval: {event.payload.decision} ({event.payload.resolvedBy})</span>
        </div>
      );

    case 'assistant.message.started':
      return (
        <div className="flex items-center gap-2 text-muted-foreground">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-green-500" />
          <span>Responding...</span>
        </div>
      );

    case 'assistant.message.delta':
      // Deltas are rendered in the chat view; not shown in activity.
      return null;

    case 'assistant.message.completed':
      return (
        <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
          <CheckIcon className="h-3 w-3" />
          <span>Response complete</span>
        </div>
      );

    case 'run.created':
      return (
        <div className="flex items-center gap-2 text-muted-foreground">
          <span className="inline-block h-2 w-2 rounded-full bg-blue-500" />
          <span>Run started ({event.payload.trigger})</span>
        </div>
      );

    case 'run.status':
      return (
        <div className="flex items-center gap-2 text-muted-foreground">
          <span>{event.payload.message}</span>
        </div>
      );

    case 'run.completed':
      return (
        <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
          <CheckIcon className="h-3 w-3" />
          <span>Run completed — {event.payload.toolCallsExecuted} tool calls</span>
        </div>
      );

    case 'run.failed':
      return (
        <div className="flex items-center gap-2 text-destructive">
          <XIcon className="h-3 w-3" />
          <span>Run failed: {event.payload.error}</span>
        </div>
      );

    case 'memory.persisted': {
      const memoryCategoryLabels: Record<string, string> = {
        user: 'User preference',
        episodic: 'Experience',
        semantic: 'Knowledge',
        checkpoint: 'Checkpoint',
      };
      const memoryCategoryBadgeStyles: Record<string, string> = {
        user: 'bg-purple-600 text-white dark:bg-purple-500',
        episodic: 'bg-blue-500 text-white dark:bg-blue-600',
        semantic: 'bg-green-600 text-white dark:bg-green-600',
        checkpoint: 'bg-amber-500 text-white dark:bg-amber-600',
      };
      const categoryLabel = memoryCategoryLabels[event.payload.category] ?? event.payload.category;
      const badgeStyle = memoryCategoryBadgeStyles[event.payload.category] ?? 'bg-secondary text-secondary-foreground';
      return (
        <div className="space-y-1 text-muted-foreground">
          <div className="flex items-center gap-2">
            <BrainIcon className="h-3 w-3 shrink-0" />
            <span className="font-medium">Memory saved</span>
            <span className={cn('inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium', badgeStyle)}>
              {categoryLabel}
            </span>
          </div>
          <p className="text-xs pl-5 break-words">{event.payload.summary}</p>
        </div>
      );
    }

    case 'document.changed': {
      const docTypeLabels: Record<string, string> = {
        user_model: 'User Model',
        agent_profile: 'Agent Profile',
        identity_definition: 'Identity',
        soul_definition: 'Soul',
        policy_set: 'Policies',
        agent_settings: 'Settings',
      };
      const docLabel = docTypeLabels[event.payload.documentType] ?? event.payload.documentType;
      return (
        <div className="space-y-1 text-muted-foreground">
          <div className="flex items-center gap-2">
            <PencilIcon className="h-3 w-3 shrink-0 text-teal-500" />
            <span className="font-medium">Document updated</span>
            <span className={cn('inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-teal-600 text-white dark:bg-teal-500')}>
              {docLabel}
            </span>
          </div>
        </div>
      );
    }

    case 'conversation.compacted':
      return (
        <div className="flex items-center gap-2 text-muted-foreground">
          <CheckIcon className="h-3 w-3" />
          <span>Compacted {event.payload.messagesCompacted} messages</span>
        </div>
      );

    case 'voice.state.changed':
      return (
        <div className="flex items-center gap-2 text-muted-foreground">
          <span>Voice: {event.payload.state}</span>
        </div>
      );

    default:
      return null;
  }
}

// ─── Helpers ───

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  user_model: 'Update user model',
  agent_profile: 'Update agent profile',
  identity_definition: 'Update identity',
  soul_definition: 'Update soul',
  policy_set: 'Update policies',
  agent_settings: 'Update settings',
};

function formatApprovalAction(action: string): string {
  // Try to parse as JSON (e.g. {"type":"self_modify_document","documentType":"user_model",...})
  try {
    const parsed = JSON.parse(action);
    if (parsed && typeof parsed === 'object' && parsed.documentType) {
      return DOCUMENT_TYPE_LABELS[parsed.documentType] ?? `Modify ${parsed.documentType}`;
    }
  } catch {
    // Not JSON — check if it contains a known document type pattern like "self_modify_document: user_model"
  }

  for (const [docType, label] of Object.entries(DOCUMENT_TYPE_LABELS)) {
    if (action.includes(docType)) {
      return label;
    }
  }

  // Return as-is but truncate if too long
  return action.length > 80 ? `${action.slice(0, 77)}...` : action;
}

// ─── Icons ───

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M18 6 6 18" /><path d="m6 6 12 12" />
    </svg>
  );
}

function WrenchIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
    </svg>
  );
}

function ZapIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
    </svg>
  );
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" x2="12" y1="15" y2="3" />
    </svg>
  );
}

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    </svg>
  );
}

function PencilIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
    </svg>
  );
}

function BrainIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z" />
      <path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z" />
    </svg>
  );
}
