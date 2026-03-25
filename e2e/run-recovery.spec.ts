import { test, expect, type Route } from '@playwright/test';
import {
  clearDatabase,
  seedOnboarding,
  seedSession,
  seedMessage,
  seedRun,
  seedCheckpoint,
  seedApprovalRequest,
  seedVaultAndApiKey,
  TEST_IDS,
  waitForDbReady,
} from './helpers/seed-db';
import { buildOpenAiSseCompletion } from './helpers/openai-sse';

// Next.js injects its own role="alert" element (__next-route-announcer__),
// so we target our recovery banner specifically by its class.
const RECOVERY_BANNER = '[role="alert"].border-amber-500\\/50';

test.describe('Run Recovery System', () => {
  // Vault PBKDF2 derivation (600K iterations) can take ~2-4s in browser;
  // combined with app boot and run lifecycle, 90s gives ample margin.
  test.setTimeout(90_000);

  test.beforeEach(async ({ page }) => {
    // 1. Navigate to origin so Dexie initializes the DB schema
    await page.goto('/', { waitUntil: 'networkidle' });
    // 2. Clear all data for test isolation
    await clearDatabase(page);
    // 3. Reload so Dexie re-creates the empty DB
    await page.reload({ waitUntil: 'networkidle' });
    await waitForDbReady(page);
    // 4. Seed onboarding bypass data (app is on welcome screen, that's fine)
    await seedOnboarding(page);
    // Each test seeds its own scenario data, then reloads to pick up all data
  });

  // =========================================================================
  // Scenario 1: Navigation Continuity
  // =========================================================================

  test('active run continues across in-app navigation', async ({ page }) => {
    // Seed vault so the real OpenAI provider is resolved (not LocalFallback)
    await seedVaultAndApiKey(page);

    // Intercept OpenAI API — hold the request pending to keep the run in-flight.
    // page.route persists across navigations/reloads in Playwright.
    let pendingRoute: Route | null = null;
    await page.route('**/api.openai.com/**', (route) => {
      pendingRoute = route;
      // Intentionally NOT fulfilling — keeps the run active
    });

    // Reload to pick up all seeded data (onboarding + vault)
    await page.reload();

    // Wait for app shell to be ready (onboarding bypassed)
    await expect(page.getByRole('navigation')).toBeVisible({ timeout: 15000 });

    // Create a new chat session
    const newChatButton = page.getByRole('button', { name: /new chat/i });
    await expect(newChatButton).toBeVisible({ timeout: 10000 });
    await newChatButton.click();

    // Wait for composer to be ready
    const messageInput = page.getByLabel('Message input');
    await expect(messageInput).toBeEnabled({ timeout: 10000 });

    // Send a message to start a run
    await messageInput.fill('Tell me a story');
    await messageInput.press('Enter');

    // Wait for the user message to appear in chat (confirms run started)
    await expect(page.getByText('Tell me a story')).toBeVisible({ timeout: 10000 });

    // Wait briefly for the run to actually begin making the LLM call
    // The OpenAI route handler will capture it
    await page.waitForTimeout(2000);

    // Navigate away to Settings
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByText('Settings')).toBeVisible({ timeout: 10000 });

    // Navigate back to the chat session via sidebar
    const sessionItem = page.getByRole('listitem').first();
    await expect(sessionItem).toBeVisible({ timeout: 10000 });
    await sessionItem.click();

    // Verify: no recovery banner (run was not interrupted by in-app navigation)
    await expect(page.locator(RECOVERY_BANNER)).not.toBeVisible();

    // Now fulfill the pending OpenAI request to let the run complete
    if (pendingRoute) {
      await pendingRoute.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: buildOpenAiSseCompletion('Once upon a time, there was a test that passed.'),
      });

      // Verify: assistant response appears (run completed successfully)
      await expect(page.getByText(/Once upon a time/i)).toBeVisible({ timeout: 15000 });
    } else {
      // If the route was never hit, the LocalFallbackProvider handled it
      // (vault unlock may have failed). The run should still have completed
      // without any recovery banner — that's the key assertion.
      await expect(page.getByText(/I received/i)).toBeVisible({ timeout: 15000 });
    }
  });

  // =========================================================================
  // Scenario 2: Reload Interruption Recovery
  // =========================================================================

  test('interrupted run is detected after page reload', async ({ page }) => {
    // Seed a session with a user message and an active run (no checkpoint)
    await seedSession(page, { sessionId: TEST_IDS.sessionId, title: 'E2E Recovery Test' });
    await seedMessage(page, {
      id: TEST_IDS.userMessageId,
      sessionId: TEST_IDS.sessionId,
      role: 'user',
      text: 'Hello',
    });
    await seedRun(page, {
      id: TEST_IDS.runId,
      sessionId: TEST_IDS.sessionId,
      status: 'running',
      toolCallsExecuted: 2,
    });

    // Reload — app boots, recoverOrphanedState detects the running run
    await page.reload();
    await expect(page.getByRole('navigation')).toBeVisible({ timeout: 15000 });

    // Click the seeded session in the sidebar
    await expect(page.getByText('E2E Recovery Test')).toBeVisible({ timeout: 10000 });
    await page.getByText('E2E Recovery Test').click();

    // Verify: recovery banner appears
    const banner = page.locator(RECOVERY_BANNER);
    await expect(banner).toBeVisible({ timeout: 10000 });

    // Verify: classified as retryable (no checkpoint, has user message)
    await expect(banner.getByText(/interrupted/i)).toBeVisible();
    await expect(banner.getByRole('button', { name: /retry from last message/i })).toBeVisible();

    // Verify: session remains in sidebar (not lost)
    await expect(page.getByText('E2E Recovery Test')).toBeVisible();
  });

  // =========================================================================
  // Scenario 3: Retry from Last User Message
  // =========================================================================

  test('retry creates a new run from the last user message', async ({ page }) => {
    const userMessageText = 'Test retry message';

    // Seed session, user message, and active run (no checkpoint → retryable)
    await seedSession(page, { sessionId: TEST_IDS.sessionId, title: 'E2E Retry Test' });
    await seedMessage(page, {
      id: TEST_IDS.userMessageId,
      sessionId: TEST_IDS.sessionId,
      role: 'user',
      text: userMessageText,
    });
    await seedRun(page, {
      id: TEST_IDS.runId,
      sessionId: TEST_IDS.sessionId,
      status: 'running',
    });

    // Reload to trigger recovery
    await page.reload();
    await expect(page.getByRole('navigation')).toBeVisible({ timeout: 15000 });

    // Navigate to the session
    await expect(page.getByText('E2E Retry Test')).toBeVisible({ timeout: 10000 });
    await page.getByText('E2E Retry Test').click();

    // Verify recovery banner with retry option
    const banner = page.locator(RECOVERY_BANNER);
    await expect(banner).toBeVisible({ timeout: 10000 });
    const retryButton = banner.getByRole('button', { name: /retry from last message/i });
    await expect(retryButton).toBeVisible();

    // Click retry — triggers a new run via LocalFallbackProvider
    await retryButton.click();

    // Verify: banner disappears
    await expect(banner).not.toBeVisible({ timeout: 10000 });

    // Verify: run completes — LocalFallbackProvider echoes the message
    await expect(page.getByText(/I received/i)).toBeVisible({ timeout: 20000 });
  });

  // =========================================================================
  // Scenario 4: Resume from Safe Checkpoint
  // =========================================================================

  test('resume continues from a valid checkpoint', async ({ page }) => {
    const userMessageText = 'Test resume message';

    // Seed session, user message, active run WITH checkpoint → resumable
    await seedSession(page, { sessionId: TEST_IDS.sessionId, title: 'E2E Resume Test' });
    await seedMessage(page, {
      id: TEST_IDS.userMessageId,
      sessionId: TEST_IDS.sessionId,
      role: 'user',
      text: userMessageText,
    });
    await seedRun(page, {
      id: TEST_IDS.runId,
      sessionId: TEST_IDS.sessionId,
      status: 'running',
      toolCallsExecuted: 3,
    });
    await seedCheckpoint(page, {
      id: TEST_IDS.checkpointId,
      runId: TEST_IDS.runId,
      sessionId: TEST_IDS.sessionId,
      phase: 'pre_llm_call',
      iteration: 2,
      systemPrompt: 'You are a helpful assistant.',
      userMessageText,
    });

    // Reload to trigger recovery
    await page.reload();
    await expect(page.getByRole('navigation')).toBeVisible({ timeout: 15000 });

    // Navigate to the session
    await expect(page.getByText('E2E Resume Test')).toBeVisible({ timeout: 10000 });
    await page.getByText('E2E Resume Test').click();

    // Verify recovery banner with resume option
    const banner = page.locator(RECOVERY_BANNER);
    await expect(banner).toBeVisible({ timeout: 10000 });
    await expect(banner.getByText(/checkpoint is available/i)).toBeVisible();
    const resumeButton = banner.getByRole('button', { name: /^resume$/i });
    await expect(resumeButton).toBeVisible();

    // Verify: NOT showing retry (it should be resume)
    await expect(banner.getByRole('button', { name: /retry/i })).not.toBeVisible();

    // Click resume — triggers resume via LocalFallbackProvider
    await resumeButton.click();

    // Verify: banner disappears
    await expect(banner).not.toBeVisible({ timeout: 10000 });

    // Verify: run completes — assistant response appears
    await expect(page.getByText(/I received/i)).toBeVisible({ timeout: 20000 });
  });

  // =========================================================================
  // Scenario 5: Approval-Blocked Run Recovery
  // =========================================================================

  test('waiting_approval run shows blocked_on_approval banner after reload', async ({ page }) => {
    // Seed a session with a waiting_approval run and a pending approval request
    await seedSession(page, { sessionId: TEST_IDS.sessionId, title: 'E2E Approval Test' });
    await seedMessage(page, {
      id: TEST_IDS.userMessageId,
      sessionId: TEST_IDS.sessionId,
      role: 'user',
      text: 'Do something risky',
    });
    await seedRun(page, {
      id: TEST_IDS.runId,
      sessionId: TEST_IDS.sessionId,
      status: 'waiting_approval',
      toolCallsExecuted: 1,
    });
    await seedCheckpoint(page, {
      id: TEST_IDS.checkpointId,
      runId: TEST_IDS.runId,
      sessionId: TEST_IDS.sessionId,
      phase: 'post_tool_calls_received',
      iteration: 1,
      systemPrompt: 'You are a helpful assistant.',
      userMessageText: 'Do something risky',
    });
    await seedApprovalRequest(page, {
      id: TEST_IDS.approvalRequestId,
      runId: TEST_IDS.runId,
      sessionId: TEST_IDS.sessionId,
      action: 'risky_tool: {"target":"production"}',
      reason: 'Policy requires approval',
      status: 'pending',
    });

    // Reload — app boots, recovery detects waiting_approval run
    await page.reload();
    await expect(page.getByRole('navigation')).toBeVisible({ timeout: 15000 });

    // Navigate to the session
    await expect(page.getByText('E2E Approval Test')).toBeVisible({ timeout: 10000 });
    await page.getByText('E2E Approval Test').click();

    // Verify: recovery banner shows blocked_on_approval state
    const banner = page.locator(RECOVERY_BANNER);
    await expect(banner).toBeVisible({ timeout: 10000 });
    await expect(banner.getByText(/approval/i)).toBeVisible();

    // Verify: run is still waiting_approval (not interrupted)
    // The banner should NOT show resume/retry buttons (only dismiss)
    await expect(banner.getByRole('button', { name: /^resume$/i })).not.toBeVisible();
    await expect(banner.getByRole('button', { name: /retry/i })).not.toBeVisible();
  });
});
