import type { Page } from '@playwright/test';

const DB_NAME = 'os-loop-ai';
const AGENT_ID = '00000000-0000-7000-8000-000000000001';
const VAULT_PASSPHRASE = 'os-loop-local-default';
const PBKDF2_ITERATIONS = 600_000;
const VERIFICATION_PLAINTEXT = 'os-loop-vault-ok';

function uuid(): string {
  return crypto.randomUUID();
}

function isoNow(): string {
  return new Date().toISOString();
}

// ---------------------------------------------------------------------------
// Low-level IDB helper — runs inside the browser
// ---------------------------------------------------------------------------

async function putRecord(page: Page, storeName: string, record: unknown): Promise<void> {
  await page.evaluate(
    ({ dbName, storeName, record }) => {
      return new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(dbName);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          store.put(record);
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onerror = () => { db.close(); reject(tx.error); };
        };
        req.onerror = () => reject(req.error);
      });
    },
    { dbName: DB_NAME, storeName, record },
  );
}

// ---------------------------------------------------------------------------
// clearDatabase
// ---------------------------------------------------------------------------

export async function clearDatabase(page: Page): Promise<void> {
  await page.evaluate((dbName) => {
    return new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase(dbName);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      req.onblocked = () => resolve();
    });
  }, DB_NAME);
}

// ---------------------------------------------------------------------------
// waitForDbReady — waits for the Dexie database to exist with object stores
// ---------------------------------------------------------------------------

export async function waitForDbReady(page: Page, maxAttempts = 20): Promise<void> {
  await page.evaluate(
    ({ dbName, maxAttempts }) => {
      return new Promise<void>((resolve, reject) => {
        let attempts = 0;
        const check = () => {
          attempts++;
          const req = indexedDB.open(dbName);
          req.onsuccess = () => {
            const db = req.result;
            const hasStores = db.objectStoreNames.length > 0;
            db.close();
            if (hasStores) {
              resolve();
            } else if (attempts >= maxAttempts) {
              reject(new Error(`DB ${dbName} has no object stores after ${maxAttempts} attempts`));
            } else {
              setTimeout(check, 200);
            }
          };
          req.onerror = () => {
            if (attempts >= maxAttempts) {
              reject(req.error);
            } else {
              setTimeout(check, 200);
            }
          };
        };
        check();
      });
    },
    { dbName: DB_NAME, maxAttempts },
  );
}

// ---------------------------------------------------------------------------
// seedOnboarding — bypass OnboardingGuard
// ---------------------------------------------------------------------------

export async function seedOnboarding(page: Page): Promise<void> {
  const now = isoNow();

  const bootstrapDefinition = {
    id: uuid(),
    documentType: 'bootstrap_definition',
    onboardingFlow: {
      stage: 'onboarding_complete',
      completedAt: now,
    },
    initialDocumentPopulation: {},
    defaultSkillInstallation: ['web_search', 'code_execution'],
    completed: true,
    completedAt: now,
    coreTemplateVersion: '1.0.0',
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  const agentSettings = {
    id: uuid(),
    documentType: 'agent_settings',
    defaultProvider: 'openai',
    model: 'gpt-4o',
    temperature: 0.7,
    maxTokens: 4096,
    voiceSettings: null,
    compactionThresholds: { maxTurns: 50, maxTokenBudget: 100000, preserveRecentTurns: 5 },
    defaultModelPerProvider: {
      openai: 'gpt-4o',
      gemini: 'gemini-1.5-pro',
      claude: 'claude-sonnet-4-20250514',
    },
    preferredLanguage: 'en',
    memoryRetrievalLimits: { maxResults: 10, minRelevanceScore: 0.5 },
    uiPreferences: { theme: 'system', compactMode: false },
    syncPreferences: { enabled: false, secretSyncPolicy: 'never', syncIntervalMs: 300000, deviceName: null },
    marketplacePreferences: { autoUpdateInstalled: true, allowPrerelease: false },
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  const agentProfile = {
    id: uuid(),
    documentType: 'agent_profile',
    name: 'Loop',
    avatarUrl: null,
    bio: 'Test agent',
    displayPreferences: null,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  const identity = {
    id: uuid(),
    documentType: 'identity_definition',
    roleDefinition: 'Test assistant',
    traits: ['adaptive'],
    behavioralAnchors: ['Be helpful'],
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  const soul = {
    id: uuid(),
    documentType: 'soul_definition',
    principles: ['Act in the user best interest'],
    values: ['helpfulness'],
    ethicalBoundaries: ['Never fabricate information'],
    toneGuidelines: ['Professional'],
    personalityConstraints: ['Avoid sycophancy'],
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  const userModel = {
    id: uuid(),
    documentType: 'user_model',
    preferences: {},
    context: {},
    communicationPatterns: [],
    expertiseAreas: [],
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  const policySet = {
    id: uuid(),
    documentType: 'policy_set',
    memoryAcceptanceThresholds: { default: 0.7 },
    toolApprovalRequirements: {},
    dataSensitivityClassifications: {},
    autonomyLimits: {},
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  const bootDefinition = {
    id: uuid(),
    documentType: 'boot_definition',
    systemPromptPreamble: '',
    mandatoryContextInjection: [],
    startupBehaviors: ['load_user_context', 'check_pending_tasks'],
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  for (const doc of [bootstrapDefinition, agentSettings, agentProfile, identity, soul, userModel, policySet, bootDefinition]) {
    await putRecord(page, 'agentDocuments', doc);
  }
}

// ---------------------------------------------------------------------------
// seedSession
// ---------------------------------------------------------------------------

export async function seedSession(
  page: Page,
  opts: { sessionId: string; title: string },
): Promise<void> {
  const now = isoNow();
  await putRecord(page, 'conversationSessions', {
    id: opts.sessionId,
    agentId: AGENT_ID,
    title: opts.title,
    titleSource: 'user',
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastMessageAt: now,
  });
}

// ---------------------------------------------------------------------------
// seedMessage
// ---------------------------------------------------------------------------

export async function seedMessage(
  page: Page,
  opts: {
    id: string;
    sessionId: string;
    role: 'user' | 'assistant';
    text: string;
    status?: string;
  },
): Promise<void> {
  const now = isoNow();
  await putRecord(page, 'conversationMessages', {
    id: opts.id,
    sessionId: opts.sessionId,
    role: opts.role,
    contentBlocks: [{ type: 'text', text: opts.text }],
    status: opts.status ?? 'delivered',
    toolCalls: null,
    toolResults: null,
    createdAt: now,
    updatedAt: now,
    linkedRunId: null,
  });
}

// ---------------------------------------------------------------------------
// seedRun
// ---------------------------------------------------------------------------

export async function seedRun(
  page: Page,
  opts: {
    id: string;
    sessionId: string;
    status: string;
    trigger?: string;
    toolCallsExecuted?: number;
  },
): Promise<void> {
  const now = isoNow();
  await putRecord(page, 'agentRuns', {
    id: opts.id,
    sessionId: opts.sessionId,
    trigger: opts.trigger ?? 'user_message',
    status: opts.status,
    startedAt: now,
    completedAt: null,
    toolCallsExecuted: opts.toolCallsExecuted ?? 0,
    error: null,
  });
}

// ---------------------------------------------------------------------------
// seedCheckpoint — for resumable run tests
// ---------------------------------------------------------------------------

export async function seedCheckpoint(
  page: Page,
  opts: {
    id: string;
    runId: string;
    sessionId: string;
    phase?: string;
    iteration?: number;
    systemPrompt?: string;
    userMessageText?: string;
  },
): Promise<void> {
  const now = isoNow();
  await putRecord(page, 'runCheckpoints', {
    id: opts.id,
    runId: opts.runId,
    sessionId: opts.sessionId,
    phase: opts.phase ?? 'pre_llm_call',
    iteration: opts.iteration ?? 2,
    lastUserMessageId: null,
    lastAssistantMessageId: null,
    pendingToolCalls: [],
    completedToolResults: [],
    accumulatedRunMessages: [
      { role: 'user', content: opts.userMessageText ?? 'Test message' },
    ],
    systemPrompt: opts.systemPrompt ?? 'You are a helpful assistant.',
    activeObjective: opts.userMessageText ?? 'Test message',
    createdAt: now,
  });
}

// ---------------------------------------------------------------------------
// seedVaultAndApiKey — sets up vault + fake OpenAI API key
//
// Runs PBKDF2 derivation inside the browser via page.evaluate().
// This takes ~2-4s due to 600K iterations but is necessary for
// scenario 1 (navigation continuity) where we need the real OpenAI
// provider to be resolved so the HTTP call can be intercepted.
// ---------------------------------------------------------------------------

export async function seedVaultAndApiKey(page: Page): Promise<void> {
  await page.evaluate(
    async ({ dbName, passphrase, iterations, verificationPlaintext }) => {
      const encoder = new TextEncoder();

      // Generate salt
      const salt = crypto.getRandomValues(new Uint8Array(16));

      // Derive key via PBKDF2
      const keyMaterial = await crypto.subtle.importKey(
        'raw',
        encoder.encode(passphrase),
        'PBKDF2',
        false,
        ['deriveKey'],
      );
      const key = await crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt'],
      );

      // Encrypt verification plaintext
      const verificationIv = crypto.getRandomValues(new Uint8Array(12));
      const verificationCiphertext = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: verificationIv },
        key,
        encoder.encode(verificationPlaintext),
      );

      // Encrypt a fake API key
      const apiKeyIv = crypto.getRandomValues(new Uint8Array(12));
      const apiKeyCiphertext = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: apiKeyIv },
        key,
        encoder.encode('sk-e2e-test-fake-key-00000000'),
      );

      const now = new Date().toISOString();

      // Write records to IndexedDB
      const db: IDBDatabase = await new Promise((resolve, reject) => {
        const req = indexedDB.open(dbName);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });

      const tx = db.transaction('secretRecords', 'readwrite');
      const store = tx.objectStore('secretRecords');

      store.put({
        id: crypto.randomUUID(),
        name: '__vault_salt__',
        encryptedValue: salt.buffer,
        iv: new Uint8Array(12),
        createdAt: now,
        updatedAt: now,
      });

      store.put({
        id: crypto.randomUUID(),
        name: '__vault_verification__',
        encryptedValue: verificationCiphertext,
        iv: verificationIv,
        createdAt: now,
        updatedAt: now,
      });

      store.put({
        id: crypto.randomUUID(),
        name: 'provider_openai_api_key',
        encryptedValue: apiKeyCiphertext,
        iv: apiKeyIv,
        createdAt: now,
        updatedAt: now,
      });

      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      });
    },
    {
      dbName: DB_NAME,
      passphrase: VAULT_PASSPHRASE,
      iterations: PBKDF2_ITERATIONS,
      verificationPlaintext: VERIFICATION_PLAINTEXT,
    },
  );
}

// ---------------------------------------------------------------------------
// Deterministic IDs for test coordination
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// seedApprovalRequest — for approval flow tests
// ---------------------------------------------------------------------------

export async function seedApprovalRequest(
  page: Page,
  opts: {
    id: string;
    runId: string;
    sessionId: string;
    action?: string;
    reason?: string;
    status?: string;
  },
): Promise<void> {
  const now = isoNow();
  await putRecord(page, 'approvalRequests', {
    id: opts.id,
    runId: opts.runId,
    sessionId: opts.sessionId,
    action: opts.action ?? 'risky_tool: {"target":"production"}',
    reason: opts.reason ?? 'Policy requires approval',
    options: ['approve', 'deny'],
    status: opts.status ?? 'pending',
    gatedAction: null,
    requestedAt: now,
  });
}

export const TEST_IDS = {
  sessionId: '10000000-0000-7000-8000-e2etest000001',
  userMessageId: '10000000-0000-7000-8000-e2etest000002',
  assistantMessageId: '10000000-0000-7000-8000-e2etest000003',
  runId: '10000000-0000-7000-8000-e2etest000004',
  checkpointId: '10000000-0000-7000-8000-e2etest000005',
  approvalRequestId: '10000000-0000-7000-8000-e2etest000006',
};
