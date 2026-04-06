import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { InboxItem, InboxItemState } from '@/types/inbox';
import type { ApprovalRequestRepository, UserInputRequestRepository, WorkspaceRunRepository, InboxItemStateRepository } from '@/lib/db/repositories/interfaces';
import type { BridgeStoreState } from './bridge-store';
import { deriveInboxItems } from '@/lib/inbox/derive-inbox-items';
import type { IsoDateString } from '@/types';
import { isTerminalStatus } from '@/lib/workspace-run/workspace-run-state-machine';

const RECENTLY_COMPLETED_WINDOW_MS = 60 * 60 * 1000; // 1 hour

export interface InboxStoreDeps {
  approvalRequestRepo: ApprovalRequestRepository;
  userInputRequestRepo: UserInputRequestRepository;
  workspaceRunRepo: WorkspaceRunRepository;
  inboxItemStateRepo: InboxItemStateRepository;
  bridgeStore: StoreApi<BridgeStoreState>;
  /** Returns current skill summaries for resolving skillId → slug/hasViews. */
  skillSummaries: () => Array<{ id: string; definitionId: string; slug: string; hasViews: boolean }>;
}

export interface InboxStoreState {
  items: InboxItem[];
  loading: boolean;
  error: string | null;
  /** Count of high-priority unread items. */
  pendingCount: number;
  /** Total unread count (all priorities). */
  unreadCount: number;

  loadInbox(): Promise<void>;
  dismissItem(id: string): void;
  markAsRead(id: string): Promise<void>;
  deleteItem(id: string): Promise<void>;
}

export function createInboxStore(deps: InboxStoreDeps) {
  const { approvalRequestRepo, userInputRequestRepo, workspaceRunRepo, inboxItemStateRepo, bridgeStore } = deps;

  return createStore<InboxStoreState>((set, get) => ({
    items: [],
    loading: false,
    error: null,
    pendingCount: 0,
    unreadCount: 0,

    async loadInbox() {
      set({ loading: true, error: null });
      try {
        const [pendingApprovals, allInputs, allRuns, allStates] = await Promise.all([
          approvalRequestRepo.getPending(),
          userInputRequestRepo.getAll(),
          workspaceRunRepo.getAll(),
          inboxItemStateRepo.getAll(),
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
        const skillLookup = new Map(summaries.map((s) => [s.id, { definitionId: s.definitionId, slug: s.slug, hasViews: s.hasViews }]));

        const itemStates = new Map<string, InboxItemState>(allStates.map((s) => [s.id, s.state]));

        const items = deriveInboxItems({
          pendingInputs,
          pendingApprovals,
          activeRuns,
          recentlyCompletedRuns,
          bridgeConnected,
          skillLookup,
          itemStates,
          now,
        });

        const pendingCount = items.filter((i) => i.priority === 'high' && !i.read).length;
        const unreadCount = items.filter((i) => !i.read).length;
        set({ items, loading: false, pendingCount, unreadCount });

        // Prune stale state records for items that no longer exist
        const activeIds = items.map((i) => i.id);
        void inboxItemStateRepo.pruneExcept(activeIds);
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err), loading: false });
      }
    },

    dismissItem(id: string) {
      const { items } = get();
      const filtered = items.filter((i) => i.id !== id);
      set({
        items: filtered,
        pendingCount: filtered.filter((i) => i.priority === 'high' && !i.read).length,
        unreadCount: filtered.filter((i) => !i.read).length,
      });
    },

    async markAsRead(id: string) {
      const now = new Date().toISOString() as IsoDateString;
      await inboxItemStateRepo.put({ id, state: 'read', updatedAt: now });

      const { items } = get();
      const updated = items.map((i) => i.id === id ? { ...i, read: true } : i);
      set({
        items: updated,
        pendingCount: updated.filter((i) => i.priority === 'high' && !i.read).length,
        unreadCount: updated.filter((i) => !i.read).length,
      });
    },

    async deleteItem(id: string) {
      const now = new Date().toISOString() as IsoDateString;
      await inboxItemStateRepo.put({ id, state: 'deleted', updatedAt: now });

      const { items } = get();
      const filtered = items.filter((i) => i.id !== id);
      set({
        items: filtered,
        pendingCount: filtered.filter((i) => i.priority === 'high' && !i.read).length,
        unreadCount: filtered.filter((i) => !i.read).length,
      });
    },
  }));
}
