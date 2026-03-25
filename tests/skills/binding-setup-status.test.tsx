import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import type { StoreApi } from 'zustand/vanilla';
import { BindingSetupStatus } from '@/components/skills/binding-setup-status';
import { createVaultStore, type VaultStoreDeps, type VaultStoreState } from '@/stores/vault-store';
import { VaultStoreContext } from '@/stores/vault-store-context';
import { createTestVaultStoreDeps } from './skill-store-test-helpers';
import type { SkillRequiredBinding, UUIDv7, CredentialBinding, IsoDateString } from '@/types';

let vaultDeps: VaultStoreDeps;
let vaultStore: StoreApi<VaultStoreState>;

const SKILL_ID = '01942e8f-b000-7000-8000-000000009001' as UUIDv7;

const REQUIRED_BINDINGS: SkillRequiredBinding[] = [
  { name: 'API Key', scope: 'api_key', description: 'The API key for the service', required: true },
  { name: 'Webhook Secret', scope: 'webhook_secret', description: 'Optional webhook secret', required: false },
];

function Wrapper({ children }: { children: React.ReactNode }) {
  return <VaultStoreContext.Provider value={vaultStore}>{children}</VaultStoreContext.Provider>;
}

beforeEach(() => {
  vaultDeps = createTestVaultStoreDeps();
  vaultStore = createVaultStore(vaultDeps);
});

describe('BindingSetupStatus', () => {
  it('shows all bindings as missing when no vault bindings exist', () => {
    render(
      <BindingSetupStatus skillId={SKILL_ID} requiredBindings={REQUIRED_BINDINGS} />,
      { wrapper: Wrapper },
    );

    expect(screen.getByTestId('binding-status-api_key')).toHaveTextContent('Missing');
    expect(screen.getByTestId('binding-status-webhook_secret')).toHaveTextContent('Not configured');
    expect(screen.getByText(/0 of 2 configured/)).toBeInTheDocument();
  });

  it('shows configured status when matching binding exists', async () => {
    const binding: CredentialBinding = {
      id: '01942e8f-b000-7000-8000-000000009010' as UUIDv7,
      secretId: '01942e8f-b000-7000-8000-000000009020' as UUIDv7,
      targetType: 'skill',
      targetId: SKILL_ID,
      scope: 'api_key',
      allowedDomains: [],
      allowedTools: [],
      createdAt: new Date().toISOString() as IsoDateString,
      revokedAt: null,
    };
    await vaultDeps.bindingRepo.put(binding);
    await vaultStore.getState().loadBindings();

    render(
      <BindingSetupStatus skillId={SKILL_ID} requiredBindings={REQUIRED_BINDINGS} />,
      { wrapper: Wrapper },
    );

    expect(screen.getByTestId('binding-status-api_key')).toHaveTextContent('Configured');
    expect(screen.getByTestId('binding-status-webhook_secret')).toHaveTextContent('Not configured');
    expect(screen.getByText(/1 of 2 configured/)).toBeInTheDocument();
  });

  it('shows missing warning when required binding is missing', () => {
    render(
      <BindingSetupStatus skillId={SKILL_ID} requiredBindings={REQUIRED_BINDINGS} />,
      { wrapper: Wrapper },
    );

    expect(screen.getByTestId('missing-warning')).toHaveTextContent('1 required binding missing');
  });

  it('does not show missing warning when all required bindings configured', async () => {
    const binding: CredentialBinding = {
      id: '01942e8f-b000-7000-8000-000000009010' as UUIDv7,
      secretId: '01942e8f-b000-7000-8000-000000009020' as UUIDv7,
      targetType: 'skill',
      targetId: SKILL_ID,
      scope: 'api_key',
      allowedDomains: [],
      allowedTools: [],
      createdAt: new Date().toISOString() as IsoDateString,
      revokedAt: null,
    };
    await vaultDeps.bindingRepo.put(binding);
    await vaultStore.getState().loadBindings();

    render(
      <BindingSetupStatus skillId={SKILL_ID} requiredBindings={REQUIRED_BINDINGS} />,
      { wrapper: Wrapper },
    );

    expect(screen.queryByTestId('missing-warning')).not.toBeInTheDocument();
  });

  it('shows configure button for unconfigured bindings', () => {
    render(
      <BindingSetupStatus skillId={SKILL_ID} requiredBindings={REQUIRED_BINDINGS} />,
      { wrapper: Wrapper },
    );

    const configureButtons = screen.getAllByRole('button', { name: /configure/i });
    expect(configureButtons).toHaveLength(2);
  });

  it('opens create binding dialog when configure is clicked', async () => {
    const user = userEvent.setup();
    render(
      <BindingSetupStatus skillId={SKILL_ID} requiredBindings={REQUIRED_BINDINGS} />,
      { wrapper: Wrapper },
    );

    const configureButtons = screen.getAllByRole('button', { name: /configure/i });
    await user.click(configureButtons[0]);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Configure Binding/)).toBeInTheDocument();
  });

  it('uses correct color indicators', () => {
    render(
      <BindingSetupStatus skillId={SKILL_ID} requiredBindings={REQUIRED_BINDINGS} />,
      { wrapper: Wrapper },
    );

    const apiKeyIndicator = screen.getByTestId('binding-indicator-api_key');
    expect(apiKeyIndicator.className).toContain('bg-red-500');

    const webhookIndicator = screen.getByTestId('binding-indicator-webhook_secret');
    expect(webhookIndicator.className).toContain('bg-gray-400');
  });

  it('ignores revoked bindings', async () => {
    const binding: CredentialBinding = {
      id: '01942e8f-b000-7000-8000-000000009010' as UUIDv7,
      secretId: '01942e8f-b000-7000-8000-000000009020' as UUIDv7,
      targetType: 'skill',
      targetId: SKILL_ID,
      scope: 'api_key',
      allowedDomains: [],
      allowedTools: [],
      createdAt: new Date().toISOString() as IsoDateString,
      revokedAt: new Date().toISOString() as IsoDateString,
    };
    await vaultDeps.bindingRepo.put(binding);
    await vaultStore.getState().loadBindings();

    render(
      <BindingSetupStatus skillId={SKILL_ID} requiredBindings={REQUIRED_BINDINGS} />,
      { wrapper: Wrapper },
    );

    // loadBindings only loads active bindings (revokedAt === null), so revoked binding won't be in state
    expect(screen.getByTestId('binding-status-api_key')).toHaveTextContent('Missing');
  });
});
