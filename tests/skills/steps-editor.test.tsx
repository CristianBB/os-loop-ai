import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StepsEditor } from '@/components/skills/steps-editor';
import type { SkillStep } from '@/types';

describe('StepsEditor', () => {
  const onChange = vi.fn();

  it('renders step list with type labels', () => {
    const steps: SkillStep[] = [
      { type: 'tool_call', toolId: 'test-tool', args: {} },
      { type: 'return', value: 'done' },
    ];
    render(<StepsEditor steps={steps} onChange={onChange} />);

    expect(screen.getByText('tool_call')).toBeInTheDocument();
    // "return" appears in both the step type label and "Return Value" label
    const returnLabels = screen.getAllByText(/return/i);
    expect(returnLabels.length).toBeGreaterThanOrEqual(1);
  });

  it('adding a step calls onChange with new step', async () => {
    const steps: SkillStep[] = [];
    const user = userEvent.setup();

    render(<StepsEditor steps={steps} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: /add step/i }));
    await user.click(screen.getByText('return'));

    expect(onChange).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ type: 'return' })]),
    );
  });

  it('removing a step calls onChange without that step', async () => {
    const steps: SkillStep[] = [
      { type: 'return', value: 'done' },
    ];
    const user = userEvent.setup();

    render(<StepsEditor steps={steps} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: /remove/i }));

    expect(onChange).toHaveBeenCalledWith([]);
  });
});
