import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { IsoDateString, UUIDv7 } from '@/types';
import type { WorkspaceRun, WorkspaceRunStatus, UserInputRequest, BridgeJobRef } from '@/types/workspace-run';
import type { SkillWorkspace } from '@/types/skill-workspace';
import type { SkillWorkspaceArtifact } from '@/types/skill-workspace';
import { RunStatusBadge } from '@/components/workspace/run-status-badge';
import { WorkspaceHeader } from '@/components/workspace/workspace-header';
import { WorkspaceRunPanel } from '@/components/workspace/workspace-run-panel';
import { WorkspaceRunControls } from '@/components/workspace/workspace-run-controls';
import { UserInputPanel } from '@/components/workspace/user-input-panel';
import { WorkspaceBridgeJobs } from '@/components/workspace/workspace-bridge-jobs';
import { WorkspaceArtifactList } from '@/components/workspace/workspace-artifact-list';
import { WorkspaceRunHistory } from '@/components/workspace/workspace-run-history';

const TS = '2025-01-15T10:00:00.000Z' as IsoDateString;
function makeId(n: number): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(n).padStart(12, '0')}` as UUIDv7;
}

function makeRun(overrides: Partial<WorkspaceRun> = {}): WorkspaceRun {
  return {
    id: makeId(1),
    workspaceId: makeId(10),
    skillId: makeId(20),
    status: 'running' as WorkspaceRunStatus,
    startedAt: TS,
    completedAt: null,
    currentPhase: 'research',
    currentRole: 'analyst',
    currentStep: 'step-1',
    progress: { percent: 0.5, message: 'Halfway' },
    waitingFor: { kind: 'none', refId: null, prompt: null },
    recovery: { checkpointId: null, recoverable: false, dirty: false, lastRecoveryError: null },
    createdAt: TS,
    updatedAt: TS,
    ...overrides,
  };
}

function makeWorkspace(overrides: Partial<SkillWorkspace> = {}): SkillWorkspace {
  return {
    id: makeId(10),
    skillId: makeId(20),
    name: 'Test Workspace',
    description: 'A test workspace',
    status: 'active',
    metadata: {},
    state: {},
    currentPhase: null,
    currentRole: null,
    lockVersion: 0,
    createdAt: TS,
    updatedAt: TS,
    ...overrides,
  };
}

describe('RunStatusBadge', () => {
  const statuses: WorkspaceRunStatus[] = [
    'queued', 'running', 'waiting_user_input', 'waiting_approval',
    'waiting_bridge_job', 'paused', 'completed', 'failed', 'cancelled', 'recovering',
  ];

  for (const status of statuses) {
    it(`renders label for status "${status}"`, () => {
      render(<RunStatusBadge status={status} />);
      expect(screen.getByTestId('run-status-badge')).toBeTruthy();
    });
  }

  it('shows pulse indicator for running status', () => {
    const { container } = render(<RunStatusBadge status="running" />);
    expect(container.querySelector('.animate-pulse')).toBeTruthy();
  });
});

describe('WorkspaceHeader', () => {
  it('renders workspace name and status', () => {
    render(<WorkspaceHeader workspace={makeWorkspace()} activeRun={null} />);
    expect(screen.getByText('Test Workspace')).toBeTruthy();
    expect(screen.getByText('active')).toBeTruthy();
  });

  it('renders active run info when present', () => {
    const run = makeRun({ currentPhase: 'analysis', currentRole: 'researcher' });
    render(<WorkspaceHeader workspace={makeWorkspace()} activeRun={run} />);
    expect(screen.getByText('Phase: analysis')).toBeTruthy();
    expect(screen.getByText('Role: researcher')).toBeTruthy();
  });
});

describe('WorkspaceRunPanel', () => {
  it('renders progress bar when percent is set', () => {
    render(<WorkspaceRunPanel run={makeRun({ progress: { percent: 0.5, message: 'Working' } })} />);
    expect(screen.getByText(/50%/)).toBeTruthy();
    expect(screen.getByText(/Working/)).toBeTruthy();
  });

  it('shows waiting indicator when waitingFor is set', () => {
    const run = makeRun({
      status: 'waiting_user_input',
      waitingFor: { kind: 'user_input', refId: makeId(5), prompt: 'Enter value' },
    });
    render(<WorkspaceRunPanel run={run} />);
    expect(screen.getByText(/Waiting for: user input/)).toBeTruthy();
    expect(screen.getByText('Enter value')).toBeTruthy();
  });
});

describe('WorkspaceRunControls', () => {
  const noop = vi.fn();

  it('shows Pause button when run is running', () => {
    render(<WorkspaceRunControls run={makeRun({ status: 'running' })} onPause={noop} onCancel={noop} onContinue={noop} onRetry={noop} />);
    expect(screen.getByTestId('btn-pause')).toBeTruthy();
    expect(screen.getByTestId('btn-cancel')).toBeTruthy();
  });

  it('shows Continue button when run is paused', () => {
    render(<WorkspaceRunControls run={makeRun({ status: 'paused' })} onPause={noop} onCancel={noop} onContinue={noop} onRetry={noop} />);
    expect(screen.getByTestId('btn-continue')).toBeTruthy();
  });

  it('shows Retry button when failed and recoverable', () => {
    const run = makeRun({
      status: 'failed',
      recovery: { checkpointId: makeId(99), recoverable: true, dirty: false, lastRecoveryError: null },
    });
    render(<WorkspaceRunControls run={run} onPause={noop} onCancel={noop} onContinue={noop} onRetry={noop} />);
    expect(screen.getByTestId('btn-retry')).toBeTruthy();
  });

  it('shows Retry for any failed run regardless of recoverable flag', () => {
    const run = makeRun({ status: 'failed' });
    render(<WorkspaceRunControls run={run} onPause={noop} onCancel={noop} onContinue={noop} onRetry={noop} />);
    expect(screen.getByTestId('btn-retry')).toBeTruthy();
  });

  it('calls onPause when Pause clicked', async () => {
    const user = userEvent.setup();
    const onPause = vi.fn();
    render(<WorkspaceRunControls run={makeRun({ status: 'running' })} onPause={onPause} onCancel={noop} onContinue={noop} onRetry={noop} />);
    await user.click(screen.getByTestId('btn-pause'));
    expect(onPause).toHaveBeenCalledOnce();
  });
});

describe('UserInputPanel', () => {
  it('renders nothing when no pending requests', () => {
    const { container } = render(
      <UserInputPanel requests={[]} onAnswer={vi.fn()} onCancel={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders pending input requests', () => {
    const requests: UserInputRequest[] = [{
      id: makeId(1),
      workspaceId: makeId(10),
      runId: makeId(20),
      skillId: makeId(30),
      title: 'Need API key',
      message: 'Enter key',
      inputSchema: {},
      status: 'pending',
      answeredAt: null,
      response: null,
      createdAt: TS,
      updatedAt: TS,
    }];
    render(<UserInputPanel requests={requests} onAnswer={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('Need API key')).toBeTruthy();
    expect(screen.getByTestId('user-input-item')).toBeTruthy();
  });
});

describe('WorkspaceBridgeJobs', () => {
  it('renders nothing when no jobs', () => {
    const { container } = render(<WorkspaceBridgeJobs jobs={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders bridge jobs', () => {
    const jobs: BridgeJobRef[] = [{
      id: makeId(1),
      workspaceId: makeId(10),
      runId: makeId(20),
      skillId: makeId(30),
      bridgeRunId: 'br-1',
      kind: 'command',
      status: 'running',
      requestId: 'req-1',
      summary: { command: 'npm install', toolId: null },
      createdAt: TS,
      updatedAt: TS,
    }];
    render(<WorkspaceBridgeJobs jobs={jobs} />);
    expect(screen.getByText('npm install')).toBeTruthy();
    expect(screen.getByText('running')).toBeTruthy();
  });
});

describe('WorkspaceArtifactList', () => {
  it('renders nothing when no artifacts', () => {
    const { container } = render(<WorkspaceArtifactList artifacts={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders artifacts with status', () => {
    const artifacts: SkillWorkspaceArtifact[] = [{
      id: makeId(1),
      workspaceId: makeId(10),
      skillId: makeId(20),
      type: 'report',
      title: 'Weekly Report',
      status: 'approved',
      content: {},
      createdAt: TS,
      updatedAt: TS,
    }];
    render(<WorkspaceArtifactList artifacts={artifacts} />);
    expect(screen.getByText('Weekly Report')).toBeTruthy();
    expect(screen.getByText('approved')).toBeTruthy();
  });
});

describe('WorkspaceRunHistory', () => {
  it('renders nothing when no terminal runs', () => {
    const runs = [makeRun({ status: 'running' })];
    const { container } = render(<WorkspaceRunHistory runs={runs} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows completed runs', () => {
    const runs = [
      makeRun({ id: makeId(1), status: 'completed', completedAt: TS }),
      makeRun({ id: makeId(2), status: 'running' }),
    ];
    render(<WorkspaceRunHistory runs={runs} />);
    expect(screen.getByTestId('workspace-run-history')).toBeTruthy();
    // Only 1 terminal run should be shown
    expect(screen.getAllByTestId('run-status-badge')).toHaveLength(1);
  });
});
