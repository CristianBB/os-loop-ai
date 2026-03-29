import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ActiveRunSidebar } from './active-run-sidebar';
import type { WorkspaceRun, UserInputRequest, BridgeJobRef } from '@/types/workspace-run';
import type { UUIDv7, IsoDateString } from '@/types/common';

function buildRun(overrides?: Partial<WorkspaceRun>): WorkspaceRun {
  return {
    id: '019000aa-0000-7000-8000-000000000010' as UUIDv7,
    workspaceId: '019000aa-0000-7000-8000-000000000001' as UUIDv7,
    skillId: '019000aa-0000-7000-8000-000000000002' as UUIDv7,
    status: 'running',
    startedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    completedAt: null,
    currentPhase: 'discovery',
    currentRole: 'ceo',
    currentStep: 'market-analysis',
    progress: { percent: 0.25, message: 'Analyzing market' },
    waitingFor: { kind: 'none', refId: null, prompt: null },
    recovery: { checkpointId: null, recoverable: false, dirty: false, reviewRequired: false, lastRecoveryError: null },
    executionMode: 'agentic',
    stepCount: 5,
    stepBudget: 40,
    supportsBackgroundExecution: true,
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

describe('ActiveRunSidebar', () => {
  const defaultCallbacks = {
    onPause: vi.fn(),
    onCancel: vi.fn(),
    onContinue: vi.fn(),
    onRetry: vi.fn(),
    onAnswerInput: vi.fn(),
    onCancelInput: vi.fn(),
  };

  it('renders nothing when no active run', () => {
    const { container } = render(
      <ActiveRunSidebar
        activeRun={null}
        inputRequests={[]}
        bridgeJobs={[]}
        {...defaultCallbacks}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders run panel when active run exists', () => {
    render(
      <ActiveRunSidebar
        activeRun={buildRun()}
        inputRequests={[]}
        bridgeJobs={[]}
        {...defaultCallbacks}
      />,
    );
    expect(screen.getByTestId('workspace-run-panel')).toBeInTheDocument();
  });

  it('renders run controls', () => {
    render(
      <ActiveRunSidebar
        activeRun={buildRun()}
        inputRequests={[]}
        bridgeJobs={[]}
        {...defaultCallbacks}
      />,
    );
    expect(screen.getByTestId('workspace-run-controls')).toBeInTheDocument();
  });

  it('renders studio input panel when there are pending input requests', () => {
    const request: UserInputRequest = {
      id: '019000aa-0000-7000-8000-000000000030' as UUIDv7,
      workspaceId: '019000aa-0000-7000-8000-000000000001' as UUIDv7,
      runId: '019000aa-0000-7000-8000-000000000010' as UUIDv7,
      skillId: '019000aa-0000-7000-8000-000000000002' as UUIDv7,
      title: 'Approve Phase',
      message: 'Review phase',
      inputSchema: {
        type: 'object',
        properties: {
          decision: { type: 'string', enum: ['approve', 'reject', 'revise'] },
        },
      },
      status: 'pending',
      answeredAt: null,
      response: null,
      createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
      updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    };

    render(
      <ActiveRunSidebar
        activeRun={buildRun({ status: 'waiting_user_input' })}
        inputRequests={[request]}
        bridgeJobs={[]}
        {...defaultCallbacks}
      />,
    );
    expect(screen.getByTestId('studio-input-panel')).toBeInTheDocument();
  });

  it('shows step budget info', () => {
    render(
      <ActiveRunSidebar
        activeRun={buildRun({ stepCount: 12, stepBudget: 40 })}
        inputRequests={[]}
        bridgeJobs={[]}
        {...defaultCallbacks}
      />,
    );
    expect(screen.getByText('Steps: 12 / 40')).toBeInTheDocument();
  });
});
