import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApprovalList } from '@/components/approvals/approval-list';
import { ApprovalActions } from '@/components/approvals/approval-actions';
import { ApprovalDetailPanel } from '@/components/approvals/approval-detail-panel';
import { PendingApprovalBadge } from '@/components/approvals/pending-approval-badge';
import type { ApprovalRequest, UUIDv7, IsoDateString } from '@/types';

function makeRequest(overrides: Partial<ApprovalRequest> = {}): ApprovalRequest {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000060' as UUIDv7,
    runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
    sessionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
    action: 'self_modify_document: user_model',
    reason: 'Self-modification requires user approval',
    options: ['approve', 'deny'],
    status: 'pending',
    gatedAction: { type: 'self_modify_document', documentType: 'user_model', patch: {} },
    requestedAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    ...overrides,
  };
}

describe('ApprovalList', () => {
  it('renders approval cards when approvals exist', () => {
    const approvals = [makeRequest(), makeRequest({ id: '01942e8f-8e3a-7000-8000-000000000061' as UUIDv7 })];
    render(
      <ApprovalList
        approvals={approvals}
        onApprove={vi.fn()}
        onDeny={vi.fn()}
        onCancel={vi.fn()}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByTestId('approval-list')).toBeDefined();
  });

  it('renders empty state when no approvals', () => {
    render(
      <ApprovalList
        approvals={[]}
        onApprove={vi.fn()}
        onDeny={vi.fn()}
        onCancel={vi.fn()}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByTestId('empty-approvals')).toBeDefined();
  });
});

describe('ApprovalActions', () => {
  it('approve button calls onApprove', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const id = '01942e8f-8e3a-7000-8000-000000000060' as UUIDv7;
    render(<ApprovalActions requestId={id} onApprove={onApprove} onDeny={vi.fn()} onCancel={vi.fn()} />);
    await user.click(screen.getByTestId('approve-button'));
    expect(onApprove).toHaveBeenCalledWith(id);
  });

  it('deny button calls onDeny', async () => {
    const user = userEvent.setup();
    const onDeny = vi.fn();
    const id = '01942e8f-8e3a-7000-8000-000000000060' as UUIDv7;
    render(<ApprovalActions requestId={id} onApprove={vi.fn()} onDeny={onDeny} onCancel={vi.fn()} />);
    await user.click(screen.getByTestId('deny-button'));
    expect(onDeny).toHaveBeenCalledWith(id);
  });
});

describe('ApprovalDetailPanel', () => {
  it('renders detail when request provided', () => {
    const request = makeRequest();
    render(
      <ApprovalDetailPanel
        request={request}
        onApprove={vi.fn()}
        onDeny={vi.fn()}
        onCancel={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId('approval-detail-panel')).toBeDefined();
    expect(screen.getByText('self_modify_document: user_model')).toBeDefined();
  });

  it('renders nothing when request is null', () => {
    const { container } = render(
      <ApprovalDetailPanel
        request={null}
        onApprove={vi.fn()}
        onDeny={vi.fn()}
        onCancel={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('shows resolved status badges correctly', () => {
    const request = makeRequest({ status: 'approved' });
    render(
      <ApprovalDetailPanel
        request={request}
        onApprove={vi.fn()}
        onDeny={vi.fn()}
        onCancel={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText('approved')).toBeDefined();
    // Approve button should not appear for resolved approvals
    expect(screen.queryByTestId('approve-button')).toBeNull();
  });
});

import { ApprovalCard } from '@/components/approvals/approval-card';

describe('system tool install approval rendering', () => {
  it('ApprovalCard renders human-readable title for system install', () => {
    const request = makeRequest({
      action: 'system.install_tool',
      reason: 'Installing a system tool requires user approval',
      gatedAction: {
        type: 'system.install_tool',
        toolId: 'ripgrep',
        displayName: 'ripgrep',
        installMethod: {
          kind: 'package_manager',
          packageManager: 'brew',
          command: 'brew install ripgrep',
        },
      },
    });

    render(
      <ApprovalCard
        request={request}
        onApprove={vi.fn()}
        onDeny={vi.fn()}
        onCancel={vi.fn()}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText('Install ripgrep')).toBeDefined();
    expect(screen.getByText(/brew install ripgrep/)).toBeDefined();
  });

  it('ApprovalDetailPanel renders structured install details', () => {
    const request = makeRequest({
      action: 'system.install_tool',
      reason: 'Installing a system tool requires user approval',
      gatedAction: {
        type: 'system.install_tool',
        toolId: 'ripgrep',
        displayName: 'ripgrep',
        installMethod: {
          kind: 'package_manager',
          packageManager: 'brew',
          command: 'brew install ripgrep',
        },
      },
    });

    render(
      <ApprovalDetailPanel
        request={request}
        onApprove={vi.fn()}
        onDeny={vi.fn()}
        onCancel={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('ripgrep')).toBeDefined();
    expect(screen.getByText('brew install ripgrep')).toBeDefined();
    expect(screen.getByText('brew')).toBeDefined();
  });
});

describe('system command execute approval rendering', () => {
  it('ApprovalCard renders human-readable title for command execution', () => {
    const request = makeRequest({
      action: 'system.execute_command',
      reason: 'Executing a system command requires user approval',
      gatedAction: {
        type: 'system.execute_command',
        command: 'npm',
        args: ['install', '-g', 'typescript'],
        workingDirectory: '/home/user',
      },
    });

    render(
      <ApprovalCard
        request={request}
        onApprove={vi.fn()}
        onDeny={vi.fn()}
        onCancel={vi.fn()}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText('Execute: npm install -g typescript')).toBeDefined();
  });

  it('ApprovalDetailPanel renders structured execute details', () => {
    const request = makeRequest({
      action: 'system.execute_command',
      reason: 'Executing a system command requires user approval',
      gatedAction: {
        type: 'system.execute_command',
        command: 'npm',
        args: ['install', '-g', 'typescript'],
        workingDirectory: '/home/user',
      },
    });

    render(
      <ApprovalDetailPanel
        request={request}
        onApprove={vi.fn()}
        onDeny={vi.fn()}
        onCancel={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('npm')).toBeDefined();
    expect(screen.getByText('install -g typescript')).toBeDefined();
    expect(screen.getByText('/home/user')).toBeDefined();
  });
});

describe('periodic task approval with system tools', () => {
  it('renders approval for scheduled task using system tools', () => {
    const request = makeRequest({
      action: 'scheduler.create_task',
      reason: 'Creating a scheduled task that uses system tools requires approval',
      gatedAction: {
        type: 'scheduler.create_task',
        taskUsesSystemTools: true,
        taskName: 'Daily dependency check',
      },
    });

    render(
      <ApprovalDetailPanel
        request={request}
        onApprove={vi.fn()}
        onDeny={vi.fn()}
        onCancel={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('scheduler.create_task')).toBeDefined();
    expect(screen.getByText(/scheduled task that uses system tools/)).toBeDefined();
  });
});

describe('PendingApprovalBadge', () => {
  it('renders count when count > 0', () => {
    render(<PendingApprovalBadge count={3} />);
    expect(screen.getByTestId('pending-badge')).toBeDefined();
    expect(screen.getByText('3')).toBeDefined();
  });

  it('renders nothing when count is 0', () => {
    const { container } = render(<PendingApprovalBadge count={0} />);
    expect(container.innerHTML).toBe('');
  });
});
