import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RedirectionControls } from '../redirection-controls';
import type { UserRedirectionAction } from '@/types/studio';

describe('RedirectionControls', () => {
  it('renders nothing when no roadmap and no universal options match', () => {
    // Even without a roadmap, universal options like pause/stop/redefine-phase/pivot show
    const onRedirect = vi.fn();
    render(
      <RedirectionControls
        hasApprovedRoadmap={false}
        isImplementing={false}
        isPaused={false}
        onRedirect={onRedirect}
      />,
    );

    // Should still show universal options
    expect(screen.getByTestId('redirection-controls')).toBeDefined();
    expect(screen.getByTestId('redirect-pause')).toBeDefined();
    expect(screen.getByTestId('redirect-stop')).toBeDefined();
    expect(screen.getByTestId('redirect-pivot')).toBeDefined();
    expect(screen.getByTestId('redirect-redefine-phase')).toBeDefined();
  });

  it('hides roadmap-specific options when no approved roadmap', () => {
    const onRedirect = vi.fn();
    render(
      <RedirectionControls
        hasApprovedRoadmap={false}
        isImplementing={false}
        isPaused={false}
        onRedirect={onRedirect}
      />,
    );

    expect(screen.queryByTestId('redirect-redefine-roadmap')).toBeNull();
    expect(screen.queryByTestId('redirect-reorder-phases')).toBeNull();
    expect(screen.queryByTestId('redirect-reduce-scope')).toBeNull();
    expect(screen.queryByTestId('redirect-expand-scope')).toBeNull();
  });

  it('shows roadmap options when roadmap is approved', () => {
    const onRedirect = vi.fn();
    render(
      <RedirectionControls
        hasApprovedRoadmap={true}
        isImplementing={false}
        isPaused={false}
        onRedirect={onRedirect}
      />,
    );

    expect(screen.getByTestId('redirect-redefine-roadmap')).toBeDefined();
    expect(screen.getByTestId('redirect-reorder-phases')).toBeDefined();
    expect(screen.getByTestId('redirect-reduce-scope')).toBeDefined();
    expect(screen.getByTestId('redirect-expand-scope')).toBeDefined();
  });

  it('shows change-priorities only when implementing', () => {
    const onRedirect = vi.fn();

    const { unmount } = render(
      <RedirectionControls
        hasApprovedRoadmap={true}
        isImplementing={false}
        isPaused={false}
        onRedirect={onRedirect}
      />,
    );
    expect(screen.queryByTestId('redirect-change-priorities')).toBeNull();
    unmount();

    render(
      <RedirectionControls
        hasApprovedRoadmap={true}
        isImplementing={true}
        isPaused={false}
        onRedirect={onRedirect}
      />,
    );
    expect(screen.getByTestId('redirect-change-priorities')).toBeDefined();
  });

  it('shows continue only when paused', () => {
    const onRedirect = vi.fn();

    const { unmount } = render(
      <RedirectionControls
        hasApprovedRoadmap={false}
        isImplementing={false}
        isPaused={false}
        onRedirect={onRedirect}
      />,
    );
    expect(screen.queryByTestId('redirect-continue')).toBeNull();
    unmount();

    render(
      <RedirectionControls
        hasApprovedRoadmap={false}
        isImplementing={false}
        isPaused={true}
        onRedirect={onRedirect}
      />,
    );
    expect(screen.getByTestId('redirect-continue')).toBeDefined();
  });

  it('hides continue when not paused even with other conditions met', () => {
    const onRedirect = vi.fn();
    render(
      <RedirectionControls
        hasApprovedRoadmap={true}
        isImplementing={true}
        isPaused={false}
        onRedirect={onRedirect}
      />,
    );
    expect(screen.queryByTestId('redirect-continue')).toBeNull();
  });

  it('calls onRedirect with the correct action when clicked', () => {
    const onRedirect = vi.fn();
    render(
      <RedirectionControls
        hasApprovedRoadmap={true}
        isImplementing={true}
        isPaused={false}
        onRedirect={onRedirect}
      />,
    );

    fireEvent.click(screen.getByTestId('redirect-pivot'));
    expect(onRedirect).toHaveBeenCalledWith('pivot' as UserRedirectionAction);

    fireEvent.click(screen.getByTestId('redirect-redefine-roadmap'));
    expect(onRedirect).toHaveBeenCalledWith('redefine-roadmap' as UserRedirectionAction);
  });

  it('calls onRedirect with continue when continue is clicked', () => {
    const onRedirect = vi.fn();
    render(
      <RedirectionControls
        hasApprovedRoadmap={false}
        isImplementing={false}
        isPaused={true}
        onRedirect={onRedirect}
      />,
    );

    fireEvent.click(screen.getByTestId('redirect-continue'));
    expect(onRedirect).toHaveBeenCalledWith('continue' as UserRedirectionAction);
  });
});
