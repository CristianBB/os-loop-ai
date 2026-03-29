import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreateStudioDialog } from './create-studio-dialog';

describe('CreateStudioDialog', () => {
  const defaultProps = {
    skillId: 'skill-123',
    open: true,
    onOpenChange: vi.fn(),
    onCreateWorkspace: vi.fn().mockResolvedValue({ id: 'ws-1' }),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when not open', () => {
    const { container } = render(
      <CreateStudioDialog {...defaultProps} open={false} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders the dialog title', () => {
    render(<CreateStudioDialog {...defaultProps} />);
    expect(screen.getByText('Create Product Studio')).toBeInTheDocument();
  });

  it('renders studio name, project name, and project description fields', () => {
    render(<CreateStudioDialog {...defaultProps} />);
    expect(screen.getByLabelText('Studio Name')).toBeInTheDocument();
    expect(screen.getByLabelText('First Project Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Project Description')).toBeInTheDocument();
  });

  it('disables create button when required fields are empty', () => {
    render(<CreateStudioDialog {...defaultProps} />);
    expect(screen.getByTestId('create-studio-submit')).toBeDisabled();
  });

  it('calls onCreateWorkspace with correct params on submit', async () => {
    const user = userEvent.setup();
    render(<CreateStudioDialog {...defaultProps} />);

    await user.type(screen.getByLabelText('Studio Name'), 'My Studio');
    await user.type(screen.getByLabelText('First Project Name'), 'Alpha');
    await user.type(screen.getByLabelText('Project Description'), 'A great product');

    await user.click(screen.getByTestId('create-studio-submit'));

    expect(defaultProps.onCreateWorkspace).toHaveBeenCalledTimes(1);
    const call = defaultProps.onCreateWorkspace.mock.calls[0][0];
    expect(call.name).toBe('My Studio');
    expect(call.skillId).toBe('skill-123');
    expect(call.state).toBeDefined();
    expect(call.state.studioName).toBe('My Studio');
    expect(call.state.projects).toHaveLength(1);
    expect(call.state.projects[0].name).toBe('Alpha');
    expect(call.state.projects[0].description).toBe('A great product');
    expect(call.state.projects[0].currentPhase).toBe('discovery');
  });

  it('adds a code project entry', async () => {
    const user = userEvent.setup();
    render(<CreateStudioDialog {...defaultProps} />);

    await user.click(screen.getByTestId('add-code-project'));

    expect(screen.getByPlaceholderText('e.g. my-app-web')).toBeInTheDocument();
  });

  it('calls onOpenChange(false) on cancel', async () => {
    const user = userEvent.setup();
    render(<CreateStudioDialog {...defaultProps} />);

    await user.click(screen.getByText('Cancel'));

    expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
  });
});
