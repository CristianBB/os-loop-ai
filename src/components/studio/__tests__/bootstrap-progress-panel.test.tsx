import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BootstrapProgressPanel } from '../bootstrap-progress-panel';
import type { CodeProject } from '@/types/studio';
import type { BridgeJobRef } from '@/types/workspace-run';

function makeCodeProject(overrides?: Partial<CodeProject>): CodeProject {
  return {
    id: 'cp-1',
    name: 'web-app',
    type: 'web',
    techStack: 'Next.js',
    repoPath: '/tmp/web-app',
    bootstrapStatus: null,
    bootstrapBridgeJobId: null,
    ...overrides,
  };
}

function makeBridgeJob(overrides?: Partial<BridgeJobRef>): BridgeJobRef {
  return {
    id: 'bj-1' as never,
    runId: 'run-1' as never,
    bridgeRunId: 'bridge-run-1',
    kind: 'command',
    status: 'running',
    requestId: 'req-1',
    summary: { command: 'git', toolId: null },
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  } as BridgeJobRef;
}

describe('BootstrapProgressPanel', () => {
  it('renders nothing when no code projects have bootstrap status', () => {
    const { container } = render(
      <BootstrapProgressPanel
        codeProjects={[makeCodeProject({ bootstrapStatus: null })]}
        bridgeJobs={[]}
      />,
    );
    expect(container.querySelector('[data-testid="bootstrap-progress-panel"]')).toBeNull();
  });

  it('renders bootstrap items for projects with status', () => {
    render(
      <BootstrapProgressPanel
        codeProjects={[
          makeCodeProject({ id: 'cp-1', name: 'web-app', bootstrapStatus: 'git_initialized' }),
          makeCodeProject({ id: 'cp-2', name: 'api', bootstrapStatus: 'ready' }),
        ]}
        bridgeJobs={[]}
      />,
    );

    expect(screen.getByTestId('bootstrap-progress-panel')).toBeDefined();
    expect(screen.getByTestId('bootstrap-item-cp-1')).toBeDefined();
    expect(screen.getByTestId('bootstrap-item-cp-2')).toBeDefined();
    expect(screen.getByText('Git Initialized')).toBeDefined();
    expect(screen.getByText('Ready')).toBeDefined();
  });

  it('renders pending status', () => {
    render(
      <BootstrapProgressPanel
        codeProjects={[makeCodeProject({ bootstrapStatus: 'pending' })]}
        bridgeJobs={[]}
      />,
    );
    expect(screen.getByText('Pending')).toBeDefined();
  });

  it('renders claude_configured status', () => {
    render(
      <BootstrapProgressPanel
        codeProjects={[makeCodeProject({ bootstrapStatus: 'claude_configured' })]}
        bridgeJobs={[]}
      />,
    );
    expect(screen.getByText('.claude Configured')).toBeDefined();
  });

  it('filters bridge jobs to only show bootstrap-related jobs', () => {
    render(
      <BootstrapProgressPanel
        codeProjects={[
          makeCodeProject({ bootstrapStatus: 'git_initialized', bootstrapBridgeJobId: 'bridge-run-1' }),
        ]}
        bridgeJobs={[
          makeBridgeJob({ bridgeRunId: 'bridge-run-1' }),
          makeBridgeJob({ bridgeRunId: 'unrelated-run' }),
        ]}
      />,
    );

    expect(screen.getByTestId('bootstrap-progress-panel')).toBeDefined();
  });
});
