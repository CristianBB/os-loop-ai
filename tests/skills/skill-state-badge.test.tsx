import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SkillStateBadge } from '@/components/skills/skill-state-badge';
import type { SkillLifecycleState } from '@/types';

const states: Array<{ state: SkillLifecycleState; label: string; colorClass: string }> = [
  { state: 'draft', label: 'Draft', colorClass: 'bg-gray' },
  { state: 'validating', label: 'Validating', colorClass: 'bg-blue' },
  { state: 'validation_failed', label: 'Validation Failed', colorClass: 'bg-red' },
  { state: 'ready', label: 'Ready', colorClass: 'bg-green' },
  { state: 'installed', label: 'Installed', colorClass: 'bg-green' },
  { state: 'configured', label: 'Configured', colorClass: 'bg-green' },
  { state: 'disabled', label: 'Disabled', colorClass: 'bg-yellow' },
  { state: 'incompatible', label: 'Incompatible', colorClass: 'bg-red' },
  { state: 'update_available', label: 'Update Available', colorClass: 'bg-orange' },
];

describe('SkillStateBadge', () => {
  for (const { state, label } of states) {
    it(`renders "${label}" for state "${state}"`, () => {
      render(<SkillStateBadge state={state} />);
      expect(screen.getByText(label)).toBeInTheDocument();
    });
  }

  it('applies appropriate color classes', () => {
    const { container } = render(<SkillStateBadge state="validation_failed" />);
    const badge = container.firstElementChild;
    expect(badge?.className).toContain('bg-red');
  });

  it('applies green color for installed state', () => {
    const { container } = render(<SkillStateBadge state="installed" />);
    const badge = container.firstElementChild;
    expect(badge?.className).toContain('bg-green');
  });

  it('applies yellow color for disabled state', () => {
    const { container } = render(<SkillStateBadge state="disabled" />);
    const badge = container.firstElementChild;
    expect(badge?.className).toContain('bg-yellow');
  });
});
