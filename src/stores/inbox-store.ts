import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { InboxItem } from '@/types/inbox';
import type { ApprovalRequestRepository, UserInputRequestRepository, WorkspaceRunRepository } from '@/lib/db/repositories/interfaces';
import type { BridgeStoreState } from './bridge-store';
import { deriveInboxItems } from '@/lib/inbox/derive-inbox-items';
import type { IsoDateString } from '@/types';
import { isTerminalStatus } from '@/lib/workspace-run/workspace-run-state-machine';

const RECENTLY_COMPLETED_WINDOW_MS = 60 * 60 * 1000; // 1 hour

export interface InboxStoreDeps {
  approvalRequestRepo: ApprovalRequestRepository;
  userInputRequestRepo: UserInputRequestRepository;
  workspaceRunRepo: WorkspaceRunRepository;
  bridgeStore: StoreApi<BridgeStoreState>;
  /** Returns current skill summaries for resolving skillId → slug/hasViews. */
  skillSummaries: () => Array<{ id: string; slug: string; hasViews: boolean }>;
}

export interface InboxStoreState {
  items: InboxItem[];
  loading: boolean;
  error: string | null;
  pendingCount: number;

  loadInbox(): Promise<void>;
  dismissItem(id: string): void;
}

export function createInboxStore(deps: InboxStoreDeps) {
  const { approvalRequestRepo, userInputRequestRepo, workspaceRunRepo, bridgeStore } = deps;

  return createStore<InboxStoreState>((set, get) => ({
    items: [],
    loading: false,
    error: null,
    pendingCount: 0,

    async loadInbox() {
      set({ loading: true, error: null });
      try {
        const [pendingApprovals, allInputs, allRuns] = await Promise.all([
          approvalRequestRepo.getPending(),
          userInputRequestRepo.getAll(),
          workspaceRunRepo.getAll(),
        ]);

        const pendingInputs = allInputs.filter((i) => i.status === 'pending');

        const now = new Date().toISOString() as IsoDateString;
        const recentCutoff = new Date(Date.now() - RECENTLY_COMPLETED_WINDOW_MS).toISOString();

        const activeRuns = allRuns.filter((r) => !isTerminalStatus(r.status) || (r.status === 'failed'));
        const recentlyCompletedRuns = allRuns.filter(
          (r) => r.status === 'completed' && r.completedAt && r.completedAt > recentCutoff,
        );

        const bridgeState = bridgeStore.getState();
        const bridgeConnected = bridgeState.activationState === 'connected';

        const summaries = deps.skillSummaries();
        const skillLookup = new Map(summaries.map((s) => [s.id, { slug: s.slug, hasViews: s.hasViews }]));

        const items = deriveInboxItems({
          pendingInputs,
          pendingApprovals,
          activeRuns,
          recentlyCompletedRuns,
          bridgeConnected,
          skillLookup,
          now,
        });

        const pendingCount = items.filter((i) => i.priority === 'high').length;
        set({ items, loading: false, pendingCount });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err), loading: false });
      }
    },

    dismissItem(id: string) {
      const { items } = get();
      const filtered = items.filter((i) => i.id !== id);
      set({
        items: filtered,
        pendingCount: filtered.filter((i) => i.priority === 'high').length,
      });
    },
  }));
}
