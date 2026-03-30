import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { WorkspaceDetailPanel } from '@/components/skills/workspace-detail-panel';
import { renderWithWorkspaceStore, makeWorkspace, makeArtifact, makeApprovalRef } from './skill-workspace-test-helpers';
import type { UUIDv7 } from '@/types/common';

describe('WorkspaceDetailPanel', () => {
  it('renders placeholder when no workspace is selected', () => {
    renderWithWorkspaceStore(<WorkspaceDetailPanel />, {
      selectedWorkspace: null,
    });
    expect(screen.getByText('Select a workspace to view details.')).toBeInTheDocument();
  });

  it('renders workspace name and status', () => {
    const ws = makeWorkspace({ name: 'My Workspace', status: 'active' });
    renderWithWorkspaceStore(<WorkspaceDetailPanel />, {
      selectedWorkspace: ws,
    });

    expect(screen.getByText('My Workspace')).toBeInTheDocument();
    expect(screen.getByText('active')).toBeInTheDocument();
  });

  it('renders description when present', () => {
    const ws = makeWorkspace({ description: 'A detailed description' });
    renderWithWorkspaceStore(<WorkspaceDetailPanel />, {
      selectedWorkspace: ws,
    });

    expect(screen.getByText('A detailed description')).toBeInTheDocument();
  });

  it('renders currentPhase and currentRole', () => {
    const ws = makeWorkspace({ currentPhase: 'analysis', currentRole: 'researcher' });
    renderWithWorkspaceStore(<WorkspaceDetailPanel />, {
      selectedWorkspace: ws,
    });

    expect(screen.getByText('analysis')).toBeInTheDocument();
    expect(screen.getByText('researcher')).toBeInTheDocument();
  });

  it('renders metadata JSON when non-empty', () => {
    const ws = makeWorkspace({ metadata: { key: 'value' } });
    renderWithWorkspaceStore(<WorkspaceDetailPanel />, {
      selectedWorkspace: ws,
    });

    expect(screen.getByText('Metadata')).toBeInTheDocument();
    expect(screen.getByText(/"key": "value"/)).toBeInTheDocument();
  });

  it('renders state JSON when non-empty', () => {
    const ws = makeWorkspace({ state: { step: 3 } });
    renderWithWorkspaceStore(<WorkspaceDetailPanel />, {
      selectedWorkspace: ws,
    });

    expect(screen.getByText('State')).toBeInTheDocument();
    expect(screen.getByText(/"step": 3/)).toBeInTheDocument();
  });

  it('does not render metadata section when empty', () => {
    const ws = makeWorkspace({ metadata: {} });
    renderWithWorkspaceStore(<WorkspaceDetailPanel />, {
      selectedWorkspace: ws,
    });

    expect(screen.queryByText('Metadata')).not.toBeInTheDocument();
  });

  it('shows Pause button for active workspace', () => {
    const ws = makeWorkspace({ status: 'active' });
    renderWithWorkspaceStore(<WorkspaceDetailPanel />, {
      selectedWorkspace: ws,
    });

    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
  });

  it('shows Resume button for paused workspace', () => {
    const ws = makeWorkspace({ status: 'paused' });
    renderWithWorkspaceStore(<WorkspaceDetailPanel />, {
      selectedWorkspace: ws,
    });

    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();
  });

  it('hides action buttons for archived workspace', () => {
    const ws = makeWorkspace({ status: 'archived' });
    renderWithWorkspaceStore(<WorkspaceDetailPanel />, {
      selectedWorkspace: ws,
    });

    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
  });

  it('renders artifacts and approval refs sections', () => {
    const ws = makeWorkspace();
    renderWithWorkspaceStore(<WorkspaceDetailPanel />, {
      selectedWorkspace: ws,
      artifacts: [],
      approvalRefs: [],
    });

    expect(screen.getByText('Artifacts')).toBeInTheDocument();
    expect(screen.getByText('Approval References')).toBeInTheDocument();
  });
});
