import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BridgeRequiredBanner } from '../bridge-required-banner';

describe('BridgeRequiredBanner', () => {
  it('renders banner when phase is implementation-phase and bridge is disconnected', () => {
    render(<BridgeRequiredBanner currentPhase="implementation-phase" bridgeConnected={false} />);
    expect(screen.getByTestId('bridge-required-banner')).toBeDefined();
    expect(screen.getByText(/Bridge Required for Code Execution/)).toBeDefined();
    expect(screen.getByText(/Implementation phase/i)).toBeDefined();
  });

  it('does not render for qa-validation phase (QA is LLM-only, no bridge needed)', () => {
    render(<BridgeRequiredBanner currentPhase="qa-validation" bridgeConnected={false} />);
    expect(screen.queryByTestId('bridge-required-banner')).toBeNull();
  });

  it('does not render when bridge is connected', () => {
    render(<BridgeRequiredBanner currentPhase="implementation-phase" bridgeConnected={true} />);
    expect(screen.queryByTestId('bridge-required-banner')).toBeNull();
  });

  it('does not render for non-coding phases', () => {
    render(<BridgeRequiredBanner currentPhase="discovery" bridgeConnected={false} />);
    expect(screen.queryByTestId('bridge-required-banner')).toBeNull();
  });

  it('does not render when currentPhase is null', () => {
    render(<BridgeRequiredBanner currentPhase={null} bridgeConnected={false} />);
    expect(screen.queryByTestId('bridge-required-banner')).toBeNull();
  });

  it('does not render for architecture-definition phase', () => {
    render(<BridgeRequiredBanner currentPhase="architecture-definition" bridgeConnected={false} />);
    expect(screen.queryByTestId('bridge-required-banner')).toBeNull();
  });
});
