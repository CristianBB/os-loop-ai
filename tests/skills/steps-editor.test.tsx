import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModuleSourceEditor } from '@/components/skills/steps-editor';

describe('ModuleSourceEditor (re-exported from steps-editor)', () => {
  const onChange = vi.fn();

  it('renders the module source textarea', () => {
    render(<ModuleSourceEditor moduleSource="export async function execute() { return {}; }" onChange={onChange} />);
    expect(screen.getByLabelText(/typescript module/i)).toBeInTheDocument();
  });

  it('shows placeholder text when empty', () => {
    render(<ModuleSourceEditor moduleSource="" onChange={onChange} />);
    const textarea = screen.getByLabelText(/typescript module/i) as HTMLTextAreaElement;
    expect(textarea.placeholder).toContain('Skill module source code');
  });

  it('calls onChange with updated content on blur', async () => {
    const user = userEvent.setup();
    render(<ModuleSourceEditor moduleSource="" onChange={onChange} />);

    const textarea = screen.getByLabelText(/typescript module/i);
    await user.type(textarea, 'updated source');
    await user.tab();

    expect(onChange).toHaveBeenCalledWith('updated source');
  });
});
