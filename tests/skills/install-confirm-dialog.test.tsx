import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { InstallConfirmDialog } from '@/components/skills/install-confirm-dialog';
import { makeRepositorySkillRef } from './skill-store-test-helpers';
import type { MarketplaceInstallPlan, MarketplaceTrustReport } from '@/types';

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

describe('InstallConfirmDialog', () => {
  it('shows source repository label', () => {
    const plan = makeInstallPlan({
      skillRef: makeRepositorySkillRef({ sourceRepositoryLabel: 'Official OS Loop AI' }),
    });

    render(
      <InstallConfirmDialog
        open={true}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        plan={plan}
      />,
    );

    expect(screen.getByText(/Official OS Loop AI/)).toBeInTheDocument();
  });

  it('shows TrustBadge when trust report has verified true', () => {
    const plan = makeInstallPlan({
      trustReport: makeTrustReport({ verified: true, repositoryStars: 250 }),
    });

    render(
      <InstallConfirmDialog
        open={true}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        plan={plan}
      />,
    );

    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('250')).toBeInTheDocument();
  });

  it('does not render when open is false', () => {
    const plan = makeInstallPlan();

    render(
      <InstallConfirmDialog
        open={false}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        plan={plan}
      />,
    );

    expect(screen.queryByText(/install/i)).not.toBeInTheDocument();
  });
});
