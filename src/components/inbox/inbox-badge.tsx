'use client';

export function InboxBadge({ count }: { count: number }) {
  if (count <= 0) return null;

  return (
    <span
      data-testid="inbox-badge"
      className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-medium text-destructive-foreground"
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
