import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { InlineApprovalCard } from '@/components/chat/inline-approval-card';
import type { UUIDv7 } from '@/types';

// ─── Mock approval store ───
const mockApproveRequest = vi.fn();
const mockDenyRequest = vi.fn();
const mockApproveAndWhitelistRequest = vi.fn();

let mockPendingApprovals: Array<{ id: string }> = [];

vi.mock('@/stores/approval-store-context', () => ({
  useApprovalStore: (selector: (s: unknown) => unknown) =>
    selector({ pendingApprovals: mockPendingApprovals }),
  useApprovalStoreApi: () => ({
    getState: () => ({
      approveRequest: mockApproveRequest,
      denyRequest: mockDenyRequest,
      approveAndWhitelistRequest: mockApproveAndWhitelistRequest,
    }),
  }),
}));

const REQUEST_ID = '01942e8f-0000-7000-8000-000000000001' as unknown as string;
const RUN_ID = '01942e8f-0000-7000-8000-000000000002' as unknown as string;

const baseProps = {
  requestId: REQUEST_ID,
  runId: RUN_ID,
  action: 'workspace_manage: create',
  reason: 'Creating a workspace requires approval',
  options: ['approve', 'deny'],
};

describe('InlineApprovalCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPendingApprovals = [{ id: REQUEST_ID }];
  });

  it('renders generic approval card with Approve and Deny buttons when pending', () => {
    render(<InlineApprovalCard {...baseProps} />);

    expect(screen.getByText(baseProps.action)).toBeInTheDocument();
    expect(screen.getByText(baseProps.reason)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deny' })).toBeInTheDocument();
  });

  it('calls approveRequest when Approve is clicked', () => {
    render(<InlineApprovalCard {...baseProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    expect(mockApproveRequest).toHaveBeenCalledWith(REQUEST_ID);
  });

  it('calls denyRequest when Deny is clicked', () => {
    render(<InlineApprovalCard {...baseProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'Deny' }));

    expect(mockDenyRequest).toHaveBeenCalledWith(REQUEST_ID);
  });

  it('shows resolved badge when approval is no longer pending', () => {
    mockPendingApprovals = [];

    render(<InlineApprovalCard {...baseProps} />);

    expect(screen.getByText('Approval resolved')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deny' })).not.toBeInTheDocument();
  });

  it('renders MCP server proposal card when gatedAction.mcpServerProposal present', () => {
    const gatedAction = {
      mcpServerProposal: {
        name: 'test-server',
        url: 'http://localhost:3000',
        transportType: 'stdio',
        reason: 'For testing',
      },
    };

    render(<InlineApprovalCard {...baseProps} gatedAction={gatedAction} />);

    expect(screen.getByText('Add MCP Server')).toBeInTheDocument();
    expect(screen.getByText('test-server')).toBeInTheDocument();
  });

  it('renders system command proposal card when gatedAction.systemCommandProposal present', () => {
    const gatedAction = {
      systemCommandProposal: {
        command: 'npm',
        args: ['install', 'express'],
        workingDirectory: '/app',
        reason: 'Install dependency',
      },
    };

    render(<InlineApprovalCard {...baseProps} gatedAction={gatedAction} />);

    expect(screen.getByText('Execute Command')).toBeInTheDocument();
    expect(screen.getByText('npm install express')).toBeInTheDocument();
  });

  it('truncates long action labels', () => {
    const longAction = 'a'.repeat(100);

    render(<InlineApprovalCard {...baseProps} action={longAction} />);

    expect(screen.getByText(`${'a'.repeat(77)}...`)).toBeInTheDocument();
  });
});
