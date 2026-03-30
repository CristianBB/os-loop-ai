'use client';

import { cn } from '@/lib/ui/cn';

export interface ScrollToBottomButtonProps {
  visible: boolean;
  onClick: () => void;
  className?: string;
}

export function ScrollToBottomButton({ visible, onClick, className }: ScrollToBottomButtonProps) {
  if (!visible) return null;

  return (
    <button
      type="button"
      aria-label="Scroll to bottom"
      onClick={onClick}
      className={cn(
        'absolute bottom-4 right-4 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background shadow-md transition-opacity hover:bg-accent',
        className,
      )}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>
  );
}
