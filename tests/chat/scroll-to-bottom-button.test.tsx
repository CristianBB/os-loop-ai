import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { ScrollToBottomButton } from '@/components/chat/scroll-to-bottom-button';

describe('ScrollToBottomButton', () => {
  it('renders when visible is true', () => {
    render(<ScrollToBottomButton visible={true} onClick={() => {}} />);
    expect(screen.getByRole('button', { name: /scroll to bottom/i })).toBeInTheDocument();
  });

  it('does not render when visible is false', () => {
    render(<ScrollToBottomButton visible={false} onClick={() => {}} />);
    expect(screen.queryByRole('button', { name: /scroll to bottom/i })).not.toBeInTheDocument();
  });

  it('calls onClick when clicked', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<ScrollToBottomButton visible={true} onClick={onClick} />);

    await user.click(screen.getByRole('button', { name: /scroll to bottom/i }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});
