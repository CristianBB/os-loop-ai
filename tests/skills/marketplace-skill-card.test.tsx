import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MarketplaceSkillCard } from '@/components/skills/marketplace-skill-card';
import { makeRepositorySkillRef } from './skill-store-test-helpers';

describe('MarketplaceSkillCard', () => {
  it('shows source repository label as provenance', () => {
    const skill = makeRepositorySkillRef({
      title: 'Test Skill',
      sourceRepositoryLabel: 'Official OS Loop AI',
    });

    render(<MarketplaceSkillCard skill={skill} />);

    expect(screen.getByText(/from Official OS Loop AI/)).toBeInTheDocument();
  });

  it('shows publisher name', () => {
    const skill = makeRepositorySkillRef({
      title: 'My Skill',
      publisher: { name: 'test-publisher' },
    });

    render(<MarketplaceSkillCard skill={skill} />);

    expect(screen.getByText(/by test-publisher/)).toBeInTheDocument();
  });

  it('shows official badge when trust.isOfficial is true', () => {
    const skill = makeRepositorySkillRef({
      title: 'Official Skill',
      trust: { isOfficial: true, securityStatus: 'audited', repositoryStars: 100, lastCommitAt: null },
    });

    render(<MarketplaceSkillCard skill={skill} />);

    expect(screen.getByText('Official')).toBeInTheDocument();
  });
});
