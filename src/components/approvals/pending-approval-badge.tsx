'use client';

interface PendingApprovalBadgeProps {
  count: number;
}

export function PendingApprovalBadge({ count }: PendingApprovalBadgeProps) {
  if (count === 0) return null;
  return (
    <span
      className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-medium text-white"
      data-testid="pending-badge"
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
