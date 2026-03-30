import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { VoiceButton } from '@/components/voice/voice-button';
import { VoiceStoreContext } from '@/stores/voice-store-context';
import { createStore } from 'zustand/vanilla';
import type { VoiceStoreState } from '@/stores/voice-store';
import type { UUIDv7 } from '@/types';

function createMockVoiceStore(overrides: Partial<VoiceStoreState> = {}) {
  return createStore<VoiceStoreState>(() => ({
    activeVoiceSessionId: null,
    voiceState: 'idle',
    transcriptionText: '',
    error: null,
    startVoiceSession: vi.fn(),
    stopListening: vi.fn(),
    interrupt: vi.fn(),
    endSession: vi.fn(),
    setTranscriptionText: vi.fn(),
    handleVoiceStateChanged: vi.fn(),
    ...overrides,
  }));
}

function renderWithStore(ui: React.ReactElement, store: ReturnType<typeof createMockVoiceStore>) {
  return render(
    <VoiceStoreContext.Provider value={store}>
      {ui}
    </VoiceStoreContext.Provider>,
  );
}

const testSessionId = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;

describe('VoiceButton', () => {
  it('renders a mic button', () => {
    const store = createMockVoiceStore();
    renderWithStore(<VoiceButton conversationSessionId={testSessionId} />, store);
    expect(screen.getByRole('button', { name: /voice/i })).toBeInTheDocument();
  });

  it('shows idle state initially', () => {
    const store = createMockVoiceStore({ voiceState: 'idle' });
    renderWithStore(<VoiceButton conversationSessionId={testSessionId} />, store);
    const btn = screen.getByRole('button', { name: /voice/i });
    expect(btn).not.toHaveAttribute('data-active', 'true');
  });

  it('starts voice session on click when idle', async () => {
    const startFn = vi.fn();
    const store = createMockVoiceStore({ startVoiceSession: startFn });
    renderWithStore(<VoiceButton conversationSessionId={testSessionId} />, store);

    await userEvent.click(screen.getByRole('button', { name: /voice/i }));
    expect(startFn).toHaveBeenCalledWith(testSessionId);
  });

  it('ends session on click when active', async () => {
    const endFn = vi.fn();
    const store = createMockVoiceStore({
      voiceState: 'listening',
      activeVoiceSessionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
      endSession: endFn,
    });
    renderWithStore(<VoiceButton conversationSessionId={testSessionId} />, store);

    await userEvent.click(screen.getByRole('button', { name: /voice/i }));
    expect(endFn).toHaveBeenCalled();
  });

  it('shows active state when listening', () => {
    const store = createMockVoiceStore({
      voiceState: 'listening',
      activeVoiceSessionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
    });
    renderWithStore(<VoiceButton conversationSessionId={testSessionId} />, store);
    const btn = screen.getByRole('button', { name: /voice/i });
    expect(btn).toHaveAttribute('data-active', 'true');
  });

  it('can be disabled', () => {
    const store = createMockVoiceStore();
    renderWithStore(<VoiceButton conversationSessionId={testSessionId} disabled />, store);
    expect(screen.getByRole('button', { name: /voice/i })).toBeDisabled();
  });
});
