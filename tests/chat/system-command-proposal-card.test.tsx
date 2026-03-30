import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SystemCommandProposalCard } from '@/components/chat/system-command-proposal-card';
import type { ApprovalRequestedPayload } from '@/types/events';

function makePayload(overrides: Partial<ApprovalRequestedPayload> = {}): ApprovalRequestedPayload {
  return {
    requestId: 'req-1',
    action: 'system_execute_command: {"command":"ls","args":["-la"]}',
    reason: 'Executing a system command requires user approval',
    options: ['approve', 'deny'],
    gatedAction: {
      toolCallId: 'tc-1',
      toolName: 'system_execute_command',
      args: { command: 'ls', args: ['-la'] },
      systemCommandProposal: {
        command: 'ls',
        args: ['-la'],
        workingDirectory: '/home/user',
        reason: 'List files in the directory',
      },
    },
    ...overrides,
  };
}

describe('SystemCommandProposalCard', () => {
  it('renders command details', () => {
    render(<SystemCommandProposalCard payload={makePayload()} />);

    expect(screen.getByText('Execute Command')).toBeDefined();
    expect(screen.getByText('ls -la')).toBeDefined();
    expect(screen.getByText('/home/user')).toBeDefined();
    expect(screen.getByText('List files in the directory')).toBeDefined();
  });

  it('renders three action buttons when all callbacks provided', () => {
    const onApprove = vi.fn();
    const onApproveAndWhitelist = vi.fn();
    const onDeny = vi.fn();

    render(
      <SystemCommandProposalCard
        payload={makePayload()}
        onApprove={onApprove}
        onApproveAndWhitelist={onApproveAndWhitelist}
        onDeny={onDeny}
      />,
    );

    expect(screen.getByText('Approve')).toBeDefined();
    expect(screen.getByText('Approve & Always Allow')).toBeDefined();
    expect(screen.getByText('Deny')).toBeDefined();
  });

  it('calls onApprove with requestId', () => {
    const onApprove = vi.fn();
    render(<SystemCommandProposalCard payload={makePayload()} onApprove={onApprove} />);

    fireEvent.click(screen.getByText('Approve'));
    expect(onApprove).toHaveBeenCalledWith('req-1');
  });

  it('calls onApproveAndWhitelist with requestId and command', () => {
    const onApproveAndWhitelist = vi.fn();
    render(
      <SystemCommandProposalCard
        payload={makePayload()}
        onApprove={vi.fn()}
        onApproveAndWhitelist={onApproveAndWhitelist}
      />,
    );

    fireEvent.click(screen.getByText('Approve & Always Allow'));
    expect(onApproveAndWhitelist).toHaveBeenCalledWith('req-1', 'ls');
  });

  it('calls onDeny with requestId', () => {
    const onDeny = vi.fn();
    render(<SystemCommandProposalCard payload={makePayload()} onDeny={onDeny} />);

    fireEvent.click(screen.getByText('Deny'));
    expect(onDeny).toHaveBeenCalledWith('req-1');
  });

  it('renders fallback options when no callbacks provided', () => {
    render(<SystemCommandProposalCard payload={makePayload()} />);

    expect(screen.getByText('approve')).toBeDefined();
    expect(screen.getByText('deny')).toBeDefined();
  });
});
