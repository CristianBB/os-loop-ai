import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BootstrapProgressScreen } from '@/components/onboarding/bootstrap-progress-screen';
import {
  OnboardingTestProviders,
  createTestOnboardingStore,
} from './onboarding-test-wrapper';

describe('BootstrapProgressScreen', () => {
  it('renders the step list', () => {
    const store = createTestOnboardingStore({
      stage: 'environment_initializing',
      bootstrapProgress: { step: 3, total: 11, label: 'Personalizing your experience' },
    });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <BootstrapProgressScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByRole('list', { name: /bootstrap steps/i })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(11);
  });

  it('renders the ASCII bot', () => {
    const store = createTestOnboardingStore({
      stage: 'environment_initializing',
      bootstrapProgress: { step: 5, total: 11, label: 'Securing your private vault' },
    });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <BootstrapProgressScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByTestId('ascii-bot')).toBeInTheDocument();
  });

  it('shows error with retry button when bootstrap fails', async () => {
    const user = userEvent.setup();
    const retryBootstrap = vi.fn();
    const store = createTestOnboardingStore({
      stage: 'environment_initializing',
      bootstrapProgress: { step: 4, total: 11, label: 'Detecting language preferences' },
      bootstrapError: 'Failed to initialize vault',
      retryBootstrap,
    });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <BootstrapProgressScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByTestId('bootstrap-error')).toBeInTheDocument();
    expect(screen.getByText(/Failed to initialize vault/i)).toBeInTheDocument();

    await user.click(screen.getByTestId('retry-button'));
    expect(retryBootstrap).toHaveBeenCalled();
  });

  it('renders progress bar with correct aria-valuenow', () => {
    const store = createTestOnboardingStore({
      stage: 'environment_initializing',
      bootstrapProgress: { step: 5, total: 11, label: 'Securing your private vault' },
    });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <BootstrapProgressScreen />
      </OnboardingTestProviders>,
    );

    const progressBar = screen.getByTestId('bootstrap-progress-bar');
    expect(progressBar).toBeInTheDocument();
    expect(progressBar).toHaveAttribute('role', 'progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '5');
  });

  it('renders phase label', () => {
    const store = createTestOnboardingStore({
      stage: 'environment_initializing',
      bootstrapProgress: { step: 3, total: 11, label: 'Personalizing your experience' },
    });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <BootstrapProgressScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByTestId('bootstrap-phase')).toBeInTheDocument();
  });

  it('shows completion state when all steps done', () => {
    const store = createTestOnboardingStore({
      stage: 'environment_initializing',
      bootstrapProgress: { step: 11, total: 11, label: 'Running final checks' },
      bootstrapError: null,
    });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <BootstrapProgressScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByTestId('bootstrap-complete')).toBeInTheDocument();
  });

  it('does not show error section when there is no error', () => {
    const store = createTestOnboardingStore({
      stage: 'environment_initializing',
      bootstrapProgress: { step: 2, total: 11, label: 'Loading personality model' },
      bootstrapError: null,
    });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <BootstrapProgressScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.queryByTestId('bootstrap-error')).not.toBeInTheDocument();
  });
});
