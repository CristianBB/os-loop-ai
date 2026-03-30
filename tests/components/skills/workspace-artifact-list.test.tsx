import { describe, it, expect } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WorkspaceArtifactList } from '@/components/skills/workspace-artifact-list';
import { renderWithWorkspaceStore, makeArtifact } from './skill-workspace-test-helpers';
import type { UUIDv7 } from '@/types/common';

describe('WorkspaceArtifactList', () => {
  it('renders empty state when no artifacts', () => {
    renderWithWorkspaceStore(<WorkspaceArtifactList />, {
      artifacts: [],
    });
    expect(screen.getByText('No artifacts.')).toBeInTheDocument();
  });

  it('renders artifact titles and type badges', () => {
    const artifacts = [
      makeArtifact({ id: 'a-1' as UUIDv7, title: 'Research Notes', type: 'notes', status: 'draft' }),
      makeArtifact({ id: 'a-2' as UUIDv7, title: 'Final Report', type: 'report', status: 'approved' }),
    ];

    renderWithWorkspaceStore(<WorkspaceArtifactList />, { artifacts });

    expect(screen.getByText('Research Notes')).toBeInTheDocument();
    expect(screen.getByText('Final Report')).toBeInTheDocument();
    expect(screen.getByText('notes')).toBeInTheDocument();
    expect(screen.getByText('report')).toBeInTheDocument();
    expect(screen.getByText('draft')).toBeInTheDocument();
    expect(screen.getByText('approved')).toBeInTheDocument();
  });

  it('renders pending_approval status formatted without underscores', () => {
    const artifacts = [
      makeArtifact({ title: 'Pending One', status: 'pending_approval' }),
    ];

    renderWithWorkspaceStore(<WorkspaceArtifactList />, { artifacts });
    expect(screen.getByText('pending approval')).toBeInTheDocument();
  });

  it('expands artifact content on click', async () => {
    const artifacts = [
      makeArtifact({ title: 'Expandable', content: { data: 'secret' } }),
    ];

    renderWithWorkspaceStore(<WorkspaceArtifactList />, { artifacts });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Expandable/ }));

    expect(screen.getByText('Content')).toBeInTheDocument();
    expect(screen.getByText(/"data": "secret"/)).toBeInTheDocument();
  });

  it('collapses artifact content on second click', async () => {
    const artifacts = [
      makeArtifact({ title: 'Toggle Me', content: { info: 'visible' } }),
    ];

    renderWithWorkspaceStore(<WorkspaceArtifactList />, { artifacts });

    const user = userEvent.setup();

    // Click to expand
    await user.click(screen.getByRole('button', { name: /Toggle Me/ }));
    expect(screen.getByText('Content')).toBeInTheDocument();

    // Click again to collapse — use the button role to target the list item button
    await user.click(screen.getByRole('button', { name: /Toggle Me/ }));
    expect(screen.queryByText('Content')).not.toBeInTheDocument();
  });
});
