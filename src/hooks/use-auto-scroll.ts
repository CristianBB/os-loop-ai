'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseAutoScrollOptions {
  deps: unknown[];
  threshold?: number;
}

export interface UseAutoScrollReturn {
  containerRef: React.RefObject<HTMLDivElement | null>;
  endRef: React.RefObject<HTMLDivElement | null>;
  isAtBottom: boolean;
  scrollToBottom: () => void;
  resetAutoScroll: () => void;
  handleScroll: () => void;
}

const DEFAULT_THRESHOLD = 50;

export function useAutoScroll({ deps, threshold = DEFAULT_THRESHOLD }: UseAutoScrollOptions): UseAutoScrollReturn {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const isAutoScrollEnabled = useRef(true);
  const [isAtBottom, setIsAtBottom] = useState(true);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom < threshold;
    isAutoScrollEnabled.current = atBottom;
    setIsAtBottom(atBottom);
  }, [threshold]);

  const scrollToBottom = useCallback(() => {
    isAutoScrollEnabled.current = true;
    setIsAtBottom(true);
    if (typeof endRef.current?.scrollIntoView === 'function') {
      endRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  const resetAutoScroll = useCallback(() => {
    isAutoScrollEnabled.current = true;
    setIsAtBottom(true);
    if (typeof endRef.current?.scrollIntoView === 'function') {
      endRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    if (isAutoScrollEnabled.current && typeof endRef.current?.scrollIntoView === 'function') {
      endRef.current.scrollIntoView({ behavior: 'smooth' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { containerRef, endRef, isAtBottom, scrollToBottom, resetAutoScroll, handleScroll };
}
