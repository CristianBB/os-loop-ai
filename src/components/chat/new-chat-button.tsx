'use client';

import { useRouter } from 'next/navigation';
import { cn } from '@/lib/ui/cn';
import { Button } from '@/components/ui/button';
import { useChatStore } from '@/stores/chat-store-context';

export function NewChatButton({ className }: { className?: string }) {
  const router = useRouter();
  const createChat = useChatStore((s) => s.createChat);

  async function handleNewChat() {
    const sessionId = await createChat();
    router.push(`/chat/${sessionId}`);
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className={cn('w-full justify-start gap-2', className)}
      onClick={() => void handleNewChat()}
      aria-label="New chat"
    >
      <PlusIcon className="h-4 w-4" />
      New Chat
    </Button>
  );
}

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </svg>
  );
}
