import { expect, test } from '@playwright/test';

const PAGES = ['/', '/dashboard', '/dashboard/documents', '/dashboard/analytics', '/dashboard/team', '/dashboard/settings'];

for (const width of [375, 1440]) {
  test(`every page loads without errors or sideways scrolling at ${width}px`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.setViewportSize({ width, height: 800 });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} is too wide`).toBeLessThanOrEqual(0);
    }
    expect(errors).toEqual([]);
  });
}

test('language and theme are remembered', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'हि' }).click();
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('मंज़ूरी से पहले बदलाव पकड़ें');
});

test('reduced motion shows everything at once and keeps it still', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message)); // includes React hydration errors
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByText('The names do not match').first()).toHaveCSS('opacity', '1');
  const title = page.getByRole('heading', { level: 1 });
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(title.locator('..')).toHaveCSS('opacity', '1');
  await expect(title.locator('..')).toHaveCSS('transform', 'none');
  await expect(page.getByText('88', { exact: true })).toBeAttached();
  expect(errors).toEqual([]);
});

test('the hero still has a picture without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === 'webgl2' ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
  await page.goto('/');
  await expect(page.locator('.light-table')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});
