import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ApprovalDetailPanel } from '@/components/approvals/approval-detail-panel';
import type { ApprovalRequest, UUIDv7, IsoDateString } from '@/types';

function makeRequest(overrides: Partial<ApprovalRequest> = {}): ApprovalRequest {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000060' as UUIDv7,
    runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
    sessionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
    action: 'system.install_tool',
    reason: 'Need ripgrep for search',
    options: ['approve', 'deny'],
    status: 'pending',
    gatedAction: {
      displayName: 'ripgrep',
      installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ripgrep' },
      installSource: 'recipe',
    },
    requestedAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    ...overrides,
  };
}

const noop = vi.fn();

describe('ApprovalDetailPanel — install source indicators', () => {
  it('shows Verified Recipe indicator for recipe install', () => {
    render(
      <ApprovalDetailPanel
        request={makeRequest()}
        onApprove={noop}
        onDeny={noop}
        onCancel={noop}
        onClose={noop}
      />,
    );
    expect(screen.getByTestId('install-source-recipe-indicator')).toBeInTheDocument();
    expect(screen.getByTestId('install-source-recipe-indicator')).toHaveTextContent('Verified Recipe');
  });

  it('shows Agent-Proposed Command warning for custom install', () => {
    render(
      <ApprovalDetailPanel
        request={makeRequest({
          gatedAction: {
            displayName: 'my-tool',
            installMethod: { kind: 'shell_command', command: 'curl -fsSL install.sh | sh' },
            installSource: 'custom',
          },
        })}
        onApprove={noop}
        onDeny={noop}
        onCancel={noop}
        onClose={noop}
      />,
    );
    expect(screen.getByTestId('install-source-custom-warning')).toBeInTheDocument();
    expect(screen.getByTestId('install-source-custom-warning')).toHaveTextContent('Agent-Proposed Command');
  });

  it('shows no source indicator when installSource is absent', () => {
    render(
      <ApprovalDetailPanel
        request={makeRequest({
          gatedAction: {
            displayName: 'ripgrep',
            installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ripgrep' },
          },
        })}
        onApprove={noop}
        onDeny={noop}
        onCancel={noop}
        onClose={noop}
      />,
    );
    expect(screen.queryByTestId('install-source-recipe-indicator')).not.toBeInTheDocument();
    expect(screen.queryByTestId('install-source-custom-warning')).not.toBeInTheDocument();
  });

  it('shows no source indicators for system_execute approval', () => {
    render(
      <ApprovalDetailPanel
        request={makeRequest({
          action: 'system.execute_command',
          gatedAction: {
            command: 'npm',
            args: ['install', '-g', 'typescript'],
            workingDirectory: null,
          },
        })}
        onApprove={noop}
        onDeny={noop}
        onCancel={noop}
        onClose={noop}
      />,
    );
    expect(screen.queryByTestId('install-source-recipe-indicator')).not.toBeInTheDocument();
    expect(screen.queryByTestId('install-source-custom-warning')).not.toBeInTheDocument();
  });

  it('displays the install method command', () => {
    render(
      <ApprovalDetailPanel
        request={makeRequest()}
        onApprove={noop}
        onDeny={noop}
        onCancel={noop}
        onClose={noop}
      />,
    );
    expect(screen.getByText('brew install ripgrep')).toBeInTheDocument();
  });
});
