import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProviderSetupScreen } from '@/components/onboarding/provider-setup-screen';
import {
  OnboardingTestProviders,
  createTestOnboardingStore,
} from './onboarding-test-wrapper';

describe('ProviderSetupScreen', () => {
  it('renders three provider cards', () => {
    const store = createTestOnboardingStore({ stage: 'environment_ready' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <ProviderSetupScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.getByTestId('provider-card-openai')).toBeInTheDocument();
    expect(screen.getByTestId('provider-card-gemini')).toBeInTheDocument();
    expect(screen.getByTestId('provider-card-claude')).toBeInTheDocument();
  });

  it('shows API key input when a provider is selected', async () => {
    const user = userEvent.setup();
    const store = createTestOnboardingStore({ stage: 'environment_ready' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <ProviderSetupScreen />
      </OnboardingTestProviders>,
    );

    expect(screen.queryByTestId('api-key-input')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('provider-card-openai'));

    expect(screen.getByTestId('api-key-input')).toBeInTheDocument();
    expect(screen.getByTestId('validate-button')).toBeInTheDocument();
  });

  it('calls configureProvider on form submit', async () => {
    const user = userEvent.setup();
    const configureProvider = vi.fn();
    const store = createTestOnboardingStore({ stage: 'environment_ready', configureProvider });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <ProviderSetupScreen />
      </OnboardingTestProviders>,
    );

    await user.click(screen.getByTestId('provider-card-openai'));
    await user.type(screen.getByTestId('api-key-input'), 'sk-test-12345');
    await user.click(screen.getByTestId('validate-button'));

    expect(configureProvider).toHaveBeenCalledWith('openai', 'sk-test-12345');
  });

  it('shows validation error when present', async () => {
    const user = userEvent.setup();
    const store = createTestOnboardingStore({
      stage: 'environment_ready',
      providerError: 'Invalid OpenAI API key.',
    });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <ProviderSetupScreen />
      </OnboardingTestProviders>,
    );

    // Error is only visible inside the form, which requires a selected provider
    await user.click(screen.getByTestId('provider-card-openai'));

    expect(screen.getByTestId('provider-error')).toBeInTheDocument();
    expect(screen.getByTestId('provider-error')).toHaveTextContent('Invalid OpenAI API key.');
  });

  it('disables validate button when input is empty', async () => {
    const user = userEvent.setup();
    const store = createTestOnboardingStore({ stage: 'environment_ready' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <ProviderSetupScreen />
      </OnboardingTestProviders>,
    );

    await user.click(screen.getByTestId('provider-card-gemini'));

    expect(screen.getByTestId('validate-button')).toBeDisabled();
  });

  it('shows Validating text when validating', async () => {
    const user = userEvent.setup();
    const store = createTestOnboardingStore({
      stage: 'environment_ready',
      providerValidating: true,
    });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <ProviderSetupScreen />
      </OnboardingTestProviders>,
    );

    await user.click(screen.getByTestId('provider-card-openai'));

    expect(screen.getByTestId('validate-button')).toHaveTextContent('Validating...');
  });

  it('shows security note about local key storage', async () => {
    const user = userEvent.setup();
    const store = createTestOnboardingStore({ stage: 'environment_ready' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <ProviderSetupScreen />
      </OnboardingTestProviders>,
    );

    await user.click(screen.getByTestId('provider-card-openai'));

    expect(screen.getByText(/encrypted and stored locally/i)).toBeInTheDocument();
  });

  it('toggles API key visibility', async () => {
    const user = userEvent.setup();
    const store = createTestOnboardingStore({ stage: 'environment_ready' });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <ProviderSetupScreen />
      </OnboardingTestProviders>,
    );

    await user.click(screen.getByTestId('provider-card-openai'));

    const input = screen.getByTestId('api-key-input');
    expect(input).toHaveAttribute('type', 'password');

    await user.click(screen.getByTestId('toggle-key-visibility'));
    expect(input).toHaveAttribute('type', 'text');
  });
});
