import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { SettingsStoreState } from '@/stores/settings-store';
import { SettingsStoreContext } from '@/stores/settings-store-context';
import { MemoryCompactionSection } from '@/components/settings/memory-compaction-section';
import { makeAgentSettings } from './settings-test-helpers';

function makeSettingsStore(
  overrides: Partial<SettingsStoreState> = {},
): StoreApi<SettingsStoreState> {
  return createStore<SettingsStoreState>()(() => ({
    settings: makeAgentSettings(),
    loading: false,
    saving: false,
    error: null,
    validationErrors: [],
    providerKeyStatus: {},
    pendingProviderSwitch: null,
    loadSettings: vi.fn(),
    updateProvider: vi.fn(),
    completePendingProviderSwitch: vi.fn(),
    cancelPendingProviderSwitch: vi.fn(),
    updateModel: vi.fn(),
    updatePreferredLanguage: vi.fn(),
    updateCompactionThresholds: vi.fn(),
    updateMemoryRetrievalLimits: vi.fn(),
    updateSyncPreferences: vi.fn(),
    updateMarketplacePreferences: vi.fn(),
    updateWakeLockPreference: vi.fn(),
    updateBridgeCapabilityPreferences: vi.fn(),
    updateBridgePort: vi.fn(),
    updateBridgeConfiguredByUser: vi.fn(),
    updateBridgeAutoReconnect: vi.fn(),
    saveProviderApiKey: vi.fn(),
    removeProviderApiKey: vi.fn(),
    checkProviderApiKeys: vi.fn(),
    exportWorkspace: vi.fn(),
    importWorkspace: vi.fn(),
    ...overrides,
  }));
}

function renderSection(overrides: Partial<SettingsStoreState> = {}) {
  const store = makeSettingsStore(overrides);
  const result = render(
    <SettingsStoreContext.Provider value={store}>
      <MemoryCompactionSection />
    </SettingsStoreContext.Provider>,
  );
  return { ...result, store };
}

describe('MemoryCompactionSection', () => {
  describe('compaction threshold inputs', () => {
    it('renders max turns input with default value', () => {
      renderSection();
      const input = screen.getByLabelText('Max turns') as HTMLInputElement;
      expect(input).toBeInTheDocument();
      expect(input.value).toBe('50');
    });

    it('renders max token budget input with default value', () => {
      renderSection();
      const input = screen.getByLabelText('Max token budget') as HTMLInputElement;
      expect(input).toBeInTheDocument();
      expect(input.value).toBe('8000');
    });

    it('renders preserve recent turns input with default value', () => {
      renderSection();
      const input = screen.getByLabelText('Preserve recent turns') as HTMLInputElement;
      expect(input).toBeInTheDocument();
      expect(input.value).toBe('10');
    });
  });

  describe('memory retrieval inputs', () => {
    it('renders max results input with default value', () => {
      renderSection();
      const input = screen.getByLabelText('Max results') as HTMLInputElement;
      expect(input).toBeInTheDocument();
      expect(input.value).toBe('10');
    });

    it('renders min relevance score input with default value', () => {
      renderSection();
      const input = screen.getByLabelText('Min relevance score') as HTMLInputElement;
      expect(input).toBeInTheDocument();
      expect(input.value).toBe('0.5');
    });
  });

  describe('save actions', () => {
    it('calls updateCompactionThresholds when Save Compaction is clicked', async () => {
      const user = userEvent.setup();
      const { store } = renderSection();

      await user.clear(screen.getByLabelText('Max turns'));
      await user.type(screen.getByLabelText('Max turns'), '100');
      await user.click(screen.getByRole('button', { name: /save compaction/i }));

      expect(store.getState().updateCompactionThresholds).toHaveBeenCalledWith({
        maxTurns: 100,
        maxTokenBudget: 8000,
        preserveRecentTurns: 10,
      });
    });

    it('calls updateMemoryRetrievalLimits when Save Memory is clicked', async () => {
      const user = userEvent.setup();
      const { store } = renderSection();

      await user.clear(screen.getByLabelText('Max results'));
      await user.type(screen.getByLabelText('Max results'), '20');
      await user.click(screen.getByRole('button', { name: /save memory/i }));

      expect(store.getState().updateMemoryRetrievalLimits).toHaveBeenCalledWith({
        maxResults: 20,
        minRelevanceScore: 0.5,
      });
    });
  });

  describe('validation errors', () => {
    it('displays validation errors when present', () => {
      renderSection({ validationErrors: ['Max turns must be at least 1', 'Invalid score'] });
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('Max turns must be at least 1')).toBeInTheDocument();
      expect(screen.getByText('Invalid score')).toBeInTheDocument();
    });

    it('does not render alert when no validation errors', () => {
      renderSection();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  describe('section headings', () => {
    it('renders Compaction Thresholds heading', () => {
      renderSection();
      expect(screen.getByText('Compaction Thresholds')).toBeInTheDocument();
    });

    it('renders Memory Retrieval heading', () => {
      renderSection();
      expect(screen.getByText('Memory Retrieval')).toBeInTheDocument();
    });
  });
});
