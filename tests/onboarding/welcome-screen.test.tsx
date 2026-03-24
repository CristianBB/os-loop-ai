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

  it('displays a language selector with the detected language selected', () => {
    const store = createTestOnboardingStore({ detectedLanguage: 'es' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <WelcomeScreen />
      </OnboardingTestProviders>,
    );

    const select = screen.getByTestId('detected-language-badge') as HTMLSelectElement;
    expect(select.tagName).toBe('SELECT');
    expect(select.value).toBe('es');
  });

  it('shows all 8 supported languages in the selector', () => {
    const store = createTestOnboardingStore({ detectedLanguage: 'en' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <WelcomeScreen />
      </OnboardingTestProviders>,
    );

    const select = screen.getByTestId('detected-language-badge') as HTMLSelectElement;
    const options = Array.from(select.options).map((o) => o.value);
    expect(options).toEqual(['en', 'es', 'fr', 'de', 'pt', 'ja', 'zh', 'ko']);
  });

  it('selecting a different language updates the welcome screen text', async () => {
    const user = userEvent.setup();
    const setDetectedLanguage = vi.fn((lang: string) => {
      store.setState({ detectedLanguage: lang });
    });
    const store = createTestOnboardingStore({ detectedLanguage: 'en', setDetectedLanguage });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <WelcomeScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByText(/Welcome to OS Loop AI/i)).toBeInTheDocument();

    const select = screen.getByTestId('detected-language-badge');
    await user.selectOptions(select, 'es');

    expect(setDetectedLanguage).toHaveBeenCalledWith('es');
    expect(screen.getByText(/Bienvenido a OS Loop AI/i)).toBeInTheDocument();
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
