import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RepositorySourcesPanel } from '@/components/skills/repository-sources-panel';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { createTestSkillStoreDeps, makeRepositorySource } from './skill-store-test-helpers';
import type { StoreApi } from 'zustand/vanilla';
import type { SkillStoreState } from '@/stores/skill-store';
import React from 'react';

let deps: SkillStoreDeps;
let store: StoreApi<SkillStoreState>;

function Wrapper({ children }: { children: React.ReactNode }) {
  return <SkillStoreContext.Provider value={store}>{children}</SkillStoreContext.Provider>;
}

beforeEach(() => {
  deps = createTestSkillStoreDeps();
  store = createSkillStore(deps);
});

describe('RepositorySourcesPanel', () => {
  it('shows official source by default', async () => {
    store.setState({
      repositorySources: [
        makeRepositorySource({ label: 'Official OS Loop AI', kind: 'official', isOfficial: true }),
      ],
    });

    render(<RepositorySourcesPanel />, { wrapper: Wrapper });

    expect(screen.getByText('Official OS Loop AI')).toBeInTheDocument();
    expect(screen.getByText('Official')).toBeInTheDocument();
  });

  it('official source has no remove button', async () => {
    store.setState({
      repositorySources: [
        makeRepositorySource({ label: 'Official OS Loop AI', kind: 'official', isOfficial: true, id: 'official' }),
      ],
    });

    render(<RepositorySourcesPanel />, { wrapper: Wrapper });

    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument();
  });

  it('shows custom sources with toggle and remove', async () => {
    store.setState({
      repositorySources: [
        makeRepositorySource({ label: 'Official OS Loop AI', kind: 'official', isOfficial: true }),
        makeRepositorySource({ label: 'My Custom Repo', kind: 'custom', isOfficial: false, id: 'custom-1', enabled: true }),
      ],
    });

    render(<RepositorySourcesPanel />, { wrapper: Wrapper });

    expect(screen.getByText('My Custom Repo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /remove/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /disable/i })).toBeInTheDocument();
  });

  it('add repository form submits', async () => {
    const user = userEvent.setup();
    store.setState({
      repositorySources: [
        makeRepositorySource({ label: 'Official OS Loop AI', kind: 'official', isOfficial: true }),
      ],
    });

    const addSpy = vi.spyOn(store.getState(), 'addRepositorySource');

    render(<RepositorySourcesPanel />, { wrapper: Wrapper });

    await user.type(screen.getByPlaceholderText(/repository url/i), 'https://github.com/test/repo');
    await user.type(screen.getByPlaceholderText(/label/i), 'Test Repo');
    await user.click(screen.getByRole('button', { name: /add/i }));

    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith('https://github.com/test/repo', 'Test Repo');
    });
  });

  it('disable button calls disableRepositorySource', async () => {
    const user = userEvent.setup();
    store.setState({
      repositorySources: [
        makeRepositorySource({ label: 'Custom Repo', kind: 'custom', isOfficial: false, id: 'custom-1', enabled: true }),
      ],
    });

    const disableSpy = vi.spyOn(store.getState(), 'disableRepositorySource');

    render(<RepositorySourcesPanel />, { wrapper: Wrapper });

    await user.click(screen.getByRole('button', { name: /disable/i }));

    await waitFor(() => {
      expect(disableSpy).toHaveBeenCalledWith('custom-1');
    });
  });

  it('enable button calls enableRepositorySource for disabled source', async () => {
    const user = userEvent.setup();
    store.setState({
      repositorySources: [
        makeRepositorySource({ label: 'Custom Repo', kind: 'custom', isOfficial: false, id: 'custom-1', enabled: false }),
      ],
    });

    const enableSpy = vi.spyOn(store.getState(), 'enableRepositorySource');

    render(<RepositorySourcesPanel />, { wrapper: Wrapper });

    await user.click(screen.getByRole('button', { name: /enable/i }));

    await waitFor(() => {
      expect(enableSpy).toHaveBeenCalledWith('custom-1');
    });
  });

  it('remove button calls removeRepositorySource', async () => {
    const user = userEvent.setup();
    store.setState({
      repositorySources: [
        makeRepositorySource({ label: 'Custom Repo', kind: 'custom', isOfficial: false, id: 'custom-1' }),
      ],
    });

    const removeSpy = vi.spyOn(store.getState(), 'removeRepositorySource');

    render(<RepositorySourcesPanel />, { wrapper: Wrapper });

    await user.click(screen.getByRole('button', { name: /remove/i }));

    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith('custom-1');
    });
  });
});
