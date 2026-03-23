import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WelcomeScreen } from '@/components/onboarding/welcome-screen';
import {
  OnboardingTestProviders,
  createTestOnboardingStore,
} from './onboarding-test-wrapper';

describe('WelcomeScreen', () => {
  it('displays the heading', () => {
    const store = createTestOnboardingStore({ detectedLanguage: 'en' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <WelcomeScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByText(/Welcome to OS Loop AI/i)).toBeInTheDocument();
  });

  it('displays the detected language badge', () => {
    const store = createTestOnboardingStore({ detectedLanguage: 'es' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <WelcomeScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByTestId('detected-language-badge')).toHaveTextContent('ES');
  });

  it('calls runBootstrap when Get Started is clicked', async () => {
    const user = userEvent.setup();
    const runBootstrap = vi.fn();
    const store = createTestOnboardingStore({ detectedLanguage: 'en', runBootstrap });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <WelcomeScreen />
      </OnboardingTestProviders>,
    );

    await user.click(screen.getByTestId('onboarding-start-button'));
    expect(runBootstrap).toHaveBeenCalled();
  });

  it('displays localized content for Spanish', () => {
    const store = createTestOnboardingStore({ detectedLanguage: 'es' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <WelcomeScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByText(/Bienvenido a OS Loop AI/i)).toBeInTheDocument();
    expect(screen.getByText(/Inicializar espacio/i)).toBeInTheDocument();
  });

  it('displays no sign-up needed note', () => {
    const store = createTestOnboardingStore({ detectedLanguage: 'en' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <WelcomeScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByText(/no sign-up needed/i)).toBeInTheDocument();
  });

  it('renders privacy feature badges', () => {
    const store = createTestOnboardingStore({ detectedLanguage: 'en' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <WelcomeScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByTestId('privacy-badges')).toBeInTheDocument();
  });

  it('renders product subtitle', () => {
    const store = createTestOnboardingStore({ detectedLanguage: 'en' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <WelcomeScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByText(/local-first AI workspace/i)).toBeInTheDocument();
  });
});
