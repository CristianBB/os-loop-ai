'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

const SESSION_STORAGE_KEY = 'osloop_oauth_pending_flows';

function hasPendingFlowSession(state: string | null): boolean {
  if (!state) return false;
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return false;
    const entries = JSON.parse(raw) as Array<[string, unknown]>;
    return entries.some(([s]) => s === state);
  } catch {
    return false;
  }
}

function OAuthCallbackContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<'posting' | 'success' | 'error' | 'no-opener' | 'same-window'>('posting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const sentRef = useRef(false);

  useEffect(() => {
    // Guard against React StrictMode double-fire which would send the
    // authorization code twice and cause an invalid_grant error.
    if (sentRef.current) return;
    sentRef.current = true;

    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');
    const errorDescription = searchParams.get('error_description');
    const iss = searchParams.get('iss');
    const sessionState = searchParams.get('session_state');

    if (window.opener) {
      // Popup mode: send result to opener via postMessage
      if (error) {
        const message: Record<string, unknown> = {
          type: 'oauth_callback',
          state,
          error,
          errorDescription: errorDescription ?? undefined,
          ...(iss ? { iss } : {}),
        };
        window.opener.postMessage(message, window.location.origin);
        setStatus('error');
        setErrorMessage(errorDescription ?? error);
      } else if (code && state) {
        const message: Record<string, unknown> = {
          type: 'oauth_callback',
          state,
          code,
          ...(iss ? { iss } : {}),
          ...(sessionState ? { sessionState } : {}),
        };
        window.opener.postMessage(message, window.location.origin);
        setStatus('success');
      } else {
        setStatus('error');
        setErrorMessage('Missing authorization code or state parameter.');
      }

      // Close the popup after a short delay so the message can be received
      const timer = setTimeout(() => {
        window.close();
      }, 1000);

      return () => clearTimeout(timer);
    }

    // Same-window redirect mode: dispatch CustomEvent for the flow session store
    if (state && hasPendingFlowSession(state)) {
      const detail: Record<string, unknown> = {
        type: 'oauth_callback',
        state,
        ...(code ? { code } : {}),
        ...(error ? { error } : {}),
        ...(errorDescription ? { errorDescription } : {}),
        ...(iss ? { iss } : {}),
        ...(sessionState ? { sessionState } : {}),
      };
      window.dispatchEvent(new CustomEvent('oauth-callback-received', { detail }));
      setStatus('same-window');
      return;
    }

    // No opener and no pending session — invalid access
    setStatus('no-opener');
  }, [searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 text-center shadow-sm">
        {status === 'posting' && (
          <p className="text-sm text-muted-foreground">Processing authorization...</p>
        )}
        {status === 'success' && (
          <>
            <h2 className="mb-2 text-lg font-semibold text-foreground">Authorization Complete</h2>
            <p className="text-sm text-muted-foreground">
              This window will close shortly. You can close it manually if it doesn&apos;t.
            </p>
          </>
        )}
        {status === 'same-window' && (
          <>
            <h2 className="mb-2 text-lg font-semibold text-foreground">Completing Authorization</h2>
            <p className="text-sm text-muted-foreground">
              Please wait while the authorization is being completed...
            </p>
          </>
        )}
        {status === 'error' && (
          <>
            <h2 className="mb-2 text-lg font-semibold text-destructive">Authorization Failed</h2>
            <p className="text-sm text-muted-foreground">
              {errorMessage ?? 'An unknown error occurred during authorization.'}
            </p>
          </>
        )}
        {status === 'no-opener' && (
          <>
            <h2 className="mb-2 text-lg font-semibold text-foreground">Invalid Access</h2>
            <p className="text-sm text-muted-foreground">
              This page should be opened as part of an OAuth authorization flow.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function OAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      }
    >
      <OAuthCallbackContent />
    </Suspense>
  );
}
