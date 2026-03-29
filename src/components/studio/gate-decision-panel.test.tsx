import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GateDecisionPanel } from './gate-decision-panel';
import type { UserInputRequest } from '@/types/workspace-run';
import type { UUIDv7, IsoDateString } from '@/types/common';

function buildGateRequest(overrides?: Partial<UserInputRequest>): UserInputRequest {
  return {
    id: '019000aa-0000-7000-8000-000000000010' as UUIDv7,
    workspaceId: '019000aa-0000-7000-8000-000000000001' as UUIDv7,
    runId: '019000aa-0000-7000-8000-000000000002' as UUIDv7,
    skillId: '019000aa-0000-7000-8000-000000000003' as UUIDv7,
    title: 'Approve Discovery Phase',
    message: 'Review the discovery artifacts and decide how to proceed.',
    inputSchema: {
      type: 'object',
      properties: {
        decision: {
          type: 'string',
          enum: ['approve', 'reject', 'revise'],
        },
        feedback: { type: 'string' },
      },
      required: ['decision'],
    },
    status: 'pending',
    answeredAt: null,
    response: null,
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

describe('GateDecisionPanel', () => {
  it('renders request title and message', () => {
    const request = buildGateRequest();
    render(<GateDecisionPanel request={request} onAnswer={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByText('Approve Discovery Phase')).toBeInTheDocument();
    expect(screen.getByText('Review the discovery artifacts and decide how to proceed.')).toBeInTheDocument();
  });

  it('renders all five gate decision buttons', () => {
    const request = buildGateRequest();
    render(<GateDecisionPanel request={request} onAnswer={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByTestId('gate-btn-approve')).toBeInTheDocument();
    expect(screen.getByTestId('gate-btn-revise')).toBeInTheDocument();
    expect(screen.getByTestId('gate-btn-reject')).toBeInTheDocument();
    expect(screen.getByTestId('gate-btn-pause')).toBeInTheDocument();
    expect(screen.getByTestId('gate-btn-cancel')).toBeInTheDocument();
  });

  it('calls onAnswer with approve decision when clicking Approve', async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn();
    const request = buildGateRequest();
    render(<GateDecisionPanel request={request} onAnswer={onAnswer} onCancel={vi.fn()} />);

    await user.click(screen.getByTestId('gate-btn-approve'));

    expect(onAnswer).toHaveBeenCalledWith(request.id, { decision: 'approve', feedback: '' });
  });

  it('shows feedback textarea when clicking Revise', async () => {
    const user = userEvent.setup();
    const request = buildGateRequest();
    render(<GateDecisionPanel request={request} onAnswer={vi.fn()} onCancel={vi.fn()} />);

    await user.click(screen.getByTestId('gate-btn-revise'));

    expect(screen.getByPlaceholderText('Describe what to revise...')).toBeInTheDocument();
  });

  it('shows feedback textarea when clicking Reject', async () => {
    const user = userEvent.setup();
    const request = buildGateRequest();
    render(<GateDecisionPanel request={request} onAnswer={vi.fn()} onCancel={vi.fn()} />);

    await user.click(screen.getByTestId('gate-btn-reject'));

    expect(screen.getByPlaceholderText('Explain why this was rejected...')).toBeInTheDocument();
  });

  it('calls onAnswer with revise decision and feedback', async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn();
    const request = buildGateRequest();
    render(<GateDecisionPanel request={request} onAnswer={onAnswer} onCancel={vi.fn()} />);

    await user.click(screen.getByTestId('gate-btn-revise'));
    await user.type(screen.getByPlaceholderText('Describe what to revise...'), 'Add mobile timeline');
    await user.click(screen.getByTestId('gate-submit'));

    expect(onAnswer).toHaveBeenCalledWith(request.id, { decision: 'revise', feedback: 'Add mobile timeline' });
  });

  it('calls onAnswer with reject decision and feedback', async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn();
    const request = buildGateRequest();
    render(<GateDecisionPanel request={request} onAnswer={onAnswer} onCancel={vi.fn()} />);

    await user.click(screen.getByTestId('gate-btn-reject'));
    await user.type(screen.getByPlaceholderText('Explain why this was rejected...'), 'Missing competitive analysis');
    await user.click(screen.getByTestId('gate-submit'));

    expect(onAnswer).toHaveBeenCalledWith(request.id, { decision: 'reject', feedback: 'Missing competitive analysis' });
  });

  it('calls onAnswer with pause decision when clicking Pause', async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn();
    const request = buildGateRequest();
    render(<GateDecisionPanel request={request} onAnswer={onAnswer} onCancel={vi.fn()} />);

    await user.click(screen.getByTestId('gate-btn-pause'));

    expect(onAnswer).toHaveBeenCalledWith(request.id, { decision: 'pause', feedback: '' });
  });

  it('calls onAnswer with cancel decision when clicking Cancel', async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn();
    const request = buildGateRequest();
    render(<GateDecisionPanel request={request} onAnswer={onAnswer} onCancel={vi.fn()} />);

    await user.click(screen.getByTestId('gate-btn-cancel'));

    expect(onAnswer).toHaveBeenCalledWith(request.id, { decision: 'cancel', feedback: '' });
  });

  it('returns to main buttons when clicking Back from feedback mode', async () => {
    const user = userEvent.setup();
    const request = buildGateRequest();
    render(<GateDecisionPanel request={request} onAnswer={vi.fn()} onCancel={vi.fn()} />);

    await user.click(screen.getByTestId('gate-btn-revise'));
    expect(screen.getByPlaceholderText('Describe what to revise...')).toBeInTheDocument();

    await user.click(screen.getByTestId('gate-cancel'));
    expect(screen.getByTestId('gate-btn-approve')).toBeInTheDocument();
  });
});
