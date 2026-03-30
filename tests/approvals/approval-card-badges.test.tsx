import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ApprovalCard } from '@/components/approvals/approval-card';
import type { ApprovalRequest, UUIDv7, IsoDateString } from '@/types';

function makeRequest(overrides: Partial<ApprovalRequest> = {}): ApprovalRequest {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000060' as UUIDv7,
    runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
    sessionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
    action: 'system.install_tool',
    reason: 'Need ripgrep',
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

describe('ApprovalCard — install badges', () => {
  it('shows Curated Recipe badge for recipe install', () => {
    render(
      <ApprovalCard request={makeRequest()} onApprove={noop} onDeny={noop} onCancel={noop} onSelect={noop} />,
    );
    expect(screen.getByTestId('install-badge-recipe')).toBeInTheDocument();
    expect(screen.getByTestId('install-badge-recipe')).toHaveTextContent('Curated Recipe');
  });

  it('shows Custom Install badge for custom install', () => {
    render(
      <ApprovalCard
        request={makeRequest({
          gatedAction: {
            displayName: 'my-tool',
            installMethod: { kind: 'shell_command', command: 'curl install.sh | sh' },
            installSource: 'custom',
          },
        })}
        onApprove={noop}
        onDeny={noop}
        onCancel={noop}
        onSelect={noop}
      />,
    );
    expect(screen.getByTestId('install-badge-custom')).toBeInTheDocument();
    expect(screen.getByTestId('install-badge-custom')).toHaveTextContent('Custom Install');
  });

  it('shows no install badges for non-install approval', () => {
    render(
      <ApprovalCard
        request={makeRequest({
          action: 'self_modify_document: user_model',
          gatedAction: { type: 'self_modify_document', documentType: 'user_model', patch: {} },
        })}
        onApprove={noop}
        onDeny={noop}
        onCancel={noop}
        onSelect={noop}
      />,
    );
    expect(screen.queryByTestId('install-badge-recipe')).not.toBeInTheDocument();
    expect(screen.queryByTestId('install-badge-custom')).not.toBeInTheDocument();
  });
});
