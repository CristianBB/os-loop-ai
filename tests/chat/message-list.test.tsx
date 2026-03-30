import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { MessageList } from '@/components/chat/message-list';
import { makeMessage } from './chat-test-helpers';

describe('MessageList', () => {
  beforeEach(() => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  it('renders messages', () => {
    const messages = [
      makeMessage({ role: 'user', contentBlocks: [{ type: 'text', text: 'Hello' }] }),
      makeMessage({ role: 'assistant', contentBlocks: [{ type: 'text', text: 'Hi there' }] }),
    ];

    render(<MessageList messages={messages} pendingText="" isStreaming={false} />);

    expect(screen.getByText('Hello')).toBeInTheDocument();
    expect(screen.getByText('Hi there')).toBeInTheDocument();
  });

  it('renders the scroll-to-bottom button container', () => {
    const messages = [
      makeMessage({ role: 'user', contentBlocks: [{ type: 'text', text: 'Hello' }] }),
    ];

    render(<MessageList messages={messages} pendingText="" isStreaming={false} />);

    // By default isAtBottom is true, so button should not be visible
    expect(screen.queryByRole('button', { name: /scroll to bottom/i })).not.toBeInTheDocument();
  });

  it('calls scrollIntoView when messages change', () => {
    const scrollIntoViewMock = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    const messages = [
      makeMessage({ role: 'user', contentBlocks: [{ type: 'text', text: 'Hello' }] }),
    ];

    const { rerender } = render(
      <MessageList messages={messages} pendingText="" isStreaming={false} />,
    );

    const newMessages = [
      ...messages,
      makeMessage({ role: 'assistant', contentBlocks: [{ type: 'text', text: 'Hi' }] }),
    ];

    rerender(
      <MessageList messages={newMessages} pendingText="" isStreaming={false} />,
    );

    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth' });
  });
});
