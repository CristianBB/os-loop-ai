'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

function OAuthCallbackContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<'posting' | 'success' | 'error' | 'no-opener'>('posting');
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

    if (!window.opener) {
      setStatus('no-opener');
      return;
    }

    if (error) {
      const message: Record<string, unknown> = {
        type: 'oauth_callback',
        state,
        error,
        errorDescription: errorDescription ?? undefined,
      };
      window.opener.postMessage(message, window.location.origin);
      setStatus('error');
      setErrorMessage(errorDescription ?? error);
    } else if (code && state) {
      const message: Record<string, unknown> = {
        type: 'oauth_callback',
        state,
        code,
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
