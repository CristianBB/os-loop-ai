import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { RuntimeEvent, UUIDv7, IsoDateString } from '@/types';
import { ActivityTimeline } from '@/components/observability/activity-timeline';

function makeEvent(type: string, timestamp: string, payload: Record<string, unknown> = {}): RuntimeEvent {
  return {
    eventId: `01942e8f-8e3a-7000-8000-${String(Math.random()).slice(2, 14)}` as UUIDv7,
    runId: '01942e8f-8e3a-7000-8000-000000000201' as UUIDv7,
    timestamp: timestamp as IsoDateString,
    type,
    payload,
  } as RuntimeEvent;
}

describe('ActivityTimeline', () => {
  it('renders events using RuntimeActivityCard', () => {
    const events = [
      makeEvent('thinking.started', '2025-01-15T10:30:00.000Z'),
      makeEvent('tool.started', '2025-01-15T10:30:05.000Z', {
        toolId: 'web_search',
        toolName: 'Web Search',
        args: { query: 'test' },
      }),
    ];

    render(<ActivityTimeline events={events} />);

    expect(screen.getByText('Thinking')).toBeDefined();
    expect(screen.getByText('Web Search')).toBeDefined();
  });

  it('shows timestamps between events', () => {
    const events = [
      makeEvent('thinking.started', '2025-01-15T10:30:00.000Z'),
      makeEvent('thinking.completed', '2025-01-15T10:30:05.000Z'),
    ];

    const { container } = render(<ActivityTimeline events={events} />);

    // Each event should have a timestamp label rendered
    const timeLabels = container.querySelectorAll('[data-testid="timeline-event"]');
    expect(timeLabels).toHaveLength(2);
    // Verify timestamps are present (locale-independent check)
    const textContent = container.textContent ?? '';
    expect(textContent).toContain('30');
    expect(textContent).toContain('00');
  });

  it('handles empty event list', () => {
    const { container } = render(<ActivityTimeline events={[]} />);

    expect(screen.getByText('No events to display')).toBeDefined();
    expect(container.querySelectorAll('[data-testid="timeline-event"]')).toHaveLength(0);
  });
});
