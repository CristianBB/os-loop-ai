import { test, expect } from '@playwright/test';

test.describe('Application Shell', () => {
  test('loads and shows the three-region shell', async ({ page }) => {
    await page.goto('/');

    const nav = page.getByRole('navigation');
    await expect(nav).toBeVisible();

    const main = page.getByRole('main');
    await expect(main).toBeVisible();

    const aside = page.getByRole('complementary');
    await expect(aside).toBeVisible();
  });

  test('displays OS Loop AI branding', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(/OS Loop AI/i)).toBeVisible();
  });

  test('shows not-found page for invalid routes', async ({ page }) => {
    await page.goto('/some-nonexistent-route');
    await expect(page.getByText(/not found/i)).toBeVisible();
  });
});
