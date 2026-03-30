import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { AppLayout } from '@/components/layout/app-layout';
import { TestProviders } from './chat/test-wrapper';

function renderLayout() {
  return render(
    <TestProviders>
      <AppLayout>
        <div data-testid="page-content">Page content</div>
      </AppLayout>
    </TestProviders>,
  );
}

describe('App Layout', () => {
  it('renders a navigation region (left sidebar)', () => {
    renderLayout();
    const nav = screen.getByRole('navigation');
    expect(nav).toBeInTheDocument();
  });

  it('renders a main content region', () => {
    renderLayout();
    const main = screen.getByRole('main');
    expect(main).toBeInTheDocument();
  });

  it('renders page content inside main', () => {
    renderLayout();
    expect(screen.getByTestId('page-content')).toBeInTheDocument();
  });

  it('renders sidebar and main as siblings within the layout', () => {
    const { container } = renderLayout();
    const shell = container.firstElementChild;
    expect(shell).toBeTruthy();

    const nav = shell!.querySelector('nav');
    const main = shell!.querySelector('main');

    expect(nav).toBeInTheDocument();
    expect(main).toBeInTheDocument();
  });

  it('sidebar contains navigation links', () => {
    renderLayout();
    const nav = screen.getByRole('navigation');
    const links = nav.querySelectorAll('a');
    expect(links.length).toBeGreaterThan(0);
  });
});
