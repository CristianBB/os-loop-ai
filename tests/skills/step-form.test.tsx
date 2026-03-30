import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModuleSourceEditor } from '@/components/skills/step-form';

describe('ModuleSourceEditor (re-exported from step-form)', () => {
  const onChange = vi.fn();

  it('renders the module source textarea', () => {
    render(<ModuleSourceEditor moduleSource="export async function execute() { return {}; }" onChange={onChange} />);
    expect(screen.getByLabelText(/typescript module/i)).toBeInTheDocument();
  });

  it('displays the provided module source', () => {
    const source = 'export async function execute(args, host) { return { result: "ok" }; }';
    render(<ModuleSourceEditor moduleSource={source} onChange={onChange} />);
    const textarea = screen.getByLabelText(/typescript module/i) as HTMLTextAreaElement;
    expect(textarea.value).toBe(source);
  });

  it('calls onChange on blur when content changes', async () => {
    const user = userEvent.setup();
    render(<ModuleSourceEditor moduleSource="" onChange={onChange} />);

    const textarea = screen.getByLabelText(/typescript module/i);
    await user.type(textarea, 'new content');
    await user.tab();

    expect(onChange).toHaveBeenCalledWith('new content');
  });

  it('displays line count', () => {
    const source = 'line1\nline2\nline3';
    render(<ModuleSourceEditor moduleSource={source} onChange={onChange} />);
    expect(screen.getByText('3 lines')).toBeInTheDocument();
  });
});
