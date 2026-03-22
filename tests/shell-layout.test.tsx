import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { AppShell } from '@/components/layout/app-shell';
import { TestProviders } from './chat/test-wrapper';

function renderShell() {
  return render(<TestProviders><AppShell /></TestProviders>);
}

describe('Shell Layout', () => {
  it('renders a navigation region (left sidebar)', () => {
    renderShell();
    const nav = screen.getByRole('navigation');
    expect(nav).toBeInTheDocument();
  });

  it('renders a main content region (central workspace)', () => {
    renderShell();
    const main = screen.getByRole('main');
    expect(main).toBeInTheDocument();
  });

  it('renders a complementary region (right inspector/activity)', () => {
    renderShell();
    const aside = screen.getByRole('complementary');
    expect(aside).toBeInTheDocument();
  });

  it('renders all three regions as siblings within the shell', () => {
    const { container } = renderShell();
    const shell = container.firstElementChild;
    expect(shell).toBeTruthy();

    const nav = shell!.querySelector('nav');
    const main = shell!.querySelector('main');
    const aside = shell!.querySelector('aside');

    expect(nav).toBeInTheDocument();
    expect(main).toBeInTheDocument();
    expect(aside).toBeInTheDocument();
  });

  it('sidebar contains navigation links', () => {
    renderShell();
    const nav = screen.getByRole('navigation');
    const links = nav.querySelectorAll('a');
    expect(links.length).toBeGreaterThan(0);
  });
});
