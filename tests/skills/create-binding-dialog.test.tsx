import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import type { StoreApi } from 'zustand/vanilla';
import { CreateBindingDialog } from '@/components/skills/create-binding-dialog';
import { createVaultStore, type VaultStoreDeps, type VaultStoreState } from '@/stores/vault-store';
import { VaultStoreContext } from '@/stores/vault-store-context';
import { createTestVaultStoreDeps } from './skill-store-test-helpers';
import type { UUIDv7, IsoDateString } from '@/types';

// Mock vault encryption/unlock so addSecret and createBinding work
vi.mock('@/lib/vault/vault-encryption-service', () => ({
  encrypt: async (_key: CryptoKey, plaintext: string) => ({
    ciphertext: `enc:${plaintext}`,
    iv: 'test-iv',
  }),
  decrypt: async (_key: CryptoKey, ciphertext: string) => ciphertext.replace('enc:', ''),
}));

vi.mock('@/lib/vault/vault-unlock-service', () => ({
  getDerivedKey: () => ({} as CryptoKey),
  isVaultUnlocked: () => true,
  unlockVault: vi.fn().mockResolvedValue(true),
}));

let vaultDeps: VaultStoreDeps;
let vaultStore: StoreApi<VaultStoreState>;

const SKILL_ID = '01942e8f-b000-7000-8000-000000009001' as UUIDv7;

function Wrapper({ children }: { children: React.ReactNode }) {
  return <VaultStoreContext.Provider value={vaultStore}>{children}</VaultStoreContext.Provider>;
}

beforeEach(() => {
  vaultDeps = createTestVaultStoreDeps();
  vaultStore = createVaultStore(vaultDeps);
});

describe('CreateBindingDialog', () => {
  const defaultProps = {
    open: true,
    onClose: vi.fn(),
    skillId: SKILL_ID,
    bindingName: 'API Key',
    bindingScope: 'api_key',
    bindingDescription: 'The API key for the service',
  };

  it('renders dialog with binding info', () => {
    render(<CreateBindingDialog {...defaultProps} />, { wrapper: Wrapper });

    expect(screen.getByText('Configure Binding')).toBeInTheDocument();
    expect(screen.getByText(/API Key/)).toBeInTheDocument();
    expect(screen.getByText(/api_key/)).toBeInTheDocument();
  });

  it('shows create mode by default when no secrets exist', () => {
    render(<CreateBindingDialog {...defaultProps} />, { wrapper: Wrapper });

    expect(screen.getByLabelText(/secret name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/secret value/i)).toBeInTheDocument();
  });

  it('pre-fills secret name with binding name', () => {
    render(<CreateBindingDialog {...defaultProps} />, { wrapper: Wrapper });

    expect(screen.getByLabelText(/secret name/i)).toHaveValue('API Key');
  });

  it('shows select mode when secrets exist', async () => {
    await vaultStore.getState().addSecret('existing-secret', 'value123');

    render(<CreateBindingDialog {...defaultProps} />, { wrapper: Wrapper });

    expect(screen.getByRole('button', { name: /use existing/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create new/i })).toBeInTheDocument();
  });

  it('lists existing secrets in dropdown', async () => {
    await vaultStore.getState().addSecret('my-api-key', 'value123');

    render(<CreateBindingDialog {...defaultProps} />, { wrapper: Wrapper });

    expect(screen.getByText('my-api-key')).toBeInTheDocument();
  });

  it('validates that secret name is required in create mode', async () => {
    const user = userEvent.setup();
    render(<CreateBindingDialog {...defaultProps} />, { wrapper: Wrapper });

    // Clear the pre-filled name
    const nameInput = screen.getByLabelText(/secret name/i);
    await user.clear(nameInput);
    await user.click(screen.getByRole('button', { name: /save binding/i }));

    expect(screen.getByText(/secret name is required/i)).toBeInTheDocument();
  });

  it('validates that secret value is required in create mode', async () => {
    const user = userEvent.setup();
    render(<CreateBindingDialog {...defaultProps} />, { wrapper: Wrapper });

    await user.click(screen.getByRole('button', { name: /save binding/i }));

    expect(screen.getByText(/secret value is required/i)).toBeInTheDocument();
  });

  it('validates that a secret must be selected in select mode', async () => {
    const user = userEvent.setup();
    await vaultStore.getState().addSecret('existing-secret', 'value123');

    render(<CreateBindingDialog {...defaultProps} />, { wrapper: Wrapper });

    // Should be in select mode by default since secrets exist
    await user.click(screen.getByRole('button', { name: /save binding/i }));

    expect(screen.getByText(/please select a secret/i)).toBeInTheDocument();
  });

  it('creates new secret and binding successfully', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<CreateBindingDialog {...defaultProps} onClose={onClose} />, { wrapper: Wrapper });

    await user.type(screen.getByLabelText(/secret value/i), 'sk-12345');
    await user.click(screen.getByRole('button', { name: /save binding/i }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });

    // Verify the binding was created
    const bindings = vaultStore.getState().bindings;
    expect(bindings).toHaveLength(1);
    expect(bindings[0].targetType).toBe('skill');
    expect(bindings[0].targetId).toBe(SKILL_ID);
    expect(bindings[0].scope).toBe('api_key');
  });

  it('selects existing secret and creates binding', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    await vaultStore.getState().addSecret('my-api-key', 'value123');

    render(<CreateBindingDialog {...defaultProps} onClose={onClose} />, { wrapper: Wrapper });

    const select = screen.getByLabelText(/select secret/i);
    const secretId = vaultStore.getState().secrets[0].id;
    await user.selectOptions(select, secretId);

    await user.click(screen.getByRole('button', { name: /save binding/i }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });

    const bindings = vaultStore.getState().bindings;
    expect(bindings).toHaveLength(1);
    expect(bindings[0].secretId).toBe(secretId);
    expect(bindings[0].scope).toBe('api_key');
  });

  it('calls onClose when cancel is clicked', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<CreateBindingDialog {...defaultProps} onClose={onClose} />, { wrapper: Wrapper });

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it('does not render when open is false', () => {
    const { container } = render(
      <CreateBindingDialog {...defaultProps} open={false} />,
      { wrapper: Wrapper },
    );
    expect(container.innerHTML).toBe('');
  });
});
