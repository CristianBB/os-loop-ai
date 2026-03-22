import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import Page from '@/app/page';
import { TestProviders } from './chat/test-wrapper';

function renderPage() {
  return render(<TestProviders><Page /></TestProviders>);
}

describe('App Renders', () => {
  it('renders the main page without errors', () => {
    renderPage();
    expect(document.body).toBeInTheDocument();
  });

  it('renders the app shell with OS Loop AI branding', () => {
    renderPage();
    expect(screen.getByText(/OS Loop AI/i)).toBeInTheDocument();
  });
});
