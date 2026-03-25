'use client';

import { useEffect, useRef, useState } from 'react';
import { useOnboardingStore } from '@/stores/onboarding-store-context';
import { Loading } from '@/components/primitives/loading';
import { WelcomeScreen } from './welcome-screen';
import { BootstrapProgressScreen } from './bootstrap-progress-screen';
import { ProviderSetupScreen } from './provider-setup-screen';
import { FirstChatTransition } from './first-chat-transition';

export function OnboardingGuard({ children }: { children: React.ReactNode }) {
  const stage = useOnboardingStore((s) => s.stage);
  const loading = useOnboardingStore((s) => s.loading);
  const detect = useOnboardingStore((s) => s.detect);

  const sawInitializing = useRef(false);
  const [bootstrapAcknowledged, setBootstrapAcknowledged] = useState(false);

  useEffect(() => {
    detect();
  }, [detect]);

  if (stage === 'environment_initializing') {
    sawInitializing.current = true;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loading />
      </div>
    );
  }

  switch (stage) {
    case 'not_started':
      return <WelcomeScreen />;
    case 'environment_initializing':
      return <BootstrapProgressScreen />;
    case 'environment_ready':
      if (sawInitializing.current && !bootstrapAcknowledged) {
        return (
          <BootstrapProgressScreen
            completed
            onContinue={() => setBootstrapAcknowledged(true)}
          />
        );
      }
      return <ProviderSetupScreen />;
    case 'provider_configured':
      return <FirstChatTransition />;
    case 'onboarding_complete':
      return <>{children}</>;
    default:
      return <>{children}</>;
  }
}
