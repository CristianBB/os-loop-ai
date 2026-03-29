import { describe, it, expect } from 'vitest';
import type {
  BridgeJobSummary,
  BridgeJobDetail,
  BridgeJobListResponse,
  BridgeJobKind,
  BridgeJobStatus,
} from '@/lib/bridge/contracts/jobs';

describe('Bridge job contract types', () => {
  it('BridgeJobKind covers all variants matching Porto wire format (snake_case)', () => {
    const kinds: BridgeJobKind[] = ['install', 'command', 'tool_run'];
    expect(kinds).toHaveLength(3);
    expect(new Set(kinds).size).toBe(3);
  });

  it('BridgeJobStatus covers all variants matching Porto wire format (lowercase)', () => {
    const statuses: BridgeJobStatus[] = [
      'queued', 'running', 'completed', 'failed', 'terminated', 'recovering', 'unknown',
    ];
    expect(statuses).toHaveLength(7);
    expect(new Set(statuses).size).toBe(7);
  });

  it('BridgeJobSummary matches Porto serialized shape', () => {
    const summary: BridgeJobSummary = {
      jobId: 'job-1',
      requestId: 'req-1',
      kind: 'tool_run',
      status: 'running',
      startedAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:01:00Z',
      summary: { command: 'npm install', toolId: 'npm' },
    };
    expect(summary.jobId).toBe('job-1');
    expect(summary.kind).toBe('tool_run');
    expect(summary.summary.toolId).toBe('npm');
  });

  it('BridgeJobDetail extends summary with detail fields', () => {
    const json = {
      jobId: 'job-1',
      requestId: 'req-1',
      kind: 'command' as const,
      status: 'completed' as const,
      startedAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:01:00Z',
      finishedAt: '2026-01-01T00:01:00Z',
      summary: { command: 'ls -la', toolId: null },
      exitCode: 0,
      stdout: 'total 42\n',
      stderr: '',
      failureReason: null,
      recoveryHint: null,
      partialOutput: false,
    };
    const detail: BridgeJobDetail = json;
    expect(detail.exitCode).toBe(0);
    expect(detail.stdout).toBe('total 42\n');
    expect(detail.finishedAt).toBe('2026-01-01T00:01:00Z');
  });

  it('BridgeJobListResponse wraps array of summaries', () => {
    const response: BridgeJobListResponse = {
      jobs: [
        {
          jobId: 'j1',
          requestId: 'r1',
          kind: 'install',
          status: 'completed',
          startedAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:30Z',
          summary: { command: 'brew install node', toolId: 'node' },
        },
      ],
      activeJobs: 0,
      maxConcurrentJobs: 4,
    };
    expect(response.jobs).toHaveLength(1);
    expect(response.jobs[0].kind).toBe('install');
  });

  it('BridgeJobStatus values are lowercase to match Porto #[serde(rename_all = "lowercase")]', () => {
    // Porto serializes RunStatus with serde rename_all = "lowercase"
    const portoWireStatuses = ['queued', 'running', 'completed', 'failed', 'terminated', 'recovering', 'unknown'];
    const tsStatuses: BridgeJobStatus[] = ['queued', 'running', 'completed', 'failed', 'terminated', 'recovering', 'unknown'];
    expect(tsStatuses).toEqual(portoWireStatuses);
  });

  it('BridgeJobKind values are snake_case to match Porto #[serde(rename_all = "snake_case")]', () => {
    // Porto serializes RunKind with serde rename_all = "snake_case"
    const portoWireKinds = ['install', 'command', 'tool_run'];
    const tsKinds: BridgeJobKind[] = ['install', 'command', 'tool_run'];
    expect(tsKinds).toEqual(portoWireKinds);
  });
});
