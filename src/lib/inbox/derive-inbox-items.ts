import type { IsoDateString, UUIDv7 } from '@/types';
import type { UserInputRequest } from '@/types/workspace-run';
import type { WorkspaceRun } from '@/types/workspace-run';
import type { ApprovalRequest } from '@/types/approvals';
import type { InboxItem, InboxItemState, InboxPriority, InboxAction } from '@/types/inbox';

const PRIORITY_ORDER: Record<InboxPriority, number> = { high: 0, medium: 1, low: 2 };

const BRIDGE_REJECTION_PATTERNS = [
  'bridge command rejected',
  'bridge execution rejected',
  'not_whitelisted',
  'bridge_rejection',
];

export interface SkillViewInfo {
  readonly definitionId: string;
  readonly slug: string;
  readonly hasViews: boolean;
}

export interface DeriveInboxItemsParams {
  readonly pendingInputs: readonly UserInputRequest[];
  readonly pendingApprovals: readonly ApprovalRequest[];
  readonly activeRuns: readonly WorkspaceRun[];
  readonly recentlyCompletedRuns: readonly WorkspaceRun[];
  readonly bridgeConnected: boolean;
  readonly skillLookup: ReadonlyMap<string, SkillViewInfo>;
  /** Map of item ID → persisted state ('read' | 'deleted'). */
  readonly itemStates: ReadonlyMap<string, InboxItemState>;
  readonly now: IsoDateString;
}

function isBridgeRejectionError(error: string | null): boolean {
  if (!error) return false;
  const lower = error.toLowerCase();
  return BRIDGE_REJECTION_PATTERNS.some((p) => lower.includes(p));
}

function resolveSkill(skillId: string | null, lookup: ReadonlyMap<string, SkillViewInfo>): { skillDefinitionId: string | null; skillSlug: string | null; skillHasViews: boolean } {
  if (!skillId) return { skillDefinitionId: null, skillSlug: null, skillHasViews: false };
  const info = lookup.get(skillId);
  if (!info) return { skillDefinitionId: null, skillSlug: null, skillHasViews: false };
  return { skillDefinitionId: info.definitionId, skillSlug: info.slug, skillHasViews: info.hasViews };
}

function appendManagementActions(base: readonly InboxAction[], isRead: boolean): readonly InboxAction[] {
  const extra: InboxAction[] = [];
  if (!isRead) extra.push('mark_read');
  extra.push('delete');
  return [...base, ...extra];
}

type RawInboxItem = Omit<InboxItem, 'read'>;

export function deriveInboxItems(params: DeriveInboxItemsParams): InboxItem[] {
  const { pendingInputs, pendingApprovals, activeRuns, recentlyCompletedRuns, bridgeConnected, skillLookup, itemStates } = params;
  const items: RawInboxItem[] = [];

  for (const input of pendingInputs) {
    const { skillDefinitionId, skillSlug, skillHasViews } = resolveSkill(input.skillId, skillLookup);
    items.push({
      id: `inbox:user_input:${input.id}`,
      kind: 'user_input',
      priority: 'high',
      createdAt: input.createdAt,
      workspaceId: input.workspaceId,
      runId: input.runId,
      sessionId: null,
      skillId: input.skillId,
      skillDefinitionId,
      skillSlug,
      skillHasViews,
      title: input.title,
      summary: input.message,
      actions: ['answer', 'open_workspace'] as const,
    });
  }

  for (const approval of pendingApprovals) {
    items.push({
      id: `inbox:approval:${approval.id}`,
      kind: 'approval',
      priority: 'high',
      createdAt: approval.requestedAt,
      workspaceId: null,
      runId: approval.runId,
      sessionId: approval.sessionId,
      skillId: null,
      skillDefinitionId: null,
      skillSlug: null,
      skillHasViews: false,
      title: `Approval required: ${approval.action}`,
      summary: approval.reason,
      actions: ['review'] as const,
    });
  }

  for (const run of activeRuns) {
    if (run.status === 'failed') {
      const { skillDefinitionId: failDefId, skillSlug: failSlug, skillHasViews: failViews } = resolveSkill(run.skillId, skillLookup);
      if (run.recovery.recoverable) {
        items.push({
          id: `inbox:recoverable_failure:${run.id}`,
          kind: 'recoverable_failure',
          priority: 'high',
          createdAt: run.createdAt,
          workspaceId: run.workspaceId,
          runId: run.id,
          sessionId: null,
          skillId: run.skillId,
          skillDefinitionId: failDefId,
          skillSlug: failSlug,
          skillHasViews: failViews,
          title: 'Run failed — recovery available',
          summary: run.recovery.lastRecoveryError ?? 'Run failed and can be retried',
          actions: ['retry', 'open_workspace'] as const,
        });
      } else if (isBridgeRejectionError(run.recovery.lastRecoveryError)) {
        items.push({
          id: `inbox:bridge_rejection:${run.id}`,
          kind: 'bridge_rejection',
          priority: 'medium',
          createdAt: run.createdAt,
          workspaceId: run.workspaceId,
          runId: run.id,
          sessionId: null,
          skillId: run.skillId,
          skillDefinitionId: failDefId,
          skillSlug: failSlug,
          skillHasViews: failViews,
          title: 'Bridge command rejected',
          summary: run.recovery.lastRecoveryError ?? 'A bridge command was rejected',
          actions: ['open_workspace'] as const,
        });
      }
    }

    if (run.status === 'waiting_bridge_job' && !bridgeConnected) {
      const { skillDefinitionId: bridgeDefId, skillSlug: bridgeSlug, skillHasViews: bridgeViews } = resolveSkill(run.skillId, skillLookup);
      items.push({
        id: `inbox:bridge_unavailable:${run.id}`,
        kind: 'bridge_unavailable',
        priority: 'medium',
        createdAt: run.createdAt,
        workspaceId: run.workspaceId,
        runId: run.id,
        sessionId: null,
        skillId: run.skillId,
        skillDefinitionId: bridgeDefId,
        skillSlug: bridgeSlug,
        skillHasViews: bridgeViews,
        title: 'Bridge unavailable',
        summary: 'Run is waiting for a bridge job but the bridge is disconnected',
        actions: ['connect_bridge', 'open_workspace'] as const,
      });
    }
  }

  for (const run of recentlyCompletedRuns) {
    // Skip runs that never progressed beyond the internal initialization phase
    if (run.currentPhase === 'agentic:init') continue;

    const { skillDefinitionId: compDefId, skillSlug: compSlug, skillHasViews: compViews } = resolveSkill(run.skillId, skillLookup);
    items.push({
      id: `inbox:phase_completed:${run.id}`,
      kind: 'phase_completed',
      priority: 'low',
      createdAt: run.createdAt,
      workspaceId: run.workspaceId,
      runId: run.id,
      sessionId: null,
      skillId: run.skillId,
      skillDefinitionId: compDefId,
      skillSlug: compSlug,
      skillHasViews: compViews,
      title: run.currentPhase ? `Phase completed: ${run.currentPhase}` : 'Run completed',
      summary: run.progress.message ?? 'A workspace run has completed',
      actions: ['open_workspace', 'dismiss'] as const,
    });
  }

  // Deduplicate by id
  const seen = new Set<string>();
  const deduped = items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });

  // Apply persisted states: filter deleted, mark read, add management actions
  const withStates = deduped
    .filter((item) => itemStates.get(item.id) !== 'deleted')
    .map((item) => {
      const isRead = itemStates.get(item.id) === 'read';
      return {
        ...item,
        read: isRead,
        actions: appendManagementActions(item.actions, isRead),
      };
    });

  withStates.sort((a, b) => {
    const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    if (pDiff !== 0) return pDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });

  return withStates;
}
