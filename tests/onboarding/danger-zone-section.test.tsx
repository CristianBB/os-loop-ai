import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DangerZoneSection } from '@/components/settings/danger-zone-section';
import {
  OnboardingTestProviders,
  createTestOnboardingStore,
} from './onboarding-test-wrapper';

describe('DangerZoneSection', () => {
  it('shows the initial reset button', () => {
    const store = createTestOnboardingStore();

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <DangerZoneSection />
      </OnboardingTestProviders>,
    );

    expect(screen.getByTestId('reset-button')).toBeInTheDocument();
    expect(screen.queryByTestId('confirm-reset-button')).not.toBeInTheDocument();
  });

  it('shows confirmation dialog after clicking reset', async () => {
    const user = userEvent.setup();
    const store = createTestOnboardingStore();

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <DangerZoneSection />
      </OnboardingTestProviders>,
    );

    await user.click(screen.getByTestId('reset-button'));

    expect(screen.getByTestId('confirm-reset-button')).toBeInTheDocument();
    expect(screen.getByTestId('cancel-reset-button')).toBeInTheDocument();
    expect(screen.getByText(/permanently erase/i)).toBeInTheDocument();
  });

  it('hides confirmation when cancel is clicked', async () => {
    const user = userEvent.setup();
    const store = createTestOnboardingStore();

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <DangerZoneSection />
      </OnboardingTestProviders>,
    );

    await user.click(screen.getByTestId('reset-button'));
    expect(screen.getByTestId('confirm-reset-button')).toBeInTheDocument();

    await user.click(screen.getByTestId('cancel-reset-button'));
    expect(screen.queryByTestId('confirm-reset-button')).not.toBeInTheDocument();
  });

  it('calls resetAll when confirmed', async () => {
    const user = userEvent.setup();
    const resetAll = vi.fn().mockResolvedValue(undefined);
    const store = createTestOnboardingStore({ resetAll });

    // Mock window.location.reload
    const originalReload = window.location.reload;
    Object.defineProperty(window, 'location', {
      value: { ...window.location, reload: vi.fn() },
      writable: true,
    });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <DangerZoneSection />
      </OnboardingTestProviders>,
    );

    await user.click(screen.getByTestId('reset-button'));
    await user.type(screen.getByTestId('confirm-reset-input'), 'DELETE');
    await user.click(screen.getByTestId('confirm-reset-button'));

    expect(resetAll).toHaveBeenCalled();

    // Restore
    Object.defineProperty(window, 'location', {
      value: { ...window.location, reload: originalReload },
      writable: true,
    });
  });

  it('shows confirmation input and disables confirm until DELETE is typed', async () => {
    const user = userEvent.setup();
    const store = createTestOnboardingStore();

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <DangerZoneSection />
      </OnboardingTestProviders>,
    );

    await user.click(screen.getByTestId('reset-button'));

    expect(screen.getByTestId('confirm-reset-input')).toBeInTheDocument();
    expect(screen.getByTestId('confirm-reset-button')).toBeDisabled();

    await user.type(screen.getByTestId('confirm-reset-input'), 'DELETE');
    expect(screen.getByTestId('confirm-reset-button')).toBeEnabled();
  });

  it('shows error message when resetAll throws', async () => {
    const user = userEvent.setup();
    const resetAll = vi.fn().mockRejectedValue(new Error('IndexedDB blocked'));
    const store = createTestOnboardingStore({ resetAll });

    render(
      <OnboardingTestProviders onboardingStore={store}>
        <DangerZoneSection />
      </OnboardingTestProviders>,
    );

    await user.click(screen.getByTestId('reset-button'));
    await user.type(screen.getByTestId('confirm-reset-input'), 'DELETE');
    await user.click(screen.getByTestId('confirm-reset-button'));

    expect(await screen.findByTestId('reset-error')).toBeInTheDocument();
    expect(screen.getByTestId('reset-error')).toHaveTextContent('IndexedDB blocked');
  });
});
