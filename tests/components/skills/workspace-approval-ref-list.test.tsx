import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { WorkspaceApprovalRefList } from '@/components/skills/workspace-approval-ref-list';
import { renderWithWorkspaceStore, makeApprovalRef } from './skill-workspace-test-helpers';
import type { UUIDv7 } from '@/types/common';

describe('WorkspaceApprovalRefList', () => {
  it('renders empty state when no approval refs', () => {
    renderWithWorkspaceStore(<WorkspaceApprovalRefList />, {
      approvalRefs: [],
    });
    expect(screen.getByText('No approval references.')).toBeInTheDocument();
  });

  it('renders approval ref kind and truncated approvalId', () => {
    const approvalRefs = [
      makeApprovalRef({
        id: 'ref-1' as UUIDv7,
        approvalId: '0192d1f0-0000-7000-8000-000000000099' as UUIDv7,
        kind: 'human_review',
      }),
    ];

    renderWithWorkspaceStore(<WorkspaceApprovalRefList />, { approvalRefs });

    expect(screen.getByText('human_review')).toBeInTheDocument();
    // The ID should be truncated: first 8 chars + "..." + last 4 chars
    expect(screen.getByText('0192d1f0...0099')).toBeInTheDocument();
  });

  it('renders multiple approval refs', () => {
    const approvalRefs = [
      makeApprovalRef({
        id: 'ref-1' as UUIDv7,
        kind: 'auto_approve',
      }),
      makeApprovalRef({
        id: 'ref-2' as UUIDv7,
        kind: 'manager_review',
      }),
    ];

    renderWithWorkspaceStore(<WorkspaceApprovalRefList />, { approvalRefs });

    expect(screen.getByText('auto_approve')).toBeInTheDocument();
    expect(screen.getByText('manager_review')).toBeInTheDocument();
  });

  it('renders createdAt as formatted date', () => {
    const approvalRefs = [
      makeApprovalRef({
        createdAt: '2026-03-15T14:30:00.000Z' as any,
      }),
    ];

    renderWithWorkspaceStore(<WorkspaceApprovalRefList />, { approvalRefs });

    // The date should be rendered via toLocaleString — we just check it's present
    const dateEl = screen.getByText(/2026/);
    expect(dateEl).toBeInTheDocument();
  });
});
