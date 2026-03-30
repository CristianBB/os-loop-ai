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
  | 'dismiss';

export interface InboxItem {
  readonly id: string;
  readonly kind: InboxItemKind;
  readonly priority: InboxPriority;
  readonly createdAt: IsoDateString;
  readonly workspaceId: UUIDv7 | null;
  readonly runId: UUIDv7 | null;
  readonly skillId: UUIDv7 | null;
  /** Slug of the source skill, resolved at derivation time. Null when unknown or no skill. */
  readonly skillSlug: string | null;
  /** Whether the source skill provides custom UI views. */
  readonly skillHasViews: boolean;
  readonly title: string;
  readonly summary: string;
  readonly actions: readonly InboxAction[];
}
