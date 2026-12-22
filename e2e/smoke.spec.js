import { test, expect } from '@playwright/test';

// Seeded by e2e/start-server.mjs (DEMO_ADMIN_PASSWORD is set there, not the built-in default).
const ADMIN = { email: 'admin@smartstock.com', password: 'e2e-demo-password' };

async function login(page) {
  await page.goto('/');
  // Landing page first; Open demo leads to the unchanged login screen.
  await page.getByRole('button', { name: /Open demo/ }).first().click();
  await page.getByPlaceholder('Email Address').fill(ADMIN.email);
  await page.getByPlaceholder('Password', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  // Dashboard is the landing page after login.
  await expect(page.getByText('Total Sales')).toBeVisible();
}

test('demo admin can log in and the dashboard shows seeded data', async ({ page }) => {
  await login(page);
  await expect(page.getByText('Top Selling')).toBeVisible();
  await expect(page.getByText('Profit', { exact: true })).toBeVisible();
});

test('inventory lists seeded products, search filters, and a product opens its insight', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Products' }).click();

  const search = page.getByPlaceholder('Search by Name or SKU...');
  await expect(search).toBeVisible();
  await search.fill('Bluetooth Speaker Z');

  const row = page.getByRole('row').filter({ hasText: 'Bluetooth Speaker Z' });
  await expect(row).toBeVisible();
  // Click the product name, not the row center: the row's middle cells hold
  // stopPropagation buttons (stock stepper / actions), so a center click can
  // land on one of those instead of opening the insight modal, depending on
  // viewport width.
  await row.getByText('Bluetooth Speaker Z', { exact: true }).click();

  // Product insight modal opens. E2E runs without the AI service, so this exercises the
  // AI-down fallback: the modal must still show the product's stock data, a clear
  // forecast-unavailable note, and the standard (static-fallback) restock recommendation —
  // not an error in place of the product detail.
  await expect(page.getByRole('heading', { name: /Bluetooth Speaker Z/ })).toBeVisible();
  await expect(page.getByText('Current Stock', { exact: true })).toBeVisible();
  await expect(page.getByText(/AI forecast is unavailable right now/)).toBeVisible();
  await expect(page.getByText('Standard Restock Recommendation', { exact: true })).toBeVisible();
  await expect(page.getByText(/Could not load/)).toHaveCount(0);
});

test('sales report (forecast) page loads without the AI service', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Sales Report' }).click();
  await expect(page.getByRole('heading', { name: /Sales Report/ })).toBeVisible();
  await expect(page.getByText('Product Performance')).toBeVisible();
});

test('Atlas page loads without Ollama', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Atlas', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your Atlas for inventory' })).toBeVisible();
  await expect(page.getByPlaceholder(/Ask Atlas/)).toBeVisible();
  // No local LLM in this deployment, and the page must say so honestly.
  await expect(page.getByText(/Demo mode: Atlas's local LLM isn't running here/)).toBeVisible();
});

test('session persists across reload and logout returns to landing', async ({ page }) => {
  await login(page);
  await page.reload();
  await expect(page.getByText('Total Sales')).toBeVisible();

  await page.getByTitle('Log out').click();
  await expect(page.getByRole('button', { name: /Open demo/ }).first()).toBeVisible();
});

test('purchase order can be created manually and received from the Purchase Orders page', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Purchase Orders' }).click();
  await expect(page.getByRole('heading', { name: 'Purchase Orders' })).toBeVisible();

  await page.getByRole('button', { name: 'New Purchase Order' }).click();
  // First seeded product in the picker; quantity 5.
  const picker = page.locator('select').first();
  const firstSku = await picker.locator('option').nth(1).getAttribute('value');
  await picker.selectOption(firstSku);
  await page.locator('input[type="number"]').first().fill('5');
  await page.getByRole('button', { name: 'Place order' }).click();

  await expect(page.getByText(/Purchase order #\d+ placed/)).toBeVisible();
  await expect(page.getByText('Ordered', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Receive', exact: true }).first().click();
  await expect(page.getByText(/received — stock updated/)).toBeVisible();
  await expect(page.getByText('Received', { exact: true }).first()).toBeVisible();
});
