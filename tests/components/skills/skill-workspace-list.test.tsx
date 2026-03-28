import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SkillWorkspaceList } from '@/components/skills/skill-workspace-list';
import { renderWithWorkspaceStore, makeWorkspace } from './skill-workspace-test-helpers';
import type { UUIDv7 } from '@/types/common';

describe('SkillWorkspaceList', () => {
  it('renders empty state when no workspaces', () => {
    renderWithWorkspaceStore(
      <SkillWorkspaceList skillId="skill-1" />,
      { workspaces: [], loading: false },
    );
    expect(screen.getByText('No workspaces yet.')).toBeInTheDocument();
  });

  it('renders loading state', () => {
    renderWithWorkspaceStore(
      <SkillWorkspaceList skillId="skill-1" />,
      { loading: true },
    );
    expect(screen.getByText('Loading workspaces...')).toBeInTheDocument();
  });

  it('renders error state', () => {
    renderWithWorkspaceStore(
      <SkillWorkspaceList skillId="skill-1" />,
      { loading: false, error: 'Something went wrong' },
    );
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });

  it('renders workspace names and status badges', () => {
    const workspaces = [
      makeWorkspace({ id: 'ws-1' as UUIDv7, name: 'Alpha', status: 'active' }),
      makeWorkspace({ id: 'ws-2' as UUIDv7, name: 'Beta', status: 'paused' }),
      makeWorkspace({ id: 'ws-3' as UUIDv7, name: 'Gamma', status: 'archived' }),
    ];

    renderWithWorkspaceStore(
      <SkillWorkspaceList skillId="skill-1" />,
      { workspaces, loading: false },
    );

    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
    expect(screen.getByText('Gamma')).toBeInTheDocument();
    expect(screen.getByText('active')).toBeInTheDocument();
    expect(screen.getByText('paused')).toBeInTheDocument();
    expect(screen.getByText('archived')).toBeInTheDocument();
  });

  it('renders currentPhase when set', () => {
    const workspaces = [
      makeWorkspace({ name: 'Phased', currentPhase: 'research' }),
    ];

    renderWithWorkspaceStore(
      <SkillWorkspaceList skillId="skill-1" />,
      { workspaces, loading: false },
    );

    expect(screen.getByText(/Phase: research/)).toBeInTheDocument();
  });

  it('shows Pause button for active workspaces and Resume for paused', () => {
    const workspaces = [
      makeWorkspace({ id: 'ws-1' as UUIDv7, name: 'Active One', status: 'active' }),
      makeWorkspace({ id: 'ws-2' as UUIDv7, name: 'Paused One', status: 'paused' }),
    ];

    renderWithWorkspaceStore(
      <SkillWorkspaceList skillId="skill-1" />,
      { workspaces, loading: false },
    );

    expect(screen.getByText('Pause')).toBeInTheDocument();
    expect(screen.getByText('Resume')).toBeInTheDocument();
  });

  it('does not show action buttons for archived workspaces', () => {
    const workspaces = [
      makeWorkspace({ name: 'Archived One', status: 'archived' }),
    ];

    renderWithWorkspaceStore(
      <SkillWorkspaceList skillId="skill-1" />,
      { workspaces, loading: false },
    );

    expect(screen.queryByText('Pause')).not.toBeInTheDocument();
    expect(screen.queryByText('Resume')).not.toBeInTheDocument();
    expect(screen.queryByText('Archive')).not.toBeInTheDocument();
  });

  it('highlights selected workspace with ring', () => {
    const ws = makeWorkspace({ id: 'ws-selected' as UUIDv7, name: 'Selected WS' });

    renderWithWorkspaceStore(
      <SkillWorkspaceList skillId="skill-1" />,
      { workspaces: [ws], selectedWorkspaceId: 'ws-selected' as UUIDv7, loading: false },
    );

    const card = screen.getByText('Selected WS').closest('[role="button"]');
    expect(card?.className).toContain('ring-2');
  });

  it('calls selectWorkspace when a card is clicked', async () => {
    const ws = makeWorkspace({ id: 'ws-click' as UUIDv7, name: 'Clickable' });
    const selectSpy = vi.fn().mockResolvedValue(undefined);

    renderWithWorkspaceStore(
      <SkillWorkspaceList skillId="skill-1" />,
      { workspaces: [ws], loading: false, selectWorkspace: selectSpy as any },
    );

    const user = userEvent.setup();
    await user.click(screen.getByText('Clickable'));

    expect(selectSpy).toHaveBeenCalledWith('ws-click');
  });
});
