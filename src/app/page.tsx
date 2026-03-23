'use client';

import { OnboardingGuard } from '@/components/onboarding/onboarding-guard';
import { AppShell } from '@/components/layout/app-shell';

export default function Home() {
  return (
    <OnboardingGuard>
      <AppShell />
    </OnboardingGuard>
  );
}
