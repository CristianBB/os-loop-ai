'use client';

import { cn } from '@/lib/ui/cn';
import type { TrustMetadata, SecurityStatus } from '@/types';

const SECURITY_LABELS: Record<SecurityStatus, { label: string; className: string }> = {
  audited: { label: 'Audited', className: 'text-green-700' },
  unaudited: { label: 'Unaudited', className: 'text-gray-500' },
  flagged: { label: 'Flagged', className: 'text-red-700' },
};

export function TrustBadge({
  trust,
  className,
}: {
  trust: TrustMetadata;
  className?: string;
}) {
  const securityConfig = SECURITY_LABELS[trust.securityStatus];

  return (
    <div className={cn('flex flex-wrap items-center gap-3 text-xs', className)}>
      {trust.verified && (
        <span className="inline-flex items-center gap-1 text-green-700 font-medium">
          <CheckIcon className="h-3.5 w-3.5" />
          Verified
        </span>
      )}
      {trust.isOfficial && (
        <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
          Official
        </span>
      )}
      {trust.repositoryStars != null && (
        <span className="inline-flex items-center gap-1">
          <StarIcon className="h-3.5 w-3.5 text-yellow-500" />
          <span className="font-medium">{trust.repositoryStars.toLocaleString()}</span>
        </span>
      )}
      <span className={securityConfig.className}>{securityConfig.label}</span>
    </div>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function StarIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  );
}
