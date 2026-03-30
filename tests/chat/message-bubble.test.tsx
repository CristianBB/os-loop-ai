import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { MessageBubble, StreamingBubble } from '@/components/chat/message-bubble';
import { makeMessage } from './chat-test-helpers';

const TABLE_MD = `| Project | Status |
|---|---|
| Alpha | Active |
| Beta | Done |`;

describe('MessageBubble', () => {
  it('renders markdown tables as HTML table elements', () => {
    const msg = makeMessage({
      role: 'assistant',
      contentBlocks: [{ type: 'text', text: TABLE_MD }],
    });

    const { container } = render(<MessageBubble message={msg} />);

    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(screen.getByText('Alpha')).toBeDefined();
    expect(screen.getByText('Beta')).toBeDefined();
    expect(screen.getByText('Active')).toBeDefined();
    expect(screen.getByText('Done')).toBeDefined();
  });

  it('renders markdown tables with horizontal overflow wrapper', () => {
    const msg = makeMessage({
      role: 'assistant',
      contentBlocks: [{ type: 'text', text: TABLE_MD }],
    });

    const { container } = render(<MessageBubble message={msg} />);

    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    const wrapper = table!.closest('.overflow-x-auto');
    expect(wrapper).not.toBeNull();
  });
});

describe('StreamingBubble', () => {
  it('renders markdown tables as HTML table elements', () => {
    const { container } = render(<StreamingBubble text={TABLE_MD} />);

    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(screen.getByText('Project')).toBeDefined();
    expect(screen.getByText('Status')).toBeDefined();
  });
});
