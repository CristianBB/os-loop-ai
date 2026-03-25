import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { createChatStore, type ChatStoreDeps, type InterruptedRunInfo } from '@/stores/chat-store';
import { ChatStoreContext } from '@/stores/chat-store-context';
import { RunRuntimeManagerContext } from '@/stores/run-runtime-manager-context';
import { RunRecoveryBanner } from '@/components/chat/run-recovery-banner';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RunRuntimeManager } from '@/lib/runtime/run-runtime-manager';
import type { StoreApi } from 'zustand/vanilla';
import type { ChatStoreState } from '@/stores/chat-store';
import type { UUIDv7, IsoDateString, RecoverabilityClassification, CheckpointPhase } from '@/types';
import {
  makeIdGen,
  makeTsGen,
  AGENT_ID,
  StubConversationSessionRepository,
  StubConversationMessageRepository,
  StubCheckpointSummaryRepository,
} from './chat-test-helpers';

const SESSION_ID = '01942e8f-8e3a-7000-8000-000000000100' as UUIDv7;
const RUN_ID = '01942e8f-8e3a-7000-8000-000000000200' as UUIDv7;
const CHECKPOINT_ID = '01942e8f-8e3a-7000-8000-000000000300' as UUIDv7;
const APPROVAL_ID = '01942e8f-8e3a-7000-8000-000000000400' as UUIDv7;

function createDeps(): ChatStoreDeps {
  return {
    sessionRepo: new StubConversationSessionRepository(),
    messageRepo: new StubConversationMessageRepository(),
    checkpointRepo: new StubCheckpointSummaryRepository(),
    eventBus: createRuntimeEventBus({ idGen: makeIdGen(), tsGen: makeTsGen() }),
    agentId: AGENT_ID,
    idGen: makeIdGen(),
    tsGen: makeTsGen(),
  };
}

function createMockManager(): RunRuntimeManager & { resumeRunMock: ReturnType<typeof vi.fn>; retryRunMock: ReturnType<typeof vi.fn> } {
  const resumeRunMock = vi.fn().mockResolvedValue('' as UUIDv7);
  const retryRunMock = vi.fn().mockResolvedValue('' as UUIDv7);
  return {
    async startRun() { return '' as UUIDv7; },
    resumeRun: resumeRunMock,
    retryRun: retryRunMock,
    resumeRunMock,
    retryRunMock,
    getActiveRun() { return null; },
    getActiveRunById() { return null; },
    getAllActiveRuns() { return []; },
    async cancelRun() {},
    subscribeToRunChanges() { return () => {}; },
    replayBufferedEvents() { return []; },
    dispose() {},
  };
}

function makeInterruptedInfo(classification: RecoverabilityClassification, overrides: Partial<InterruptedRunInfo> = {}): InterruptedRunInfo {
  return {
    runId: RUN_ID,
    sessionId: SESSION_ID,
    classification,
    lastUserMessagePreview: 'What is the weather?',
    interruptedAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    toolCallsExecuted: 3,
    ...overrides,
  };
}

function renderBanner(store: StoreApi<ChatStoreState>, manager: RunRuntimeManager) {
  return render(
    <RunRuntimeManagerContext.Provider value={manager}>
      <ChatStoreContext.Provider value={store}>{<RunRecoveryBanner />}</ChatStoreContext.Provider>
    </RunRuntimeManagerContext.Provider>,
  );
}

describe('RunRecoveryBanner', () => {
  it('renders nothing when no interrupted run info', () => {
    const store = createChatStore(createDeps());
    const manager = createMockManager();
    const { container } = renderBanner(store, manager);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('renders Resume button for resumable classification', () => {
    const store = createChatStore(createDeps());
    store.setState({
      activeSessionId: SESSION_ID,
      interruptedRunInfo: makeInterruptedInfo({
        kind: 'resumable',
        checkpointId: CHECKPOINT_ID,
        checkpointPhase: 'pre_llm_call' as CheckpointPhase,
        iteration: 2,
      }),
    });
    const manager = createMockManager();
    renderBanner(store, manager);

    expect(screen.getByRole('alert')).toBeDefined();
    expect(screen.getByText(/checkpoint is available/i)).toBeDefined();
    expect(screen.getByText('Resume')).toBeDefined();
    expect(screen.getByText('Dismiss')).toBeDefined();
  });

  it('renders Retry button for retryable classification', () => {
    const store = createChatStore(createDeps());
    store.setState({
      activeSessionId: SESSION_ID,
      interruptedRunInfo: makeInterruptedInfo({
        kind: 'retryable',
        lastUserMessageText: 'What is the weather?',
        lastUserMessageId: '01942e8f-8e3a-7000-8000-000000000500' as UUIDv7,
      }),
    });
    const manager = createMockManager();
    renderBanner(store, manager);

    expect(screen.getByText('Retry from last message')).toBeDefined();
    expect(screen.getByText(/What is the weather/)).toBeDefined();
  });

  it('renders approval prompt for blocked_on_approval', () => {
    const store = createChatStore(createDeps());
    store.setState({
      activeSessionId: SESSION_ID,
      interruptedRunInfo: makeInterruptedInfo({
        kind: 'blocked_on_approval',
        approvalRequestId: APPROVAL_ID,
      }),
    });
    const manager = createMockManager();
    renderBanner(store, manager);

    expect(screen.getByText(/waiting for your approval/i)).toBeDefined();
    expect(screen.getByText('Dismiss')).toBeDefined();
  });

  it('renders dismiss-only for unrecoverable', () => {
    const store = createChatStore(createDeps());
    store.setState({
      activeSessionId: SESSION_ID,
      interruptedRunInfo: makeInterruptedInfo({
        kind: 'unrecoverable',
        reason: 'No checkpoint and no user message found',
      }),
    });
    const manager = createMockManager();
    renderBanner(store, manager);

    expect(screen.getByText(/cannot be recovered/i)).toBeDefined();
    expect(screen.getByText('Dismiss')).toBeDefined();
    // No Resume or Retry buttons
    expect(screen.queryByText('Resume')).toBeNull();
    expect(screen.queryByText('Retry from last message')).toBeNull();
  });

  it('clicking Resume calls manager.resumeRun', async () => {
    const user = userEvent.setup();
    const store = createChatStore(createDeps());
    store.setState({
      activeSessionId: SESSION_ID,
      interruptedRunInfo: makeInterruptedInfo({
        kind: 'resumable',
        checkpointId: CHECKPOINT_ID,
        checkpointPhase: 'pre_llm_call' as CheckpointPhase,
        iteration: 2,
      }),
    });
    const manager = createMockManager();
    renderBanner(store, manager);

    await user.click(screen.getByText('Resume'));

    expect(manager.resumeRunMock).toHaveBeenCalledWith(SESSION_ID, RUN_ID, CHECKPOINT_ID);
    // Interrupted run info should be dismissed
    expect(store.getState().interruptedRunInfo).toBeNull();
  });

  it('clicking Retry calls manager.retryRun', async () => {
    const user = userEvent.setup();
    const store = createChatStore(createDeps());
    store.setState({
      activeSessionId: SESSION_ID,
      interruptedRunInfo: makeInterruptedInfo({
        kind: 'retryable',
        lastUserMessageText: 'What is the weather?',
        lastUserMessageId: '01942e8f-8e3a-7000-8000-000000000500' as UUIDv7,
      }),
    });
    const manager = createMockManager();
    renderBanner(store, manager);

    await user.click(screen.getByText('Retry from last message'));

    expect(manager.retryRunMock).toHaveBeenCalledWith(SESSION_ID, RUN_ID, 'What is the weather?');
    expect(store.getState().interruptedRunInfo).toBeNull();
  });

  it('clicking Dismiss clears interrupted run info', async () => {
    const user = userEvent.setup();
    const store = createChatStore(createDeps());
    store.setState({
      activeSessionId: SESSION_ID,
      interruptedRunInfo: makeInterruptedInfo({
        kind: 'unrecoverable',
        reason: 'No checkpoint',
      }),
    });
    const manager = createMockManager();
    renderBanner(store, manager);

    await user.click(screen.getByText('Dismiss'));

    expect(store.getState().interruptedRunInfo).toBeNull();
    expect(store.getState().runStatus).toBe('idle');
  });

  it('does not render if interrupted run is for a different session', () => {
    const store = createChatStore(createDeps());
    store.setState({
      activeSessionId: '01942e8f-8e3a-7000-8000-000000000999' as UUIDv7,
      interruptedRunInfo: makeInterruptedInfo({
        kind: 'resumable',
        checkpointId: CHECKPOINT_ID,
        checkpointPhase: 'pre_llm_call' as CheckpointPhase,
        iteration: 2,
      }),
    });
    const manager = createMockManager();
    const { container } = renderBanner(store, manager);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });
});
