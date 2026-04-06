import { describe, it, expect, beforeEach } from 'vitest';
import { createStore } from 'zustand/vanilla';
import type { IsoDateString, UUIDv7 } from '@/types';
import type { UserInputRequest, WorkspaceRun, WorkspaceRunStatus } from '@/types/workspace-run';
import type { ApprovalRequest } from '@/types/approvals';
import type { ApprovalRequestRepository, UserInputRequestRepository, WorkspaceRunRepository, InboxItemStateRepository } from '@/lib/db/repositories/interfaces';
import { createInboxStore, type InboxStoreState } from '@/stores/inbox-store';
import type { BridgeStoreState } from '@/stores/bridge-store';

const RECENT = '2025-01-15T10:00:00.000Z' as IsoDateString;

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
    message: 'Please provide the API key',
    inputSchema: { type: 'object' },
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
    reason: 'Skill requires package',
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
    currentPhase: null,
    currentRole: null,
    currentStep: null,
    progress: { percent: null, message: null },
    waitingFor: { kind: 'none', refId: null, prompt: null },
    recovery: { checkpointId: null, recoverable: false, dirty: false, lastRecoveryError: null },
    createdAt: RECENT,
    updatedAt: RECENT,
    ...overrides,
  };
}

function makeMockRepo<T>(data: T[]): { getAll: () => Promise<T[]>; getPending?: () => Promise<T[]> } {
  return {
    getAll: async () => data,
    getPending: async () => data,
  };
}

function makeBridgeStore(connected: boolean) {
  return createStore<BridgeStoreState>(() => ({
    activationState: connected ? 'connected' : 'disconnected',
  } as BridgeStoreState));
}

describe('InboxStore', () => {
  let store: ReturnType<typeof createInboxStore>;

  function setup(opts: {
    inputs?: UserInputRequest[];
    approvals?: ApprovalRequest[];
    runs?: WorkspaceRun[];
    bridgeConnected?: boolean;
    skillSummaries?: Array<{ id: string; definitionId: string; slug: string; hasViews: boolean }>;
  } = {}) {
    store = createInboxStore({
      approvalRequestRepo: makeMockRepo(opts.approvals ?? []) as unknown as ApprovalRequestRepository,
      userInputRequestRepo: makeMockRepo(opts.inputs ?? []) as unknown as UserInputRequestRepository,
      workspaceRunRepo: makeMockRepo(opts.runs ?? []) as unknown as WorkspaceRunRepository,
      inboxItemStateRepo: {
        getAll: async () => [],
        put: async () => {},
        delete: async () => {},
        pruneExcept: async () => {},
      } as unknown as InboxItemStateRepository,
      bridgeStore: makeBridgeStore(opts.bridgeConnected ?? true),
      skillSummaries: () => opts.skillSummaries ?? [],
    });
  }

  beforeEach(() => {
    setup();
  });

  it('starts with empty state', () => {
    const state = store.getState();
    expect(state.items).toEqual([]);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.pendingCount).toBe(0);
  });

  it('loadInbox populates items from repos', async () => {
    const input = makeUserInputRequest();
    const approval = makeApprovalRequest();
    setup({ inputs: [input], approvals: [approval] });

    await store.getState().loadInbox();
    const state = store.getState();

    expect(state.items).toHaveLength(2);
    expect(state.pendingCount).toBe(2);
    expect(state.loading).toBe(false);
  });

  it('pendingCount reflects only high-priority items', async () => {
    const input = makeUserInputRequest();
    const run = makeWorkspaceRun({
      id: makeId(5),
      status: 'waiting_bridge_job',
      waitingFor: { kind: 'bridge_job', refId: makeId(50), prompt: null },
    });
    setup({ inputs: [input], runs: [run], bridgeConnected: false });

    await store.getState().loadInbox();
    const state = store.getState();

    // input is high, bridge_unavailable is medium
    expect(state.pendingCount).toBe(1);
    expect(state.items).toHaveLength(2);
  });

  it('dismissItem removes item and updates pendingCount', async () => {
    const input = makeUserInputRequest();
    setup({ inputs: [input] });

    await store.getState().loadInbox();
    expect(store.getState().items).toHaveLength(1);

    store.getState().dismissItem(`inbox:user_input:${input.id}`);
    expect(store.getState().items).toHaveLength(0);
    expect(store.getState().pendingCount).toBe(0);
  });

  it('handles errors gracefully', async () => {
    store = createInboxStore({
      approvalRequestRepo: {
        getPending: async () => { throw new Error('DB error'); },
      } as unknown as ApprovalRequestRepository,
      userInputRequestRepo: makeMockRepo([]) as unknown as UserInputRequestRepository,
      workspaceRunRepo: makeMockRepo([]) as unknown as WorkspaceRunRepository,
      inboxItemStateRepo: {
        getAll: async () => [],
        put: async () => {},
        delete: async () => {},
        pruneExcept: async () => {},
      } as unknown as InboxItemStateRepository,
      bridgeStore: makeBridgeStore(true),
      skillSummaries: () => [],
    });

    await store.getState().loadInbox();
    const state = store.getState();
    expect(state.error).toBe('DB error');
    expect(state.loading).toBe(false);
  });

  it('resolves skillSlug and skillHasViews via skillSummaries dependency', async () => {
    const input = makeUserInputRequest({ skillId: makeId(30) });
    setup({
      inputs: [input],
      skillSummaries: [{ id: makeId(30), definitionId: makeId(30), slug: 'startup-product-studio', hasViews: true }],
    });

    await store.getState().loadInbox();
    const state = store.getState();

    expect(state.items).toHaveLength(1);
    expect(state.items[0].skillSlug).toBe('startup-product-studio');
    expect(state.items[0].skillHasViews).toBe(true);
  });

  it('filters out non-pending inputs', async () => {
    const answered = makeUserInputRequest({ status: 'answered' });
    const pending = makeUserInputRequest({ id: makeId(5), status: 'pending' });
    setup({ inputs: [answered, pending] });

    await store.getState().loadInbox();
    expect(store.getState().items).toHaveLength(1);
    expect(store.getState().items[0].id).toContain(makeId(5));
  });
});
