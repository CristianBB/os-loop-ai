import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPage from '@/app/settings/page';
import { Providers } from '@/components/layout/providers';
import { getDatabase, resetDatabase } from '@/lib/db/database';

class MockBroadcastChannel {
  name: string;
  onmessage: ((event: MessageEvent) => void) | null = null;

  constructor(name: string) {
    this.name = name;
  }

  addEventListener() {}

  removeEventListener() {}

  postMessage() {}

  close() {}
}

describe('SettingsPage bridge store wiring', () => {
  beforeEach(() => {
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
  });

  afterEach(async () => {
    cleanup();
    await Promise.resolve();
    await getDatabase().delete();
    resetDatabase();
    vi.unstubAllGlobals();
  });

  it('renders the Bridge tab within the real app providers without crashing', async () => {
    const user = userEvent.setup();

    render(
      <Providers>
        <SettingsPage />
      </Providers>,
    );

    await screen.findByLabelText(/default provider/i);
    await user.click(screen.getByRole('tab', { name: /bridge/i }));

    expect(screen.getByText('Bridge Status')).toBeInTheDocument();
    expect(screen.getByText('Bridge Capabilities')).toBeInTheDocument();
    expect(screen.getByText('Actions')).toBeInTheDocument();
  });
});
