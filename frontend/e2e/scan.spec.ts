import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

async function scanSample(page: Page, label: string, verdict: string) {
  await page.goto('/dashboard');
  await page.getByRole('button', { name: label }).click();
  await expect(page.getByRole('heading', { name: verdict, exact: true })).toBeVisible();
}

const card = (page: Page, title: string) =>
  page.getByRole('heading', { name: title, exact: true }).locator('xpath=ancestor::div[contains(@class,"rounded-xl")][1]');

test('an edited document is reported as forged, with the reasons', async ({ page }) => {
  await scanSample(page, 'Name and photo swapped', 'Forged');
  await expect(card(page, 'Pixel tampering')).toContainText('Failed');
  await expect(card(page, 'QR code vs printed text')).toContainText('Failed');
  await expect(page.getByRole('row', { name: /Name Meera Nair Asha Verma/ })).toContainText('Mismatch');
  await expect(page.locator('html')).toHaveAttribute('data-verdict', 'forged');

  await page.getByRole('button', { name: 'Scan another' }).click();
  await expect(page.getByRole('heading', { name: 'Verify a document' })).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-verdict');
});

test('an untouched document is reported as genuine', async ({ page }) => {
  await scanSample(page, 'Untouched card', 'Genuine');
  await expect(card(page, 'QR code vs printed text')).toContainText('Passed');
});

test('a reviewer can decide, and the history keeps it', async ({ page }) => {
  await scanSample(page, 'Saved in Photoshop', 'Suspicious');
  await expect(page.getByText('This needs your review')).toBeVisible();
  const note = `Original card seen ${Date.now()}`;
  await page.getByLabel('Reason (optional)').fill(note);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Approved by a reviewer')).toBeVisible();

  await page.goto('/dashboard/documents');
  await page.getByLabel('Filter by review').selectOption('approved');
  const row = page.getByRole('listitem').filter({ hasText: note });
  await row.locator('summary').click();
  await expect(row.getByText(note)).toBeVisible();

  await row.getByRole('button', { name: 'Change decision' }).click();
  await row.getByRole('button', { name: 'Reject' }).click();
  await expect(row).toHaveCount(0); // it no longer matches the "Approved" filter
  await page.getByLabel('Filter by review').selectOption('rejected');
  await expect(row).toHaveCount(1);
});

test('the report downloads as a PDF', async ({ page }) => {
  await scanSample(page, 'Name and photo swapped', 'Forged');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download report' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^satya-kyc-report-[0-9a-f]{12}\.pdf$/);
  const file = await readFile(await download.path());
  expect(file.subarray(0, 5).toString()).toBe('%PDF-');
  // One picture only: the heatmap. The document picture would show the full ID number.
  expect(file.toString('latin1').match(/\/Subtype \/Image/g)).toHaveLength(1);
});

test('files that cannot be checked get a clear message', async ({ page }) => {
  await page.goto('/dashboard');
  const input = page.getByLabel('Choose a document');
  await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByText('Please choose a JPEG, PNG, WebP or PDF file.')).toBeVisible();
  await input.setInputFiles({ name: 'fake.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') });
  await expect(page.getByText('Not a readable JPEG, PNG, WebP or PDF file.')).toBeVisible();
});

test('a stopped server is explained', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await page.goto('/dashboard/documents');
  await expect(page.getByText('Server offline')).toBeVisible();
  await expect(page.getByText(/Cannot reach the verification server/)).toBeVisible();
});
