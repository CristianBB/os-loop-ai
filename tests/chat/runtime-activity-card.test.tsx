import { describe, it, expect } from 'vitest';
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

  it('approval waiting renders action and options', () => {
    const event = makeRuntimeEvent('approval.requested', {
      action: 'modify user model',
      reason: 'Policy requires approval',
      options: ['approve', 'deny'],
    });
    render(<RuntimeActivityCard event={event} />);
    expect(screen.getByText('modify user model')).toBeInTheDocument();
    expect(screen.getByText('approve')).toBeInTheDocument();
    expect(screen.getByText('deny')).toBeInTheDocument();
  });

  it('assistant message delta renders nothing (content shown in chat view)', () => {
    const event = makeRuntimeEvent('assistant.message.delta', {
      messageId: '01942e8f-8e3a-7000-8000-000000000001',
      content: 'Hello world',
    });
    const { container } = render(<RuntimeActivityCard event={event} />);
    expect(container.textContent).toBe('');
  });
});
