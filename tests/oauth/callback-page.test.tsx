import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';

const mockUseSearchParams = vi.fn(() => new URLSearchParams());

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => '/oauth/callback',
  useSearchParams: () => mockUseSearchParams(),
}));

import OAuthCallbackPage from '@/app/oauth/callback/[[...slug]]/page';

describe('OAuthCallbackPage', () => {
  const originalOpener = window.opener;
  const originalClose = window.close;

  afterEach(() => {
    mockUseSearchParams.mockReset();
    Object.defineProperty(window, 'opener', {
      value: originalOpener,
      writable: true,
      configurable: true,
    });
    window.close = originalClose;
  });

  function setOpener(postMessage: ReturnType<typeof vi.fn> | null) {
    Object.defineProperty(window, 'opener', {
      value: postMessage ? { postMessage } : null,
      writable: true,
      configurable: true,
    });
  }

  it('posts oauth_callback with code and state to window.opener on success', async () => {
    const postMessage = vi.fn();
    setOpener(postMessage);
    mockUseSearchParams.mockReturnValue(new URLSearchParams('code=abc123&state=xyz789'));

    render(<OAuthCallbackPage />);

    await waitFor(() => {
      expect(screen.getByText(/authorization complete/i)).toBeInTheDocument();
    });
    expect(postMessage).toHaveBeenCalledWith(
      { type: 'oauth_callback', state: 'xyz789', code: 'abc123' },
      window.location.origin,
    );
  });

  it('posts error to opener when error param is present', async () => {
    const postMessage = vi.fn();
    setOpener(postMessage);
    mockUseSearchParams.mockReturnValue(
      new URLSearchParams('error=access_denied&state=xyz789&error_description=User%20denied'),
    );

    render(<OAuthCallbackPage />);

    await waitFor(() => {
      expect(screen.getByText(/authorization failed/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/user denied/i)).toBeInTheDocument();
    expect(postMessage).toHaveBeenCalledWith(
      { type: 'oauth_callback', state: 'xyz789', error: 'access_denied', errorDescription: 'User denied' },
      window.location.origin,
    );
  });

  it('shows Invalid Access when window.opener is null', async () => {
    setOpener(null);
    mockUseSearchParams.mockReturnValue(new URLSearchParams('code=abc&state=xyz'));

    render(<OAuthCallbackPage />);

    await waitFor(() => {
      expect(screen.getByText(/invalid access/i)).toBeInTheDocument();
    });
  });

  it('shows error when code or state params are missing', async () => {
    const postMessage = vi.fn();
    setOpener(postMessage);
    mockUseSearchParams.mockReturnValue(new URLSearchParams(''));

    render(<OAuthCallbackPage />);

    await waitFor(() => {
      expect(screen.getByText(/missing authorization code or state/i)).toBeInTheDocument();
    });
  });

  it('calls window.close() after 1 second delay on success', async () => {
    vi.useFakeTimers();
    const postMessage = vi.fn();
    setOpener(postMessage);
    mockUseSearchParams.mockReturnValue(new URLSearchParams('code=abc&state=xyz'));
    const closeSpy = vi.fn();
    window.close = closeSpy;

    await act(async () => {
      render(<OAuthCallbackPage />);
      // Flush microtasks so Suspense resolves and useEffect fires
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText(/authorization complete/i)).toBeInTheDocument();
    expect(closeSpy).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(closeSpy).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('includes iss parameter in postMessage when present', async () => {
    const postMessage = vi.fn();
    setOpener(postMessage);
    mockUseSearchParams.mockReturnValue(
      new URLSearchParams('code=abc123&state=xyz789&iss=https%3A%2F%2Faccounts.google.com'),
    );

    render(<OAuthCallbackPage />);

    await waitFor(() => {
      expect(screen.getByText(/authorization complete/i)).toBeInTheDocument();
    });
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'oauth_callback',
        state: 'xyz789',
        code: 'abc123',
        iss: 'https://accounts.google.com',
      }),
      window.location.origin,
    );
  });

  it('shows completing-authorization UI in same-window mode when session exists', async () => {
    setOpener(null);
    const entries: Array<[string, Record<string, unknown>]> = [
      ['xyz789', { state: 'xyz789', providerId: 'google', createdAt: new Date().toISOString() }],
    ];
    sessionStorage.setItem('osloop_oauth_pending_flows', JSON.stringify(entries));

    mockUseSearchParams.mockReturnValue(new URLSearchParams('code=abc&state=xyz789'));

    render(<OAuthCallbackPage />);

    await waitFor(() => {
      expect(screen.getByText(/completing authorization/i)).toBeInTheDocument();
    });

    sessionStorage.clear();
  });

  it('dispatches CustomEvent in same-window mode', async () => {
    setOpener(null);
    const entries: Array<[string, Record<string, unknown>]> = [
      ['xyz789', { state: 'xyz789', providerId: 'google', createdAt: new Date().toISOString() }],
    ];
    sessionStorage.setItem('osloop_oauth_pending_flows', JSON.stringify(entries));

    const eventSpy = vi.fn();
    window.addEventListener('oauth-callback-received', eventSpy);

    mockUseSearchParams.mockReturnValue(new URLSearchParams('code=abc&state=xyz789'));

    render(<OAuthCallbackPage />);

    await waitFor(() => {
      expect(eventSpy).toHaveBeenCalledOnce();
    });

    const detail = eventSpy.mock.calls[0][0].detail;
    expect(detail.type).toBe('oauth_callback');
    expect(detail.state).toBe('xyz789');
    expect(detail.code).toBe('abc');

    window.removeEventListener('oauth-callback-received', eventSpy);
    sessionStorage.clear();
  });

  it('does not auto-close when there is no opener', async () => {
    vi.useFakeTimers();
    setOpener(null);
    mockUseSearchParams.mockReturnValue(new URLSearchParams('code=abc&state=xyz'));
    const closeSpy = vi.fn();
    window.close = closeSpy;

    await act(async () => {
      render(<OAuthCallbackPage />);
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText(/invalid access/i)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(closeSpy).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
