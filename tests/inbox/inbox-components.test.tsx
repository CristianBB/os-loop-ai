import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { IsoDateString, UUIDv7 } from '@/types';
import type { InboxItem, InboxAction } from '@/types/inbox';
import { InboxBadge } from '@/components/inbox/inbox-badge';
import { InboxCard } from '@/components/inbox/inbox-card';
import { InboxList } from '@/components/inbox/inbox-list';

const TS = '2025-01-15T10:00:00.000Z' as IsoDateString;
function makeId(n: number): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(n).padStart(12, '0')}` as UUIDv7;
}

function makeInboxItem(overrides: Partial<InboxItem> = {}): InboxItem {
  return {
    id: 'inbox:user_input:1',
    kind: 'user_input',
    priority: 'high',
    createdAt: TS,
    workspaceId: makeId(1),
    runId: makeId(2),
    sessionId: null,
    skillId: makeId(3),
    skillSlug: null,
    skillHasViews: false,
    title: 'Enter API key',
    summary: 'Please provide the key',
    actions: ['answer', 'open_workspace'] as InboxAction[],
    ...overrides,
  };
}

describe('InboxBadge', () => {
  it('renders count when > 0', () => {
    render(<InboxBadge count={5} />);
    expect(screen.getByTestId('inbox-badge')).toHaveTextContent('5');
  });

  it('renders nothing when count is 0', () => {
    const { container } = render(<InboxBadge count={0} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows 99+ for large counts', () => {
    render(<InboxBadge count={150} />);
    expect(screen.getByTestId('inbox-badge')).toHaveTextContent('99+');
  });
});

describe('InboxCard', () => {
  it('renders item title and summary', () => {
    const item = makeInboxItem();
    render(<InboxCard item={item} onAction={vi.fn()} />);
    expect(screen.getByText('Enter API key')).toBeTruthy();
    expect(screen.getByText('Please provide the key')).toBeTruthy();
  });

  it('renders action buttons', () => {
    const item = makeInboxItem({ actions: ['answer', 'open_workspace'] });
    render(<InboxCard item={item} onAction={vi.fn()} />);
    expect(screen.getByTestId('inbox-action-answer')).toBeTruthy();
    expect(screen.getByTestId('inbox-action-open_workspace')).toBeTruthy();
  });

  it('calls onAction when action button is clicked', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const item = makeInboxItem();
    render(<InboxCard item={item} onAction={onAction} />);

    await user.click(screen.getByTestId('inbox-action-answer'));
    expect(onAction).toHaveBeenCalledWith('answer', item);
  });
});

describe('InboxList', () => {
  it('shows empty state when no items', () => {
    render(<InboxList items={[]} onAction={vi.fn()} />);
    expect(screen.getByText('No pending items')).toBeTruthy();
  });

  it('groups high-priority items under Requires Attention', () => {
    const items = [makeInboxItem({ priority: 'high' })];
    render(<InboxList items={items} onAction={vi.fn()} />);
    expect(screen.getByTestId('inbox-section-attention')).toBeTruthy();
  });

  it('groups medium/low items under Updates', () => {
    const items = [makeInboxItem({ id: 'b', priority: 'medium', kind: 'bridge_unavailable' })];
    render(<InboxList items={items} onAction={vi.fn()} />);
    expect(screen.getByTestId('inbox-section-updates')).toBeTruthy();
  });

  it('shows both sections when both priorities exist', () => {
    const items = [
      makeInboxItem({ id: 'a', priority: 'high' }),
      makeInboxItem({ id: 'b', priority: 'low', kind: 'phase_completed' }),
    ];
    render(<InboxList items={items} onAction={vi.fn()} />);
    expect(screen.getByTestId('inbox-section-attention')).toBeTruthy();
    expect(screen.getByTestId('inbox-section-updates')).toBeTruthy();
  });
});
