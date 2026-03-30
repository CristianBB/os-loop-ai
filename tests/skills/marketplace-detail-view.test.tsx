import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SkillDetailPanel } from '@/components/skills/skill-detail-panel';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import { createTestSkillStoreDeps, makeRepositorySkillRef } from './skill-store-test-helpers';
import type { StoreApi } from 'zustand/vanilla';
import type { SkillStoreState } from '@/stores/skill-store';
import type { MarketplaceInstallPlan, MarketplaceTrustReport } from '@/types';
import React from 'react';

let deps: SkillStoreDeps;
let store: StoreApi<SkillStoreState>;

function Wrapper({ children }: { children: React.ReactNode }) {
  return <SkillStoreContext.Provider value={store}>{children}</SkillStoreContext.Provider>;
}

function makeTrustReport(overrides: Partial<MarketplaceTrustReport> = {}): MarketplaceTrustReport {
  return {
    skillId: 'skill-1',
    verified: false,
    lastAuditedAt: null,
    securityStatus: 'unaudited',
    repositoryStars: null,
    lastCommitAt: null,
    isOfficial: false,
    ...overrides,
  };
}

function makeInstallPlan(overrides: Partial<MarketplaceInstallPlan> = {}): MarketplaceInstallPlan {
  return {
    sourceRepositoryId: 'official',
    skillRef: makeRepositorySkillRef(),
    compatibilityReport: { skillId: 'test-skill', status: 'compatible', warnings: [], blockers: [] },
    trustReport: makeTrustReport(),
    requiredBindings: [],
    requiredPermissions: [],
    requiresConfiguration: false,
    estimatedSize: null,
    ...overrides,
  };
}

beforeEach(() => {
  deps = createTestSkillStoreDeps();
  store = createSkillStore(deps);
});

describe('MarketplaceDetailView', () => {
  it('shows source repository label and URL', () => {
    const ref = makeRepositorySkillRef({
      sourceRepositoryLabel: 'Official OS Loop AI',
      sourceRepositoryUrl: 'https://github.com/CristianBB/os-loop-skills',
    });
    const plan = makeInstallPlan({ skillRef: ref });

    store.setState({
      detailMode: 'marketplace',
      selectedMarketplaceSkillRef: ref,
      marketplaceInstallPlan: plan,
    });

    render(<SkillDetailPanel />, { wrapper: Wrapper });

    expect(screen.getByText(/Official OS Loop AI/)).toBeInTheDocument();
    expect(screen.getByText('https://github.com/CristianBB/os-loop-skills')).toBeInTheDocument();
  });

  it('shows TrustBadge when trust report has verified true', () => {
    const ref = makeRepositorySkillRef();
    const plan = makeInstallPlan({
      skillRef: ref,
      trustReport: makeTrustReport({ verified: true, repositoryStars: 500 }),
    });

    store.setState({
      detailMode: 'marketplace',
      selectedMarketplaceSkillRef: ref,
      marketplaceInstallPlan: plan,
    });

    render(<SkillDetailPanel />, { wrapper: Wrapper });

    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('500')).toBeInTheDocument();
  });

  it('shows official badge when isOfficial in trust report', () => {
    const ref = makeRepositorySkillRef();
    const plan = makeInstallPlan({
      skillRef: ref,
      trustReport: makeTrustReport({ isOfficial: true }),
    });

    store.setState({
      detailMode: 'marketplace',
      selectedMarketplaceSkillRef: ref,
      marketplaceInstallPlan: plan,
    });

    render(<SkillDetailPanel />, { wrapper: Wrapper });

    expect(screen.getByText('Official')).toBeInTheDocument();
  });

  it('shows Fork to Local button', () => {
    const ref = makeRepositorySkillRef();
    const plan = makeInstallPlan({ skillRef: ref });

    store.setState({
      detailMode: 'marketplace',
      selectedMarketplaceSkillRef: ref,
      marketplaceInstallPlan: plan,
    });

    render(<SkillDetailPanel />, { wrapper: Wrapper });

    expect(screen.getByRole('button', { name: /fork to local/i })).toBeInTheDocument();
  });
});
