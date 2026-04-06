import type { IsoDateString, UUIDv7 } from './common';

export type InboxItemKind =
  | 'user_input'
  | 'approval'
  | 'phase_completed'
  | 'recoverable_failure'
  | 'bridge_rejection'
  | 'bridge_unavailable';

export type InboxPriority = 'high' | 'medium' | 'low';

export type InboxAction =
  | 'answer'
  | 'review'
  | 'open_workspace'
  | 'retry'
  | 'continue'
  | 'connect_bridge'
  | 'dismiss'
  | 'mark_read'
  | 'delete';

export interface InboxItem {
  readonly id: string;
  readonly kind: InboxItemKind;
  readonly priority: InboxPriority;
  readonly createdAt: IsoDateString;
  readonly workspaceId: UUIDv7 | null;
  readonly runId: UUIDv7 | null;
  readonly sessionId: UUIDv7 | null;
  readonly skillId: UUIDv7 | null;
  /** Definition ID of the source skill, used for URL routing. Null when unknown or no skill. */
  readonly skillDefinitionId: string | null;
  /** Slug of the source skill, for display only. Null when unknown or no skill. */
  readonly skillSlug: string | null;
  /** Whether the source skill provides custom UI views. */
  readonly skillHasViews: boolean;
  readonly title: string;
  readonly summary: string;
  readonly actions: readonly InboxAction[];
  /** Whether the user has read this item. */
  readonly read: boolean;
}

export type InboxItemState = 'read' | 'deleted';

export interface InboxItemStateRecord {
  readonly id: string;
  state: InboxItemState;
  updatedAt: IsoDateString;
}
