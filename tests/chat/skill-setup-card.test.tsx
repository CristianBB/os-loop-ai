import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import type { StoreApi } from 'zustand/vanilla';
import { createStore } from 'zustand/vanilla';
import { SkillSetupCard } from '@/components/chat/skill-setup-card';
import { createVaultStore, type VaultStoreDeps, type VaultStoreState } from '@/stores/vault-store';
import { VaultStoreContext } from '@/stores/vault-store-context';
import { SkillStoreContext } from '@/stores/skill-store-context';
import type { SkillStoreState } from '@/stores/skill-store';
import type { SkillSetupRequiredPayload, SkillSetupOAuthProvider } from '@/types/events';
import type { CredentialBinding, UUIDv7, IsoDateString } from '@/types';

// Mock vault encryption/unlock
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

function createTestVaultDeps(): VaultStoreDeps {
  const secretStore = new Map<string, unknown>();
  const bindingStore = new Map<string, CredentialBinding>();

  let idCounter = 9000;
  return {
    secretRepo: {
      async get(id) { return secretStore.get(id) as ReturnType<VaultStoreDeps['secretRepo']['get']>; },
      async getAll() { return [...secretStore.values()] as Awaited<ReturnType<VaultStoreDeps['secretRepo']['getAll']>>; },
      async put(s: { id: string }) { secretStore.set(s.id, s); return s.id; },
      async bulkPut(items: Array<{ id: string }>) { items.forEach((s) => secretStore.set(s.id, s)); return items.map((s) => s.id); },
      async delete(id) { secretStore.delete(id); },
      async count() { return secretStore.size; },
      async clear() { secretStore.clear(); },
      async getByName(name) { return [...secretStore.values()].find((s) => (s as { name: string }).name === name) as Awaited<ReturnType<VaultStoreDeps['secretRepo']['getByName']>>; },
    } as VaultStoreDeps['secretRepo'],
    bindingRepo: {
      async get(id) { return bindingStore.get(id); },
      async getAll() { return [...bindingStore.values()]; },
      async put(b: CredentialBinding) { bindingStore.set(b.id, b); return b.id; },
      async bulkPut(items: CredentialBinding[]) { items.forEach((b) => bindingStore.set(b.id, b)); return items.map((b) => b.id); },
      async delete(id) { bindingStore.delete(id); },
      async count() { return bindingStore.size; },
      async clear() { bindingStore.clear(); },
      async getBySecretId(sid: string) { return [...bindingStore.values()].filter((b) => b.secretId === sid); },
      async getByTarget(type: string, tid: string) { return [...bindingStore.values()].filter((b) => b.targetType === type && b.targetId === tid); },
      async getActive() { return [...bindingStore.values()].filter((b) => b.revokedAt === null); },
    } as VaultStoreDeps['bindingRepo'],
    idGen: () => `01942e8f-b000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7,
    tsGen: () => new Date().toISOString() as IsoDateString,
  };
}

const SKILL_ID = '01942e8f-b000-7000-8000-000000009001' as UUIDv7;

const PAYLOAD: SkillSetupRequiredPayload = {
  skillId: SKILL_ID,
  skillName: 'gmail-integration',
  requiredBindings: [
    { name: 'Google Client ID', scope: 'google_client_id', description: 'OAuth client ID', required: true },
    { name: 'Google Client Secret', scope: 'google_client_secret', description: 'OAuth client secret', required: true },
  ],
};

const OAUTH_PROVIDER: SkillSetupOAuthProvider = {
  providerId: 'google',
  displayName: 'Google Gmail',
  grantType: 'authorization_code',
  authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl: 'https://oauth2.googleapis.com/token',
  scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
  pkceRequired: true,
  clientIdBinding: 'google_client_id',
  clientSecretBinding: 'google_client_secret',
  redirectPath: '/oauth/callback',
};

const PAYLOAD_WITH_OAUTH: SkillSetupRequiredPayload = {
  ...PAYLOAD,
  oauthProviders: [OAUTH_PROVIDER],
};

let vaultDeps: VaultStoreDeps;
let vaultStore: StoreApi<VaultStoreState>;
let mockAuthorizeOAuth: ReturnType<typeof vi.fn>;
let skillStore: StoreApi<Pick<SkillStoreState, 'authorizeOAuth' | 'error'>>;

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <VaultStoreContext.Provider value={vaultStore}>
      <SkillStoreContext.Provider value={skillStore as unknown as StoreApi<SkillStoreState>}>
        {children}
      </SkillStoreContext.Provider>
    </VaultStoreContext.Provider>
  );
}

beforeEach(() => {
  vaultDeps = createTestVaultDeps();
  vaultStore = createVaultStore(vaultDeps);
  mockAuthorizeOAuth = vi.fn().mockResolvedValue(undefined);
  skillStore = createStore(() => ({
    error: null,
    authorizeOAuth: mockAuthorizeOAuth,
  }));
});

describe('SkillSetupCard', () => {
  it('renders skill name and setup needed status', () => {
    render(<SkillSetupCard payload={PAYLOAD} />, { wrapper: Wrapper });

    expect(screen.getByText('gmail-integration')).toBeInTheDocument();
    expect(screen.getByText('setup needed')).toBeInTheDocument();
  });

  it('shows configure buttons for each unconfigured binding', () => {
    render(<SkillSetupCard payload={PAYLOAD} />, { wrapper: Wrapper });

    const configureButtons = screen.getAllByRole('button', { name: /configure/i });
    expect(configureButtons).toHaveLength(2);
  });

  it('shows message about vault secrets being required', () => {
    render(<SkillSetupCard payload={PAYLOAD} />, { wrapper: Wrapper });

    expect(screen.getByText(/requires vault secrets/i)).toBeInTheDocument();
  });

  it('shows configured status when bindings exist', async () => {
    const binding: CredentialBinding = {
      id: '01942e8f-b000-7000-8000-000000009010' as UUIDv7,
      secretId: '01942e8f-b000-7000-8000-000000009020' as UUIDv7,
      targetType: 'skill',
      targetId: SKILL_ID,
      scope: 'google_client_id',
      allowedDomains: [],
      allowedTools: [],
      createdAt: new Date().toISOString() as IsoDateString,
      revokedAt: null,
    };
    await vaultDeps.bindingRepo.put(binding);
    await vaultStore.getState().loadBindings();

    render(<SkillSetupCard payload={PAYLOAD} />, { wrapper: Wrapper });

    expect(screen.getByText('Configured')).toBeInTheDocument();
    // One configure button remaining
    const configureButtons = screen.getAllByRole('button', { name: /configure/i });
    expect(configureButtons).toHaveLength(1);
  });

  it('shows ready status when all bindings configured', async () => {
    for (const [i, rb] of PAYLOAD.requiredBindings.entries()) {
      await vaultDeps.bindingRepo.put({
        id: `01942e8f-b000-7000-8000-00000000901${i}` as UUIDv7,
        secretId: `01942e8f-b000-7000-8000-00000000902${i}` as UUIDv7,
        targetType: 'skill',
        targetId: SKILL_ID,
        scope: rb.scope,
        allowedDomains: [],
        allowedTools: [],
        createdAt: new Date().toISOString() as IsoDateString,
        revokedAt: null,
      } as CredentialBinding);
    }
    await vaultStore.getState().loadBindings();

    render(<SkillSetupCard payload={PAYLOAD} />, { wrapper: Wrapper });

    expect(screen.getByText('ready')).toBeInTheDocument();
    expect(screen.getByText(/ready to use/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /configure/i })).not.toBeInTheDocument();
  });

  it('opens create binding dialog when configure is clicked', async () => {
    const user = userEvent.setup();
    render(<SkillSetupCard payload={PAYLOAD} />, { wrapper: Wrapper });

    const configureButtons = screen.getAllByRole('button', { name: /configure/i });
    await user.click(configureButtons[0]);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Configure Binding')).toBeInTheDocument();
  });

  // --- OAuth authorize button tests ---

  it('shows disabled authorize button when OAuth credentials are not configured', () => {
    render(<SkillSetupCard payload={PAYLOAD_WITH_OAUTH} />, { wrapper: Wrapper });

    expect(screen.getByText('OAuth Authorization')).toBeInTheDocument();
    expect(screen.getByText('Google Gmail')).toBeInTheDocument();
    const authorizeBtn = screen.getByRole('button', { name: /authorize/i });
    expect(authorizeBtn).toBeDisabled();
  });

  it('shows enabled authorize button when OAuth credentials are configured', async () => {
    for (const [i, rb] of PAYLOAD.requiredBindings.entries()) {
      await vaultDeps.bindingRepo.put({
        id: `01942e8f-b000-7000-8000-00000000901${i}` as UUIDv7,
        secretId: `01942e8f-b000-7000-8000-00000000902${i}` as UUIDv7,
        targetType: 'skill',
        targetId: SKILL_ID,
        scope: rb.scope,
        allowedDomains: [],
        allowedTools: [],
        createdAt: new Date().toISOString() as IsoDateString,
        revokedAt: null,
      } as CredentialBinding);
    }
    await vaultStore.getState().loadBindings();

    render(<SkillSetupCard payload={PAYLOAD_WITH_OAUTH} />, { wrapper: Wrapper });

    const authorizeBtn = screen.getByRole('button', { name: /authorize/i });
    expect(authorizeBtn).not.toBeDisabled();
  });

  it('calls authorizeOAuth when authorize button is clicked', async () => {
    const user = userEvent.setup();

    for (const [i, rb] of PAYLOAD.requiredBindings.entries()) {
      await vaultDeps.bindingRepo.put({
        id: `01942e8f-b000-7000-8000-00000000901${i}` as UUIDv7,
        secretId: `01942e8f-b000-7000-8000-00000000902${i}` as UUIDv7,
        targetType: 'skill',
        targetId: SKILL_ID,
        scope: rb.scope,
        allowedDomains: [],
        allowedTools: [],
        createdAt: new Date().toISOString() as IsoDateString,
        revokedAt: null,
      } as CredentialBinding);
    }
    await vaultStore.getState().loadBindings();

    render(<SkillSetupCard payload={PAYLOAD_WITH_OAUTH} />, { wrapper: Wrapper });

    const authorizeBtn = screen.getByRole('button', { name: /authorize/i });
    await user.click(authorizeBtn);

    await waitFor(() => {
      expect(mockAuthorizeOAuth).toHaveBeenCalledWith(SKILL_ID, OAUTH_PROVIDER);
    });
  });

  it('shows authorized status after successful authorization', async () => {
    const user = userEvent.setup();

    for (const [i, rb] of PAYLOAD.requiredBindings.entries()) {
      await vaultDeps.bindingRepo.put({
        id: `01942e8f-b000-7000-8000-00000000901${i}` as UUIDv7,
        secretId: `01942e8f-b000-7000-8000-00000000902${i}` as UUIDv7,
        targetType: 'skill',
        targetId: SKILL_ID,
        scope: rb.scope,
        allowedDomains: [],
        allowedTools: [],
        createdAt: new Date().toISOString() as IsoDateString,
        revokedAt: null,
      } as CredentialBinding);
    }
    await vaultStore.getState().loadBindings();

    render(<SkillSetupCard payload={PAYLOAD_WITH_OAUTH} />, { wrapper: Wrapper });

    await user.click(screen.getByRole('button', { name: /authorize/i }));

    await waitFor(() => {
      expect(screen.getByText('Authorized')).toBeInTheDocument();
    });
  });

  it('shows error when authorization fails', async () => {
    const user = userEvent.setup();
    mockAuthorizeOAuth.mockRejectedValue(new Error('Popup was blocked'));

    for (const [i, rb] of PAYLOAD.requiredBindings.entries()) {
      await vaultDeps.bindingRepo.put({
        id: `01942e8f-b000-7000-8000-00000000901${i}` as UUIDv7,
        secretId: `01942e8f-b000-7000-8000-00000000902${i}` as UUIDv7,
        targetType: 'skill',
        targetId: SKILL_ID,
        scope: rb.scope,
        allowedDomains: [],
        allowedTools: [],
        createdAt: new Date().toISOString() as IsoDateString,
        revokedAt: null,
      } as CredentialBinding);
    }
    await vaultStore.getState().loadBindings();

    render(<SkillSetupCard payload={PAYLOAD_WITH_OAUTH} />, { wrapper: Wrapper });

    await user.click(screen.getByRole('button', { name: /authorize/i }));

    await waitFor(() => {
      expect(screen.getByText('Popup was blocked')).toBeInTheDocument();
    });
  });
});
