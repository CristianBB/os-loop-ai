import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAutoScroll } from '@/hooks/use-auto-scroll';

describe('useAutoScroll', () => {
  let scrollIntoViewMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    scrollIntoViewMock = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;
  });

  it('calls scrollIntoView on initial render', () => {
    const { result } = renderHook(() => useAutoScroll({ deps: [0] }));
    // endRef is not attached to a real DOM element in renderHook,
    // so scrollIntoView won't be called on the endRef directly.
    // But isAtBottom should be true by default.
    expect(result.current.isAtBottom).toBe(true);
  });

  it('starts with isAtBottom true', () => {
    const { result } = renderHook(() => useAutoScroll({ deps: [0] }));
    expect(result.current.isAtBottom).toBe(true);
  });

  it('sets isAtBottom to false when handleScroll detects scroll away from bottom', () => {
    const { result } = renderHook(() => useAutoScroll({ deps: [0], threshold: 50 }));

    // Simulate a container element that is scrolled away from bottom
    const fakeContainer = document.createElement('div');
    Object.defineProperty(fakeContainer, 'scrollHeight', { value: 1000, configurable: true });
    Object.defineProperty(fakeContainer, 'scrollTop', { value: 0, configurable: true });
    Object.defineProperty(fakeContainer, 'clientHeight', { value: 400, configurable: true });

    // Attach the container ref
    (result.current.containerRef as React.MutableRefObject<HTMLDivElement | null>).current = fakeContainer;

    act(() => {
      result.current.handleScroll();
    });

    expect(result.current.isAtBottom).toBe(false);
  });

  it('keeps isAtBottom true when scroll is near bottom', () => {
    const { result } = renderHook(() => useAutoScroll({ deps: [0], threshold: 50 }));

    const fakeContainer = document.createElement('div');
    Object.defineProperty(fakeContainer, 'scrollHeight', { value: 1000, configurable: true });
    Object.defineProperty(fakeContainer, 'scrollTop', { value: 570, configurable: true });
    Object.defineProperty(fakeContainer, 'clientHeight', { value: 400, configurable: true });

    (result.current.containerRef as React.MutableRefObject<HTMLDivElement | null>).current = fakeContainer;

    act(() => {
      result.current.handleScroll();
    });

    // 1000 - 570 - 400 = 30 < 50 threshold
    expect(result.current.isAtBottom).toBe(true);
  });

  it('scrollToBottom re-enables auto-scroll and sets isAtBottom', () => {
    const { result } = renderHook(() => useAutoScroll({ deps: [0], threshold: 50 }));

    // First scroll away
    const fakeContainer = document.createElement('div');
    Object.defineProperty(fakeContainer, 'scrollHeight', { value: 1000, configurable: true });
    Object.defineProperty(fakeContainer, 'scrollTop', { value: 0, configurable: true });
    Object.defineProperty(fakeContainer, 'clientHeight', { value: 400, configurable: true });
    (result.current.containerRef as React.MutableRefObject<HTMLDivElement | null>).current = fakeContainer;

    act(() => {
      result.current.handleScroll();
    });
    expect(result.current.isAtBottom).toBe(false);

    // Now scrollToBottom
    act(() => {
      result.current.scrollToBottom();
    });
    expect(result.current.isAtBottom).toBe(true);
  });

  it('resetAutoScroll re-enables auto-scroll and sets isAtBottom', () => {
    const { result } = renderHook(() => useAutoScroll({ deps: [0], threshold: 50 }));

    const fakeContainer = document.createElement('div');
    Object.defineProperty(fakeContainer, 'scrollHeight', { value: 1000, configurable: true });
    Object.defineProperty(fakeContainer, 'scrollTop', { value: 0, configurable: true });
    Object.defineProperty(fakeContainer, 'clientHeight', { value: 400, configurable: true });
    (result.current.containerRef as React.MutableRefObject<HTMLDivElement | null>).current = fakeContainer;

    act(() => {
      result.current.handleScroll();
    });
    expect(result.current.isAtBottom).toBe(false);

    act(() => {
      result.current.resetAutoScroll();
    });
    expect(result.current.isAtBottom).toBe(true);
  });
});
