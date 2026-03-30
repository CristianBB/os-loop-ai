import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { VoiceStatusIndicator } from '@/components/voice/voice-status-indicator';
import { VoiceStoreContext } from '@/stores/voice-store-context';
import { createStore } from 'zustand/vanilla';
import type { VoiceStoreState } from '@/stores/voice-store';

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

describe('VoiceStatusIndicator', () => {
  it('renders nothing when idle', () => {
    const store = createMockVoiceStore({ voiceState: 'idle' });
    const { container } = renderWithStore(<VoiceStatusIndicator />, store);
    expect(container.textContent).toBe('');
  });

  it('shows listening indicator', () => {
    const store = createMockVoiceStore({ voiceState: 'listening' });
    renderWithStore(<VoiceStatusIndicator />, store);
    expect(screen.getByText(/listening/i)).toBeInTheDocument();
  });

  it('shows transcribing indicator', () => {
    const store = createMockVoiceStore({ voiceState: 'transcribing' });
    renderWithStore(<VoiceStatusIndicator />, store);
    expect(screen.getByText(/transcribing/i)).toBeInTheDocument();
  });

  it('shows thinking indicator', () => {
    const store = createMockVoiceStore({ voiceState: 'thinking' });
    renderWithStore(<VoiceStatusIndicator />, store);
    expect(screen.getByText(/thinking/i)).toBeInTheDocument();
  });

  it('shows speaking indicator', () => {
    const store = createMockVoiceStore({ voiceState: 'speaking' });
    renderWithStore(<VoiceStatusIndicator />, store);
    expect(screen.getByText(/speaking/i)).toBeInTheDocument();
  });

  it('shows error state', () => {
    const store = createMockVoiceStore({
      voiceState: 'failed',
      error: 'Microphone access denied',
    });
    renderWithStore(<VoiceStatusIndicator />, store);
    expect(screen.getByText(/microphone access denied/i)).toBeInTheDocument();
  });

  it('shows transcript text when available', () => {
    const store = createMockVoiceStore({
      voiceState: 'listening',
      transcriptionText: 'Hello world',
    });
    renderWithStore(<VoiceStatusIndicator />, store);
    expect(screen.getByText('Hello world')).toBeInTheDocument();
  });
});
