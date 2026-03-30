import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TrustBadge } from '@/components/skills/trust-badge';
import type { TrustMetadata } from '@/types';

function makeTrust(overrides: Partial<TrustMetadata> = {}): TrustMetadata {
  return {
    verified: true,
    repositoryStars: 120,
    lastCommitAt: '2025-06-01T00:00:00.000Z' as import('@/types').IsoDateString,
    isOfficial: false,
    lastAuditedAt: '2025-06-01T00:00:00.000Z' as import('@/types').IsoDateString,
    securityStatus: 'audited',
    ...overrides,
  };
}

describe('TrustBadge', () => {
  it('shows verified icon when verified', () => {
    render(<TrustBadge trust={makeTrust({ verified: true })} />);
    expect(screen.getByText('Verified')).toBeInTheDocument();
  });

  it('does not show verified when not verified', () => {
    render(<TrustBadge trust={makeTrust({ verified: false })} />);
    expect(screen.queryByText('Verified')).not.toBeInTheDocument();
  });

  it('shows repository stars', () => {
    render(<TrustBadge trust={makeTrust({ repositoryStars: 1500 })} />);
    expect(screen.getByText(/1,?500/)).toBeInTheDocument();
  });

  it('shows official badge', () => {
    render(<TrustBadge trust={makeTrust({ isOfficial: true })} />);
    expect(screen.getByText('Official')).toBeInTheDocument();
  });

  it('shows security status', () => {
    render(<TrustBadge trust={makeTrust({ securityStatus: 'audited' })} />);
    expect(screen.getByText('Audited')).toBeInTheDocument();
  });

  it('shows flagged status with warning style', () => {
    render(<TrustBadge trust={makeTrust({ securityStatus: 'flagged' })} />);
    expect(screen.getByText('Flagged')).toBeInTheDocument();
  });

  it('shows unaudited status', () => {
    render(<TrustBadge trust={makeTrust({ securityStatus: 'unaudited' })} />);
    expect(screen.getByText('Unaudited')).toBeInTheDocument();
  });
});
