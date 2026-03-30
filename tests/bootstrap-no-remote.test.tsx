import { render, screen } from '@testing-library/react';
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import Page from '@/app/page';
import { AppLayout } from '@/components/layout/app-layout';
import { TestProviders } from './chat/test-wrapper';

const unexpectedRequests: string[] = [];

const server = setupServer(
  http.all('*', ({ request }) => {
    // Ignore internal Next.js / webpack requests
    const url = new URL(request.url);
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
      return HttpResponse.json({});
    }
    unexpectedRequests.push(request.url);
    return HttpResponse.json({}, { status: 500 });
  }),
);

describe('Bootstrap Without Remote Dependencies', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
  afterEach(() => {
    unexpectedRequests.length = 0;
    server.resetHandlers();
  });
  afterAll(() => server.close());

  it('renders the app without any environment variables', () => {
    render(
      <TestProviders>
        <AppLayout><Page /></AppLayout>
      </TestProviders>,
    );
    expect(screen.getByRole('navigation')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('makes no network requests to external services during initial render', () => {
    render(
      <TestProviders>
        <AppLayout><Page /></AppLayout>
      </TestProviders>,
    );
    expect(unexpectedRequests).toHaveLength(0);
  });
});
