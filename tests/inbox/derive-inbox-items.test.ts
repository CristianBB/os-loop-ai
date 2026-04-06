import { describe, it, expect } from 'vitest';
import type { IsoDateString, UUIDv7 } from '@/types';
import type { UserInputRequest } from '@/types/workspace-run';
import type { ApprovalRequest } from '@/types/approvals';
import type { WorkspaceRun, WorkspaceRunStatus } from '@/types/workspace-run';
import type { InboxItem, InboxPriority } from '@/types/inbox';
import { deriveInboxItems, type DeriveInboxItemsParams } from '@/lib/inbox/derive-inbox-items';

const NOW = '2025-01-15T10:30:00.000Z' as IsoDateString;
const RECENT = '2025-01-15T10:00:00.000Z' as IsoDateString;
const OLD = '2025-01-14T08:00:00.000Z' as IsoDateString;

function makeId(n: number): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(n).padStart(12, '0')}` as UUIDv7;
}

function makeUserInputRequest(overrides: Partial<UserInputRequest> = {}): UserInputRequest {
  return {
    id: makeId(1),
    workspaceId: makeId(10),
    runId: makeId(20),
    skillId: makeId(30),
    title: 'Enter API key',
    message: 'Please provide the API key for the service',
    inputSchema: { type: 'object', properties: { key: { type: 'string' } } },
    status: 'pending',
    answeredAt: null,
    response: null,
    createdAt: RECENT,
    updatedAt: RECENT,
    ...overrides,
  };
}

function makeApprovalRequest(overrides: Partial<ApprovalRequest> = {}): ApprovalRequest {
  return {
    id: makeId(2),
    runId: makeId(21),
    sessionId: makeId(40),
    action: 'install_package',
    reason: 'Skill requires npm package',
    options: ['approve', 'deny'],
    status: 'pending',
    gatedAction: null,
    requestedAt: RECENT,
    createdAt: RECENT,
    updatedAt: RECENT,
    ...overrides,
  };
}

function makeWorkspaceRun(overrides: Partial<WorkspaceRun> = {}): WorkspaceRun {
  return {
    id: makeId(3),
    workspaceId: makeId(10),
    skillId: makeId(30),
    status: 'running' as WorkspaceRunStatus,
    startedAt: RECENT,
    completedAt: null,
    currentPhase: 'research',
    currentRole: 'analyst',
    currentStep: 'step-1',
    progress: { percent: 50, message: 'Halfway done' },
    waitingFor: { kind: 'none', refId: null, prompt: null },
    recovery: { checkpointId: null, recoverable: false, dirty: false, lastRecoveryError: null },
    createdAt: RECENT,
    updatedAt: RECENT,
    ...overrides,
  };
}

function defaultParams(overrides: Partial<DeriveInboxItemsParams> = {}): DeriveInboxItemsParams {
  return {
    pendingInputs: [],
    pendingApprovals: [],
    activeRuns: [],
    recentlyCompletedRuns: [],
    bridgeConnected: true,
    skillLookup: new Map(),
    itemStates: new Map(),
    now: NOW,
    ...overrides,
  };
}

describe('deriveInboxItems', () => {
  it('returns empty array when all inputs are empty', () => {
    const items = deriveInboxItems(defaultParams());
    expect(items).toEqual([]);
  });

  it('derives user_input items from pending UserInputRequests', () => {
    const input = makeUserInputRequest();
    const items = deriveInboxItems(defaultParams({ pendingInputs: [input] }));

    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('user_input');
    expect(items[0].priority).toBe('high');
    expect(items[0].id).toBe(`inbox:user_input:${input.id}`);
    expect(items[0].workspaceId).toBe(input.workspaceId);
    expect(items[0].runId).toBe(input.runId);
    expect(items[0].title).toBe(input.title);
    expect(items[0].read).toBe(false);
    expect(items[0].actions).toContain('answer');
    expect(items[0].actions).toContain('open_workspace');
    expect(items[0].actions).toContain('mark_read');
    expect(items[0].actions).toContain('delete');
  });

  it('derives approval items from pending ApprovalRequests', () => {
    const approval = makeApprovalRequest();
    const items = deriveInboxItems(defaultParams({ pendingApprovals: [approval] }));

    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('approval');
    expect(items[0].priority).toBe('high');
    expect(items[0].id).toBe(`inbox:approval:${approval.id}`);
    expect(items[0].runId).toBe(approval.runId);
    expect(items[0].title).toContain(approval.action);
    expect(items[0].read).toBe(false);
    expect(items[0].actions).toContain('review');
    expect(items[0].actions).toContain('mark_read');
    expect(items[0].actions).toContain('delete');
  });

  it('derives recoverable_failure from failed runs with recoverable flag', () => {
    const run = makeWorkspaceRun({
      status: 'failed',
      recovery: { checkpointId: makeId(99), recoverable: true, dirty: false, lastRecoveryError: 'timeout' },
    });
    const items = deriveInboxItems(defaultParams({ activeRuns: [run] }));

    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('recoverable_failure');
    expect(items[0].priority).toBe('high');
    expect(items[0].read).toBe(false);
    expect(items[0].actions).toContain('retry');
    expect(items[0].actions).toContain('open_workspace');
    expect(items[0].actions).toContain('mark_read');
    expect(items[0].actions).toContain('delete');
  });

  it('derives bridge_rejection from failed runs with bridge rejection error', () => {
    const run = makeWorkspaceRun({
      status: 'failed',
      recovery: {
        checkpointId: null,
        recoverable: false,
        dirty: false,
        lastRecoveryError: 'bridge command rejected: not_whitelisted',
      },
    });
    const items = deriveInboxItems(defaultParams({ activeRuns: [run] }));

    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('bridge_rejection');
    expect(items[0].read).toBe(false);
    expect(items[0].priority).toBe('medium');
    expect(items[0].actions).toContain('open_workspace');
    expect(items[0].actions).toContain('mark_read');
    expect(items[0].actions).toContain('delete');
  });

  it('derives bridge_unavailable when run is waiting_bridge_job and bridge is disconnected', () => {
    const run = makeWorkspaceRun({
      status: 'waiting_bridge_job',
      waitingFor: { kind: 'bridge_job', refId: makeId(50), prompt: null },
    });
    const items = deriveInboxItems(defaultParams({ activeRuns: [run], bridgeConnected: false }));

    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('bridge_unavailable');
    expect(items[0].read).toBe(false);
    expect(items[0].priority).toBe('medium');
    expect(items[0].actions).toContain('connect_bridge');
    expect(items[0].actions).toContain('mark_read');
    expect(items[0].actions).toContain('delete');
  });

  it('does NOT derive bridge_unavailable when bridge is connected', () => {
    const run = makeWorkspaceRun({
      status: 'waiting_bridge_job',
      waitingFor: { kind: 'bridge_job', refId: makeId(50), prompt: null },
    });
    const items = deriveInboxItems(defaultParams({ activeRuns: [run], bridgeConnected: true }));

    expect(items).toHaveLength(0);
  });

  it('derives phase_completed from recently completed runs', () => {
    const run = makeWorkspaceRun({
      id: makeId(7),
      status: 'completed',
      completedAt: RECENT,
      currentPhase: 'analysis',
    });
    const items = deriveInboxItems(defaultParams({ recentlyCompletedRuns: [run] }));

    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('phase_completed');
    expect(items[0].priority).toBe('low');
    expect(items[0].read).toBe(false);
    expect(items[0].actions).toContain('open_workspace');
    expect(items[0].actions).toContain('dismiss');
    expect(items[0].actions).toContain('mark_read');
    expect(items[0].actions).toContain('delete');
  });

  it('sorts by priority (high first) then by createdAt descending', () => {
    const highItem = makeUserInputRequest({ id: makeId(1), createdAt: OLD });
    const mediumRun = makeWorkspaceRun({
      id: makeId(2),
      status: 'waiting_bridge_job',
      waitingFor: { kind: 'bridge_job', refId: makeId(50), prompt: null },
      createdAt: RECENT,
    });
    const lowRun = makeWorkspaceRun({
      id: makeId(3),
      status: 'completed',
      completedAt: RECENT,
      currentPhase: 'done',
      createdAt: RECENT,
    });
    const highItem2 = makeApprovalRequest({ id: makeId(4), createdAt: RECENT });

    const items = deriveInboxItems(defaultParams({
      pendingInputs: [highItem],
      pendingApprovals: [highItem2],
      activeRuns: [mediumRun],
      recentlyCompletedRuns: [lowRun],
      bridgeConnected: false,
    }));

    expect(items).toHaveLength(4);
    // High priority items first, most recent first within same priority
    expect(items[0].priority).toBe('high');
    expect(items[1].priority).toBe('high');
    expect(items[0].createdAt >= items[1].createdAt).toBe(true);
    // Then medium
    expect(items[2].priority).toBe('medium');
    // Then low
    expect(items[3].priority).toBe('low');
  });

  it('deduplicates items with the same source id', () => {
    const input = makeUserInputRequest();
    const items = deriveInboxItems(defaultParams({ pendingInputs: [input, input] }));

    // Same input passed twice should produce only one inbox item
    expect(items).toHaveLength(1);
  });

  it('does not derive items from non-recoverable failed runs without bridge rejection', () => {
    const run = makeWorkspaceRun({
      status: 'failed',
      recovery: { checkpointId: null, recoverable: false, dirty: false, lastRecoveryError: 'out of memory' },
    });
    const items = deriveInboxItems(defaultParams({ activeRuns: [run] }));

    expect(items).toHaveLength(0);
  });

  it('populates skillSlug and skillHasViews when skillLookup has a matching entry', () => {
    const input = makeUserInputRequest({ skillId: makeId(30) });
    const skillLookup = new Map([[makeId(30), { definitionId: makeId(30), slug: 'startup-product-studio', hasViews: true }]]);
    const items = deriveInboxItems(defaultParams({ pendingInputs: [input], skillLookup }));

    expect(items).toHaveLength(1);
    expect(items[0].skillSlug).toBe('startup-product-studio');
    expect(items[0].skillHasViews).toBe(true);
  });

  it('sets skillSlug to null and skillHasViews to false when skillLookup has no entry', () => {
    const input = makeUserInputRequest({ skillId: makeId(30) });
    const skillLookup = new Map(); // empty
    const items = deriveInboxItems(defaultParams({ pendingInputs: [input], skillLookup }));

    expect(items).toHaveLength(1);
    expect(items[0].skillSlug).toBeNull();
    expect(items[0].skillHasViews).toBe(false);
  });

  it('filters out recently completed runs with currentPhase "agentic:init"', () => {
    const run = makeWorkspaceRun({
      id: makeId(8),
      status: 'completed',
      completedAt: RECENT,
      currentPhase: 'agentic:init',
    });
    const items = deriveInboxItems(defaultParams({ recentlyCompletedRuns: [run] }));

    expect(items).toHaveLength(0);
  });

  it('keeps recently completed runs with meaningful phase names', () => {
    const run = makeWorkspaceRun({
      id: makeId(9),
      status: 'completed',
      completedAt: RECENT,
      currentPhase: 'roadmap-definition',
    });
    const items = deriveInboxItems(defaultParams({ recentlyCompletedRuns: [run] }));

    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Phase completed: roadmap-definition');
  });

  it('sets skillSlug to null for items with no skillId (e.g. approvals)', () => {
    const approval = makeApprovalRequest();
    const skillLookup = new Map([[makeId(99), { definitionId: makeId(99), slug: 'some-skill', hasViews: true }]]);
    const items = deriveInboxItems(defaultParams({ pendingApprovals: [approval], skillLookup }));

    expect(items).toHaveLength(1);
    expect(items[0].skillSlug).toBeNull();
    expect(items[0].skillHasViews).toBe(false);
  });

  it('resolves skillSlug for runs with views in skillLookup', () => {
    const run = makeWorkspaceRun({
      status: 'failed',
      skillId: makeId(30),
      recovery: { checkpointId: makeId(99), recoverable: true, dirty: false, lastRecoveryError: 'timeout' },
    });
    const skillLookup = new Map([[makeId(30), { definitionId: makeId(30), slug: 'startup-product-studio', hasViews: true }]]);
    const items = deriveInboxItems(defaultParams({ activeRuns: [run], skillLookup }));

    expect(items).toHaveLength(1);
    expect(items[0].skillSlug).toBe('startup-product-studio');
    expect(items[0].skillHasViews).toBe(true);
  });
});
