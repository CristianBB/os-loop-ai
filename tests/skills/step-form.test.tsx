import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StepForm } from '@/components/skills/step-form';
import type { SkillStep } from '@/types';

describe('StepForm', () => {
  const onChange = vi.fn();

  it('tool_call step shows toolId and args fields', () => {
    const step: SkillStep = { type: 'tool_call', toolId: 'my-tool', args: {} };
    render(<StepForm step={step} onChange={onChange} />);
    expect(screen.getByLabelText(/tool id/i)).toBeInTheDocument();
    expect((screen.getByLabelText(/tool id/i) as HTMLInputElement).value).toBe('my-tool');
    expect(screen.getByLabelText(/args/i)).toBeInTheDocument();
  });

  it('llm_call step shows prompt, model, temperature fields', () => {
    const step: SkillStep = { type: 'llm_call', prompt: 'Hello', model: 'gpt-4', temperature: 0.7 };
    render(<StepForm step={step} onChange={onChange} />);
    expect(screen.getByLabelText(/prompt/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/model/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/temperature/i)).toBeInTheDocument();
  });

  it('condition step shows expression field', () => {
    const step: SkillStep = {
      type: 'condition',
      expression: '$lastResult',
      ifTrue: [{ type: 'return', value: 'yes' }],
      ifFalse: [{ type: 'return', value: 'no' }],
    };
    render(<StepForm step={step} onChange={onChange} />);
    expect(screen.getByLabelText(/expression/i)).toBeInTheDocument();
  });

  it('loop step shows collection, itemVar fields', () => {
    const step: SkillStep = {
      type: 'loop',
      collection: '$items',
      itemVar: '$item',
      body: [{ type: 'return', value: '$item' }],
      maxIterations: 100,
    };
    render(<StepForm step={step} onChange={onChange} />);
    expect(screen.getByLabelText(/collection/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/item variable/i)).toBeInTheDocument();
  });

  it('invoke_skill step shows skillId field', () => {
    const step: SkillStep = { type: 'invoke_skill', skillId: 'other-skill', args: {} };
    render(<StepForm step={step} onChange={onChange} />);
    expect(screen.getByLabelText(/skill id/i)).toBeInTheDocument();
  });

  it('return step shows value field', () => {
    const step: SkillStep = { type: 'return', value: 'done' };
    render(<StepForm step={step} onChange={onChange} />);
    expect(screen.getByLabelText(/return value/i)).toBeInTheDocument();
  });

  it('editing toolId triggers onChange', async () => {
    const step: SkillStep = { type: 'tool_call', toolId: 'old-tool', args: {} };
    const user = userEvent.setup();

    render(<StepForm step={step} onChange={onChange} />);

    const input = screen.getByLabelText(/tool id/i);
    await user.clear(input);
    await user.type(input, 'new-tool');
    await user.tab();

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'tool_call', toolId: 'new-tool' }),
    );
  });
});
