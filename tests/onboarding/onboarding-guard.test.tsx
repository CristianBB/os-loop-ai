import { describe, it, expect, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OnboardingGuard } from '@/components/onboarding/onboarding-guard';
import {
  OnboardingTestProviders,
  createTestOnboardingStore,
} from './onboarding-test-wrapper';

describe('OnboardingGuard', () => {
  it('renders WelcomeScreen when stage is not_started', () => {
    const store = createTestOnboardingStore({ stage: 'not_started' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <OnboardingGuard>
          <div data-testid="app-content">App</div>
        </OnboardingGuard>
      </OnboardingTestProviders>,
    );

    expect(screen.getByText(/Welcome to OS Loop AI/i)).toBeInTheDocument();
    expect(screen.queryByTestId('app-content')).not.toBeInTheDocument();
  });

  it('renders BootstrapProgressScreen when stage is environment_initializing', () => {
    const store = createTestOnboardingStore({
      stage: 'environment_initializing',
      bootstrapProgress: { step: 2, total: 11, label: 'Loading personality model' },
    });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <OnboardingGuard>
          <div data-testid="app-content">App</div>
        </OnboardingGuard>
      </OnboardingTestProviders>,
    );

    expect(screen.getByText(/Bringing your agent online/i)).toBeInTheDocument();
  });

  it('renders ProviderSetupScreen when stage is environment_ready on cold start', () => {
    const store = createTestOnboardingStore({ stage: 'environment_ready' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <OnboardingGuard>
          <div data-testid="app-content">App</div>
        </OnboardingGuard>
      </OnboardingTestProviders>,
    );

    expect(screen.getByText(/Choose your AI provider/i)).toBeInTheDocument();
  });

  it('shows bootstrap completion with Continue button when transitioning from initializing to ready', () => {
    const store = createTestOnboardingStore({
      stage: 'environment_initializing',
      bootstrapProgress: { step: 5, total: 11, label: 'Step 5' },
    });

    const { rerender } = render(
      <OnboardingTestProviders onboardingStore={store}>
        <OnboardingGuard>
          <div data-testid="app-content">App</div>
        </OnboardingGuard>
      </OnboardingTestProviders>,
    );

    // Simulate bootstrap completion: stage changes to environment_ready
    act(() => {
      store.setState({ stage: 'environment_ready', bootstrapProgress: null });
    });

    rerender(
      <OnboardingTestProviders onboardingStore={store}>
        <OnboardingGuard>
          <div data-testid="app-content">App</div>
        </OnboardingGuard>
      </OnboardingTestProviders>,
    );

    // Should still show bootstrap screen with all steps visible and Continue button
    expect(screen.getByTestId('bootstrap-complete')).toBeInTheDocument();
    expect(screen.getByTestId('continue-button')).toBeInTheDocument();
    // Step list should remain visible with all steps checked
    expect(screen.getByRole('list', { name: /bootstrap steps/i })).toBeInTheDocument();
    // Should NOT show provider setup yet
    expect(screen.queryByText(/Choose your AI provider/i)).not.toBeInTheDocument();
  });

  it('advances to ProviderSetupScreen when Continue button is clicked', async () => {
    const user = userEvent.setup();
    const store = createTestOnboardingStore({
      stage: 'environment_initializing',
      bootstrapProgress: { step: 5, total: 11, label: 'Step 5' },
    });

    const { rerender } = render(
      <OnboardingTestProviders onboardingStore={store}>
        <OnboardingGuard>
          <div data-testid="app-content">App</div>
        </OnboardingGuard>
      </OnboardingTestProviders>,
    );

    // Simulate bootstrap completion
    act(() => {
      store.setState({ stage: 'environment_ready', bootstrapProgress: null });
    });

    rerender(
      <OnboardingTestProviders onboardingStore={store}>
        <OnboardingGuard>
          <div data-testid="app-content">App</div>
        </OnboardingGuard>
      </OnboardingTestProviders>,
    );

    // Click Continue
    await user.click(screen.getByTestId('continue-button'));

    // Now should show provider setup
    expect(screen.getByText(/Choose your AI provider/i)).toBeInTheDocument();
  });

  it('renders FirstChatTransition when stage is provider_configured', () => {
    const store = createTestOnboardingStore({ stage: 'provider_configured' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <OnboardingGuard>
          <div data-testid="app-content">App</div>
        </OnboardingGuard>
      </OnboardingTestProviders>,
    );

    expect(screen.getByTestId('transition-message')).toBeInTheDocument();
  });

  it('renders children when stage is onboarding_complete', () => {
    const store = createTestOnboardingStore({ stage: 'onboarding_complete' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <OnboardingGuard>
          <div data-testid="app-content">App</div>
        </OnboardingGuard>
      </OnboardingTestProviders>,
    );

    expect(screen.getByTestId('app-content')).toBeInTheDocument();
  });

  it('calls detect on mount', () => {
    const detect = vi.fn();
    const store = createTestOnboardingStore({ stage: 'not_started', detect });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <OnboardingGuard>
          <div>App</div>
        </OnboardingGuard>
      </OnboardingTestProviders>,
    );

    expect(detect).toHaveBeenCalled();
  });

  it('shows loading state while detecting', () => {
    const store = createTestOnboardingStore({ loading: true });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <OnboardingGuard>
          <div data-testid="app-content">App</div>
        </OnboardingGuard>
      </OnboardingTestProviders>,
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByTestId('app-content')).not.toBeInTheDocument();
  });
});
