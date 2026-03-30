import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { InstalledList } from '@/components/skills/installed-list';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { createTestSkillStoreDeps, makeSkillPackage } from './skill-store-test-helpers';
import type { StoreApi } from 'zustand/vanilla';
import type { SkillStoreState } from '@/stores/skill-store';
import type { TrustMetadata, IsoDateString } from '@/types';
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

describe('InstalledList', () => {
  it('renders empty state when no installed packages', () => {
    render(<InstalledList />, { wrapper: Wrapper });
    expect(screen.getByText(/no installed skills/i)).toBeInTheDocument();
  });

  it('renders installed packages', async () => {
    const pkg = makeSkillPackage({
      name: 'marketplace-pkg',
      sourceType: 'marketplace',
      lifecycleState: 'installed',
    });
    await deps.packageRepo.put(pkg);
    await store.getState().loadPackages();

    render(<InstalledList />, { wrapper: Wrapper });
    expect(screen.getByText('marketplace-pkg')).toBeInTheDocument();
    expect(screen.getByText('Installed')).toBeInTheDocument();
  });

  it('shows trust metadata when available', async () => {
    const trust: TrustMetadata = {
      verified: true,
      repositoryStars: 500,
      lastCommitAt: '2025-06-01T00:00:00.000Z' as IsoDateString,
      isOfficial: false,
      lastAuditedAt: '2025-06-01T00:00:00.000Z' as IsoDateString,
      securityStatus: 'audited',
    };
    const pkg = makeSkillPackage({
      name: 'trusted-pkg',
      lifecycleState: 'installed',
      trustMetadata: trust,
    });
    await deps.packageRepo.put(pkg);
    await store.getState().loadPackages();

    render(<InstalledList />, { wrapper: Wrapper });
    expect(screen.getByText('Verified')).toBeInTheDocument();
  });

  it('shows update available indicator', async () => {
    const pkg = makeSkillPackage({
      name: 'outdated-pkg',
      lifecycleState: 'update_available',
    });
    await deps.packageRepo.put(pkg);
    await store.getState().loadPackages();

    render(<InstalledList />, { wrapper: Wrapper });
    expect(screen.getByText('Update Available')).toBeInTheDocument();
  });
});
