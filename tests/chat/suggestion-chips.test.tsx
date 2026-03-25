import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SuggestionChips } from '@/components/chat/suggestion-chips';

describe('SuggestionChips', () => {
  const chips = [
    { label: 'What can you do?', message: 'What can you do?' },
    { label: 'Show my skills', message: 'Show me my installed skills' },
    { label: 'Search marketplace', message: 'Search the marketplace for useful skills' },
  ];

  it('renders all chip labels as buttons', () => {
    render(<SuggestionChips chips={chips} onChipClick={() => {}} />);
    for (const chip of chips) {
      expect(screen.getByRole('button', { name: chip.label })).toBeDefined();
    }
  });

  it('calls onChipClick with the correct message when clicked', () => {
    const onChipClick = vi.fn();
    render(<SuggestionChips chips={chips} onChipClick={onChipClick} />);

    fireEvent.click(screen.getByRole('button', { name: 'What can you do?' }));
    expect(onChipClick).toHaveBeenCalledWith('What can you do?');

    fireEvent.click(screen.getByRole('button', { name: 'Search marketplace' }));
    expect(onChipClick).toHaveBeenCalledWith('Search the marketplace for useful skills');
  });

  it('renders nothing when chips array is empty', () => {
    const { container } = render(<SuggestionChips chips={[]} onChipClick={() => {}} />);
    expect(container.innerHTML).toBe('');
  });

  it('applies custom className', () => {
    const { container } = render(
      <SuggestionChips chips={chips} onChipClick={() => {}} className="my-custom-class" />,
    );
    expect(container.firstElementChild?.classList.contains('my-custom-class')).toBe(true);
  });
});
