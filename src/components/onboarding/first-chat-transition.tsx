'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/stores/onboarding-store-context';
import { useChatStore } from '@/stores/chat-store-context';
import { Button } from '@/components/ui/button';

const TRANSITION_MESSAGES: Record<string, string> = {
  en: 'Opening your first conversation...',
  es: 'Abriendo tu primera conversación...',
  fr: 'Ouverture de votre première conversation...',
  de: 'Erste Unterhaltung wird geöffnet...',
  pt: 'Abrindo sua primeira conversa...',
  ja: '最初の会話を開いています...',
  zh: '正在打开你的第一次对话...',
  ko: '첫 번째 대화를 여는 중...',
};

const ASCII_READY = `  ┌───────┐
 ╱│ ◠   ◠ │╲
  │   ◡   │
  └───┬───┘
    ╱   ╲`;

export function FirstChatTransition() {
  const router = useRouter();
  const startFirstChat = useOnboardingStore((s) => s.startFirstChat);
  const language = useOnboardingStore((s) => s.detectedLanguage);
  const switchChat = useChatStore((s) => s.switchChat);
  const started = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    try {
      setError(null);
      const sessionId = await startFirstChat();
      if (sessionId && switchChat) {
        await switchChat(sessionId);
        router.push(`/chat/${sessionId}`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create first conversation';
      setError(message);
    }
  }, [startFirstChat, switchChat, router]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
  }, [run]);

  const handleRetry = () => {
    started.current = false;
    setError(null);
    run();
  };

  const transitionMessage = TRANSITION_MESSAGES[language] ?? TRANSITION_MESSAGES.en;

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-background to-accent/10 p-4 sm:p-8">
      <div className="text-center space-y-6 motion-safe:animate-[fade-in_500ms_ease-out]">
        {!error && (
          <>
            <div className="flex justify-center">
              <pre
                className="inline-block text-left font-mono text-primary text-sm leading-tight opacity-60"
                aria-hidden="true"
              >
                {ASCII_READY}
              </pre>
            </div>
            <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </>
        )}

        {error ? (
          <div className="space-y-3" data-testid="first-chat-error" role="alert">
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
              {error}
            </div>
            <Button
              variant="outline"
              onClick={handleRetry}
              className="w-full"
              data-testid="retry-first-chat-button"
            >
              Try Again
            </Button>
          </div>
        ) : (
          <p className="text-lg text-muted-foreground" data-testid="transition-message">
            {transitionMessage}
          </p>
        )}
      </div>
    </div>
  );
}
