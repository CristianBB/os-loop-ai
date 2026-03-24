'use client';

import { useEffect, useRef } from 'react';
import type { ConversationMessage } from '@/types';
import { cn } from '@/lib/ui/cn';
import { MessageBubble, StreamingBubble, TypingIndicator } from './message-bubble';

export interface MessageListProps {
  messages: ConversationMessage[];
  pendingText: string;
  isStreaming: boolean;
  className?: string;
}

export function MessageList({ messages, pendingText, isStreaming, className }: MessageListProps) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof endRef.current?.scrollIntoView === 'function') {
      endRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, pendingText]);

  return (
    <div
      role="log"
      aria-label="Message history"
      className={cn('min-h-0 flex-1 space-y-4 overflow-y-auto p-4', className)}
    >
      {messages.map((msg) => (
        <MessageBubble key={msg.id} message={msg} />
      ))}
      {isStreaming && !pendingText && <TypingIndicator />}
      {isStreaming && pendingText && <StreamingBubble text={pendingText} />}
      <div ref={endRef} />
    </div>
  );
}
