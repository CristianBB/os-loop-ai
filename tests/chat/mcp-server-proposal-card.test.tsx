import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { McpServerProposalCard } from '@/components/chat/mcp-server-proposal-card';
import type { ApprovalRequestedPayload } from '@/types/events';

function makePayload(overrides?: Partial<ApprovalRequestedPayload>): ApprovalRequestedPayload {
  return {
    requestId: '01942e8f-8e3a-7000-8000-000000000099',
    action: 'mcp_request_add_server: {"name":"Google Cloud"}',
    reason: 'Agent-requested MCP server addition requires approval',
    options: ['approve', 'deny'],
    gatedAction: {
      mcpServerProposal: {
        name: 'Google Cloud',
        url: 'https://mcp.gcloud.com',
        transportType: 'streamable-http',
        reason: 'Need Cloud Run access',
      },
    },
    ...overrides,
  };
}

describe('McpServerProposalCard', () => {
  it('renders server proposal details', () => {
    render(<McpServerProposalCard payload={makePayload()} />);

    expect(screen.getByText('Add MCP Server')).toBeInTheDocument();
    expect(screen.getByText('Google Cloud')).toBeInTheDocument();
    expect(screen.getByText('https://mcp.gcloud.com')).toBeInTheDocument();
    expect(screen.getByText('streamable-http')).toBeInTheDocument();
    expect(screen.getByText('Need Cloud Run access')).toBeInTheDocument();
  });

  it('renders Approve and Deny buttons when handlers are provided', () => {
    const onApprove = vi.fn();
    const onDeny = vi.fn();
    render(<McpServerProposalCard payload={makePayload()} onApprove={onApprove} onDeny={onDeny} />);

    screen.getByRole('button', { name: 'Approve' }).click();
    expect(onApprove).toHaveBeenCalledWith('01942e8f-8e3a-7000-8000-000000000099');

    screen.getByRole('button', { name: 'Deny' }).click();
    expect(onDeny).toHaveBeenCalledWith('01942e8f-8e3a-7000-8000-000000000099');
  });

  it('renders option badges when no handlers are provided', () => {
    render(<McpServerProposalCard payload={makePayload()} />);

    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.getByText('approve')).toBeInTheDocument();
    expect(screen.getByText('deny')).toBeInTheDocument();
  });

  it('handles missing gatedAction gracefully', () => {
    const payload = makePayload({ gatedAction: undefined });
    render(<McpServerProposalCard payload={payload} />);

    expect(screen.getByText('Add MCP Server')).toBeInTheDocument();
    // No server details displayed when gatedAction is missing
    expect(screen.queryByText('Google Cloud')).not.toBeInTheDocument();
  });
});
