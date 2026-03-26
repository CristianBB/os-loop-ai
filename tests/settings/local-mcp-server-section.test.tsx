import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { createStore } from 'zustand/vanilla';
import type { LocalMcpServerStoreState } from '@/stores/local-mcp-server-store';
import { LocalMcpServerStoreContext } from '@/stores/local-mcp-server-store-context';
import { LocalMcpServerSection } from '@/components/settings/local-mcp-server-section';
import type { IsoDateString } from '@/types';

function makeLocalMcpStore(overrides: Partial<LocalMcpServerStoreState> = {}) {
  return createStore<LocalMcpServerStoreState>()(() => ({
    running: false,
    exposedTools: [],
    exposedResources: [],
    recentRequests: [],
    loading: false,
    error: null,
    start: vi.fn(),
    stop: vi.fn(),
    loadExposure: vi.fn(),
    updateExposure: vi.fn(),
    ...overrides,
  }));
}

function renderWithStore(store: ReturnType<typeof makeLocalMcpStore>) {
  return render(
    <LocalMcpServerStoreContext.Provider value={store}>
      <LocalMcpServerSection />
    </LocalMcpServerStoreContext.Provider>,
  );
}

describe('LocalMcpServerSection', () => {
  it('renders start button when not running', () => {
    const store = makeLocalMcpStore({ running: false });
    renderWithStore(store);

    expect(screen.getByRole('button', { name: /start/i })).toBeInTheDocument();
    expect(screen.getByText('Stopped')).toBeInTheDocument();
  });

  it('renders stop button when running', () => {
    const store = makeLocalMcpStore({ running: true });
    renderWithStore(store);

    expect(screen.getByRole('button', { name: /stop/i })).toBeInTheDocument();
    expect(screen.getByText('Running')).toBeInTheDocument();
  });

  it('displays exposed tools', () => {
    const store = makeLocalMcpStore({
      exposedTools: ['search-memory'],
      exposedResources: ['osloop://recent-memories'],
    });
    renderWithStore(store);

    expect(screen.getByText('search-memory')).toBeInTheDocument();
  });

  it('displays recent requests', () => {
    const store = makeLocalMcpStore({
      recentRequests: [
        {
          timestamp: '2025-03-01T10:00:00.000Z' as IsoDateString,
          type: 'tool_call',
          name: 'search-memory',
          success: true,
          error: null,
        },
      ],
    });
    renderWithStore(store);

    expect(screen.getByText('search-memory')).toBeInTheDocument();
    expect(screen.getByText('Tool Call')).toBeInTheDocument();
    expect(screen.getByText('OK')).toBeInTheDocument();
  });
});
