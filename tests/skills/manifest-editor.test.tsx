import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ManifestEditor } from '@/components/skills/manifest-editor';
import { makeSkillManifest } from './skill-store-test-helpers';
import type { SkillManifest } from '@/types';

describe('ManifestEditor', () => {
  const onChange = vi.fn();

  it('renders capabilities as comma-separated value', () => {
    const manifest = makeSkillManifest({ capabilities: ['search', 'summarize'] });
    render(<ManifestEditor manifest={manifest} onChange={onChange} />);

    const input = screen.getByLabelText(/capabilities/i);
    expect((input as HTMLInputElement).value).toBe('search, summarize');
  });

  it('adding a capability updates manifest', async () => {
    const manifest = makeSkillManifest({ capabilities: ['search'] });
    const user = userEvent.setup();

    render(<ManifestEditor manifest={manifest} onChange={onChange} />);

    const input = screen.getByLabelText(/capabilities/i);
    await user.clear(input);
    await user.type(input, 'search, summarize');
    await user.tab();

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        capabilities: ['search', 'summarize'],
      }),
    );
  });

  it('renders permissions list', () => {
    const manifest = makeSkillManifest({
      permissions: [{ kind: 'network', scope: 'api.example.com', description: 'API access' }],
    });
    render(<ManifestEditor manifest={manifest} onChange={onChange} />);

    // 'network' appears as selected option text
    expect(screen.getByText(/network/i)).toBeInTheDocument();
    // scope appears as input value, not text content
    expect(screen.getByDisplayValue('api.example.com')).toBeInTheDocument();
  });

  it('renders input schema textarea', () => {
    const manifest = makeSkillManifest();
    render(<ManifestEditor manifest={manifest} onChange={onChange} />);

    expect(screen.getByLabelText(/input schema/i)).toBeInTheDocument();
  });
});
