import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import NotFound from '@/app/not-found';

describe('Not Found Page', () => {
  it('renders a not-found message', () => {
    render(<NotFound />);
    expect(screen.getByText(/not found/i)).toBeInTheDocument();
  });

  it('provides a link back to the home page', () => {
    render(<NotFound />);
    const link = screen.getByRole('link', { name: /home|back|return/i });
    expect(link).toBeInTheDocument();
    expect(link.getAttribute('href')).toBe('/');
  });
});
