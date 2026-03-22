import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MarketplaceBrowser } from '@/components/skills/marketplace-browser';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { createTestSkillStoreDeps, makeMarketplaceSkillRef } from './skill-store-test-helpers';
import type { StoreApi } from 'zustand/vanilla';
import type { SkillStoreState } from '@/stores/skill-store';
import React from 'react';

let deps: SkillStoreDeps;
let store: StoreApi<SkillStoreState>;

function Wrapper({ children }: { children: React.ReactNode }) {
  return <SkillStoreContext.Provider value={store}>{children}</SkillStoreContext.Provider>;
}

beforeEach(() => {
  const ref = makeMarketplaceSkillRef({ name: 'search-result-skill' });
  deps = createTestSkillStoreDeps({
    remoteAdapterConfig: {
      searchResults: {
        query: 'test',
        results: [ref],
        totalCount: 1,
        page: 1,
        pageSize: 20,
      },
    },
  });
  store = createSkillStore(deps);
});

describe('MarketplaceBrowser', () => {
  it('renders search input', () => {
    render(<MarketplaceBrowser />, { wrapper: Wrapper });
    expect(screen.getByPlaceholderText(/search/i)).toBeInTheDocument();
  });

  it('searching populates results', async () => {
    render(<MarketplaceBrowser />, { wrapper: Wrapper });
    const user = userEvent.setup();

    await user.type(screen.getByPlaceholderText(/search/i), 'test');
    await user.click(screen.getByRole('button', { name: /search/i }));

    await waitFor(() => {
      expect(screen.getByText('search-result-skill')).toBeInTheDocument();
    });
  });

  it('empty results show empty state', async () => {
    deps = createTestSkillStoreDeps({
      remoteAdapterConfig: {
        searchResults: {
          query: 'nothing',
          results: [],
          totalCount: 0,
          page: 1,
          pageSize: 20,
        },
      },
    });
    store = createSkillStore(deps);

    render(<MarketplaceBrowser />, { wrapper: Wrapper });
    const user = userEvent.setup();

    await user.type(screen.getByPlaceholderText(/search/i), 'nothing');
    await user.click(screen.getByRole('button', { name: /search/i }));

    await waitFor(() => {
      expect(screen.getByText(/no results/i)).toBeInTheDocument();
    });
  });
});
