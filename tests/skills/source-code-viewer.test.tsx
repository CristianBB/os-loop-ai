import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SourceCodeViewer } from '@/components/skills/source-code-viewer';

const SAMPLE_SOURCE = `export async function execute(args, host) {
  const response = await host.fetch('https://api.example.com/data');
  return { result: response.body };
}`;

describe('SourceCodeViewer', () => {
  it('renders source code with line numbers', () => {
    render(<SourceCodeViewer source={SAMPLE_SOURCE} />);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText(/export async function execute/)).toBeInTheDocument();
  });

  it('renders title when provided', () => {
    render(<SourceCodeViewer source={SAMPLE_SOURCE} title="Module Source" />);
    expect(screen.getByText('Module Source')).toBeInTheDocument();
  });

  it('shows expand button', () => {
    render(<SourceCodeViewer source={SAMPLE_SOURCE} />);
    expect(screen.getByRole('button', { name: /expand/i })).toBeInTheDocument();
  });

  it('opens full-screen modal when expand is clicked', async () => {
    const user = userEvent.setup();
    render(<SourceCodeViewer source={SAMPLE_SOURCE} title="Module Source" />);

    await user.click(screen.getByRole('button', { name: /expand/i }));

    const modal = screen.getByRole('dialog');
    expect(modal).toBeInTheDocument();
    expect(modal.textContent).toContain('export async function execute');
  });

  it('closes modal when close button is clicked', async () => {
    const user = userEvent.setup();
    render(<SourceCodeViewer source={SAMPLE_SOURCE} title="Module Source" />);

    await user.click(screen.getByRole('button', { name: /expand/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /close/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders gracefully with empty source', () => {
    const { container } = render(<SourceCodeViewer source="" />);
    expect(container.querySelector('pre')).toBeInTheDocument();
  });

  it('renders correct number of line numbers for multi-line source', () => {
    const tenLines = Array.from({ length: 10 }, (_, i) => `line ${i + 1}`).join('\n');
    render(<SourceCodeViewer source={tenLines} />);
    expect(screen.getByText('10')).toBeInTheDocument();
  });
});
