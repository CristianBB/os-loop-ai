import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MarketplaceBrowser } from '@/components/skills/marketplace-browser';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { createTestSkillStoreDeps, makeRepositorySkillRef, makeRepositorySource } from './skill-store-test-helpers';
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

describe('MarketplaceBrowser', () => {
  it('renders search input', () => {
    render(<MarketplaceBrowser />, { wrapper: Wrapper });
    expect(screen.getByPlaceholderText(/search/i)).toBeInTheDocument();
  });

  it('searching populates results', async () => {
    const ref = makeRepositorySkillRef({ title: 'search-result-skill' });
    store.setState({
      marketplaceSearchResults: {
        query: 'test',
        results: [ref],
        totalCount: 1,
        page: 1,
        pageSize: 20,
        sourcesSummary: [{ sourceId: 'official', sourceLabel: 'Official', status: 'success' as const, resultCount: 1 }],
      },
    });

    render(<MarketplaceBrowser />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByText('search-result-skill')).toBeInTheDocument();
    });
  });

  it('displays source summary when results are shown', async () => {
    const ref = makeRepositorySkillRef({ title: 'found-skill' });
    store.setState({
      marketplaceSearchResults: {
        query: 'test',
        results: [ref],
        totalCount: 1,
        page: 1,
        pageSize: 20,
        sourcesSummary: [
          { sourceId: 'official', sourceLabel: 'Official', status: 'success' as const, resultCount: 1 },
          { sourceId: 'custom-1', sourceLabel: 'Custom', status: 'error' as const, resultCount: 0, errorMessage: 'Network error' },
        ],
      },
    });

    render(<MarketplaceBrowser />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByText(/1 source/)).toBeInTheDocument();
      expect(screen.getByText(/1 unavailable/)).toBeInTheDocument();
    });
  });

  it('shows sources toggle with enabled count', async () => {
    store.setState({
      repositorySources: [
        makeRepositorySource({ label: 'Official', kind: 'official', isOfficial: true, enabled: true }),
        makeRepositorySource({ label: 'Custom', kind: 'custom', isOfficial: false, enabled: false, id: 'custom-1' }),
      ],
    });

    render(<MarketplaceBrowser />, { wrapper: Wrapper });

    expect(screen.getByRole('button', { name: /sources \(1\)/i })).toBeInTheDocument();
  });

  it('expanding sources section shows source labels', async () => {
    const user = userEvent.setup();
    store.setState({
      repositorySources: [
        makeRepositorySource({ label: 'Official OS Loop AI', kind: 'official', isOfficial: true, enabled: true }),
      ],
    });

    render(<MarketplaceBrowser />, { wrapper: Wrapper });

    await user.click(screen.getByRole('button', { name: /sources/i }));

    await waitFor(() => {
      expect(screen.getByText('Official OS Loop AI')).toBeInTheDocument();
    });
  });

  it('empty results show empty state', async () => {
    store.setState({
      marketplaceSearchResults: {
        query: 'nothing',
        results: [],
        totalCount: 0,
        page: 1,
        pageSize: 20,
        sourcesSummary: [{ sourceId: 'official', sourceLabel: 'Official', status: 'success' as const, resultCount: 0 }],
      },
    });

    render(<MarketplaceBrowser />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(screen.getByText(/no results/i)).toBeInTheDocument();
    });
  });
});
