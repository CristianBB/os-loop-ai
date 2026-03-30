import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { createStore } from 'zustand/vanilla';
import type { WakeLockStoreState } from '@/stores/wake-lock-store';
import { WakeLockStoreContext } from '@/stores/wake-lock-store-context';
import { LongRunningTasksSection } from '@/components/settings/long-running-tasks-section';
import type { UUIDv7 } from '@/types';

function makeWakeLockStore(overrides: Partial<WakeLockStoreState> = {}) {
  return createStore<WakeLockStoreState>()(() => ({
    active: false,
    activeRunId: null,
    preference: 'ask_every_time',
    loading: false,
    loadState: vi.fn(),
    updatePreference: vi.fn(),
    ...overrides,
  }));
}

function renderWithStore(store: ReturnType<typeof makeWakeLockStore>) {
  return render(
    <WakeLockStoreContext.Provider value={store}>
      <LongRunningTasksSection />
    </WakeLockStoreContext.Provider>,
  );
}

describe('LongRunningTasksSection', () => {
  it('shows inactive wake lock status', () => {
    const store = makeWakeLockStore({ active: false });
    renderWithStore(store);

    expect(screen.getByText('Wake Lock Inactive')).toBeInTheDocument();
  });

  it('shows active wake lock status with run ID', () => {
    const runId = '01942e8f-0001-7000-8000-000000000042' as UUIDv7;
    const store = makeWakeLockStore({ active: true, activeRunId: runId });
    renderWithStore(store);

    expect(screen.getByText('Wake Lock Active')).toBeInTheDocument();
    expect(screen.getByText(runId)).toBeInTheDocument();
  });

  it('renders preference radio buttons', () => {
    const store = makeWakeLockStore();
    renderWithStore(store);

    expect(screen.getByLabelText(/ask every time/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/allow agent to decide/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/never allow/i)).toBeInTheDocument();
  });

  it('clicking preference calls updatePreference', () => {
    const updatePreference = vi.fn();
    const store = makeWakeLockStore({ updatePreference });
    renderWithStore(store);

    fireEvent.click(screen.getByLabelText(/never allow/i));

    expect(updatePreference).toHaveBeenCalledWith('never');
  });
});
