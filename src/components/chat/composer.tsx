'use client';

import { useState, useCallback, useRef, type FormEvent, type KeyboardEvent } from 'react';
import { cn } from '@/lib/ui/cn';
import { Button } from '@/components/ui/button';
import { useChatStore } from '@/stores/chat-store-context';

export function Composer({ className, onSend }: { className?: string; onSend?: () => void }) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const cancelActiveRun = useChatStore((s) => s.cancelActiveRun);
  const runStatus = useChatStore((s) => s.runStatus);
  const activeSessionId = useChatStore((s) => s.activeSessionId);

  const isRunning = runStatus === 'running';
  const isInputDisabled = !activeSessionId;
  const isSendDisabled = isRunning || !activeSessionId;

  const handleSubmit = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault();
      const trimmed = text.trim();
      if (!trimmed || isSendDisabled) return;
      sendMessage(trimmed);
      setText('');
      onSend?.();
    },
    [text, isSendDisabled, sendMessage, onSend],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit],
  );

  return (
    <form
      className={cn('flex items-end gap-2 border-t border-border p-4', className)}
      onSubmit={handleSubmit}
    >
      <textarea
        ref={textareaRef}
        aria-label="Message input"
        className="flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        placeholder="Type a message..."
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={isInputDisabled}
      />
      {isRunning ? (
        <Button
          type="button"
          size="icon"
          variant="destructive"
          aria-label="Stop run"
          onClick={() => cancelActiveRun()}
        >
          <StopIcon className="h-4 w-4" />
        </Button>
      ) : (
        <Button
          type="submit"
          size="icon"
          aria-label="Send message"
          disabled={isSendDisabled || !text.trim()}
        >
          <SendIcon className="h-4 w-4" />
        </Button>
      )}
    </form>
  );
}

function SendIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" />
      <path d="m21.854 2.147-10.94 10.939" />
    </svg>
  );
}

function StopIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <rect x="6" y="6" width="12" height="12" rx="1" />
    </svg>
  );
}
