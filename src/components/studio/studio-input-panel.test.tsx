import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StudioInputPanel } from './studio-input-panel';
import type { UserInputRequest } from '@/types/workspace-run';
import type { UUIDv7, IsoDateString } from '@/types/common';

function buildRequest(overrides?: Partial<UserInputRequest>): UserInputRequest {
  return {
    id: '019000aa-0000-7000-8000-000000000010' as UUIDv7,
    workspaceId: '019000aa-0000-7000-8000-000000000001' as UUIDv7,
    runId: '019000aa-0000-7000-8000-000000000002' as UUIDv7,
    skillId: '019000aa-0000-7000-8000-000000000003' as UUIDv7,
    title: 'Test Request',
    message: 'Please answer',
    inputSchema: {},
    status: 'pending',
    answeredAt: null,
    response: null,
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

describe('StudioInputPanel', () => {
  it('renders nothing when no pending requests', () => {
    const { container } = render(
      <StudioInputPanel requests={[]} onAnswer={vi.fn()} onCancel={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when all requests are answered', () => {
    const request = buildRequest({ status: 'answered' });
    const { container } = render(
      <StudioInputPanel requests={[request]} onAnswer={vi.fn()} onCancel={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('detects gate decision schema and renders GateDecisionPanel', () => {
    const request = buildRequest({
      title: 'Approve Phase',
      inputSchema: {
        type: 'object',
        properties: {
          decision: { type: 'string', enum: ['approve', 'reject', 'revise'] },
          feedback: { type: 'string' },
        },
        required: ['decision'],
      },
    });
    render(<StudioInputPanel requests={[request]} onAnswer={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByTestId('gate-decision-panel')).toBeInTheDocument();
    expect(screen.getByTestId('gate-btn-approve')).toBeInTheDocument();
  });

  it('renders fallback input for non-gate schemas', () => {
    const request = buildRequest({
      title: 'Provide Details',
      inputSchema: {
        type: 'object',
        properties: {
          projectName: { type: 'string', description: 'Project name' },
        },
      },
    });
    render(<StudioInputPanel requests={[request]} onAnswer={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByTestId('fallback-input-panel')).toBeInTheDocument();
    expect(screen.getByText('Provide Details')).toBeInTheDocument();
  });

  it('renders multiple pending requests', () => {
    const req1 = buildRequest({
      id: '019000aa-0000-7000-8000-000000000011' as UUIDv7,
      title: 'Approve Discovery',
      inputSchema: {
        type: 'object',
        properties: {
          decision: { type: 'string', enum: ['approve', 'reject', 'revise'] },
        },
      },
    });
    const req2 = buildRequest({
      id: '019000aa-0000-7000-8000-000000000012' as UUIDv7,
      title: 'Provide Info',
      inputSchema: {
        type: 'object',
        properties: { info: { type: 'string' } },
      },
    });
    render(<StudioInputPanel requests={[req1, req2]} onAnswer={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByText('Approve Discovery')).toBeInTheDocument();
    expect(screen.getByText('Provide Info')).toBeInTheDocument();
  });
});
