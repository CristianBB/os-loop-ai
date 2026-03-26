import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RuntimeActivityCard } from '@/components/chat/runtime-activity-card';
import { makeRuntimeEvent } from './chat-test-helpers';

describe('RuntimeActivityCard', () => {
  it('thinking state renders pulsing indicator', () => {
    const event = makeRuntimeEvent('thinking.started', {});
    render(<RuntimeActivityCard event={event} />);
    expect(screen.getByText('Thinking')).toBeInTheDocument();
  });

  it('tool execution renders tool name', () => {
    const event = makeRuntimeEvent('tool.started', {
      toolId: 'web_search',
      toolName: 'web_search',
      args: { query: 'test' },
    });
    render(<RuntimeActivityCard event={event} />);
    expect(screen.getByText('web_search')).toBeInTheDocument();
  });

  it('skill execution renders skill name', () => {
    const event = makeRuntimeEvent('skill.started', {
      skillId: 'summarize',
      skillName: 'summarize',
    });
    render(<RuntimeActivityCard event={event} />);
    expect(screen.getByText('summarize')).toBeInTheDocument();
  });

  it('marketplace activity renders search query', () => {
    const event = makeRuntimeEvent('marketplace.search.started', {
      query: 'summarization',
    });
    render(<RuntimeActivityCard event={event} />);
    expect(screen.getByText('summarization')).toBeInTheDocument();
  });

  it('approval waiting renders action and option badges when no handlers provided', () => {
    const event = makeRuntimeEvent('approval.requested', {
      requestId: '01942e8f-8e3a-7000-8000-000000000099',
      action: 'modify user model',
      reason: 'Policy requires approval',
      options: ['approve', 'deny'],
    });
    render(<RuntimeActivityCard event={event} />);
    expect(screen.getByText('modify user model')).toBeInTheDocument();
    expect(screen.getByText('approve')).toBeInTheDocument();
    expect(screen.getByText('deny')).toBeInTheDocument();
  });

  it('approval waiting renders functional buttons when handlers are provided', () => {
    const onApprove = vi.fn();
    const onDeny = vi.fn();
    const event = makeRuntimeEvent('approval.requested', {
      requestId: '01942e8f-8e3a-7000-8000-000000000099',
      action: 'modify user model',
      reason: 'Policy requires approval',
      options: ['approve', 'deny'],
    });
    render(<RuntimeActivityCard event={event} onApprove={onApprove} onDeny={onDeny} />);
    expect(screen.getByText('modify user model')).toBeInTheDocument();

    screen.getByRole('button', { name: 'Approve' }).click();
    expect(onApprove).toHaveBeenCalledWith('01942e8f-8e3a-7000-8000-000000000099');

    screen.getByRole('button', { name: 'Deny' }).click();
    expect(onDeny).toHaveBeenCalledWith('01942e8f-8e3a-7000-8000-000000000099');
  });

  it('assistant message delta renders nothing (content shown in chat view)', () => {
    const event = makeRuntimeEvent('assistant.message.delta', {
      messageId: '01942e8f-8e3a-7000-8000-000000000001',
      content: 'Hello world',
    });
    const { container } = render(<RuntimeActivityCard event={event} />);
    expect(container.textContent).toBe('');
  });

  it('tool.completed renders tool name and result payload', () => {
    const event = makeRuntimeEvent('tool.completed', {
      toolId: 'skill_execute',
      toolName: 'skill_execute',
      result: { emails: [{ subject: 'Hello' }] },
      duration: 42,
    });
    render(<RuntimeActivityCard event={event} />);
    expect(screen.getByText('skill_execute')).toBeInTheDocument();
    expect(screen.getByText(/42ms/)).toBeInTheDocument();
    expect(screen.getByText(/"emails"/)).toBeInTheDocument();
  });

  it('skill.completed renders result payload', () => {
    const event = makeRuntimeEvent('skill.completed', {
      skillId: 'gmail-reader',
      result: { count: 5 },
      duration: 100,
    });
    render(<RuntimeActivityCard event={event} />);
    expect(screen.getByText('Skill completed')).toBeInTheDocument();
    expect(screen.getByText(/100ms/)).toBeInTheDocument();
    expect(screen.getByText(/"count"/)).toBeInTheDocument();
  });

  it('tool.completed handles null result gracefully', () => {
    const event = makeRuntimeEvent('tool.completed', {
      toolId: 'some_tool',
      toolName: 'some_tool',
      result: null,
      duration: 5,
    });
    render(<RuntimeActivityCard event={event} />);
    expect(screen.getByText('some_tool')).toBeInTheDocument();
  });

  it('approval.requested with mcpServerProposal renders MCP server proposal card', () => {
    const onApprove = vi.fn();
    const onDeny = vi.fn();
    const event = makeRuntimeEvent('approval.requested', {
      requestId: '01942e8f-8e3a-7000-8000-000000000099',
      action: 'mcp_request_add_server: {"name":"Google Cloud"}',
      reason: 'Agent-requested MCP server addition requires approval',
      options: ['approve', 'deny'],
      gatedAction: {
        toolCallId: 'tc-1',
        toolName: 'mcp_request_add_server',
        args: { name: 'Google Cloud', url: 'https://mcp.gcloud.com', transportType: 'streamable-http', reason: 'Need Cloud Run access' },
        mcpServerProposal: {
          name: 'Google Cloud',
          url: 'https://mcp.gcloud.com',
          transportType: 'streamable-http',
          reason: 'Need Cloud Run access',
        },
      },
    });
    render(<RuntimeActivityCard event={event} onApprove={onApprove} onDeny={onDeny} />);

    expect(screen.getByText('Add MCP Server')).toBeInTheDocument();
    expect(screen.getByText('Google Cloud')).toBeInTheDocument();
    expect(screen.getByText('https://mcp.gcloud.com')).toBeInTheDocument();
    expect(screen.getByText('streamable-http')).toBeInTheDocument();
    expect(screen.getByText('Need Cloud Run access')).toBeInTheDocument();

    screen.getByRole('button', { name: 'Approve' }).click();
    expect(onApprove).toHaveBeenCalledWith('01942e8f-8e3a-7000-8000-000000000099');

    screen.getByRole('button', { name: 'Deny' }).click();
    expect(onDeny).toHaveBeenCalledWith('01942e8f-8e3a-7000-8000-000000000099');
  });

  it('approval.requested without mcpServerProposal renders generic approval card', () => {
    const event = makeRuntimeEvent('approval.requested', {
      requestId: '01942e8f-8e3a-7000-8000-000000000099',
      action: 'some_tool: args',
      reason: 'Policy requires approval',
      options: ['approve', 'deny'],
      gatedAction: {
        toolCallId: 'tc-1',
        toolName: 'some_tool',
        args: {},
      },
    });
    render(<RuntimeActivityCard event={event} />);
    expect(screen.queryByText('Add MCP Server')).not.toBeInTheDocument();
    expect(screen.getByText('some_tool: args')).toBeInTheDocument();
  });
});
