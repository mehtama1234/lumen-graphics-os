import { expect, test, type Page } from '@playwright/test';

/**
 * /guide scale-model routes against the real API in mock worker mode.
 * Checks: no console errors, no sideways scroll, leaders never cross faces,
 * drawing text >= 13 px, the bundle queue filled from live requests, and the
 * deck's keyboard + 16:9 behaviour.
 */

const PAGES = ['/guide', '/guide/how', '/guide/evidence', '/guide/queue', '/guide/deck'] as const;
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'small phone', width: 360, height: 740 },
] as const;

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function layoutReport(page: Page) {
  return page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const crossings = [...document.querySelectorAll('svg.model')]
      .filter((s) => s.getBoundingClientRect().width > 0)
      .map((s) => Number(s.getAttribute('data-cross')));
    let minTextPx = 99;
    for (const t of document.querySelectorAll('svg text')) {
      const svg = t.closest('svg');
      if (!svg || !t.getBoundingClientRect().width || t.closest('.stage')) continue;
      const vb = svg.viewBox.baseVal;
      const k = vb && vb.width ? svg.getBoundingClientRect().width / vb.width : 1;
      minTextPx = Math.min(minTextPx, parseFloat(t.getAttribute('font-size') ?? '13') * k);
    }
    return { overflow, crossings, minTextPx };
  });
}

for (const vp of VIEWPORTS) {
  for (const path of PAGES) {
    test(`${path} renders cleanly on ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(page.getByTestId('guide-root')).toBeVisible();
      const r = await layoutReport(page);
      expect(r.overflow, 'horizontal page scroll').toBeLessThanOrEqual(0);
      expect(r.crossings.every((c) => c === 0), `leader crossings ${r.crossings}`).toBe(true);
      expect(r.minTextPx, 'smallest drawing text').toBeGreaterThanOrEqual(12.95);
      expect(errors).toEqual([]);
    });
  }
}

test('home: the exploded/assembled toggle is keyboard reachable and keeps leaders clear', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/guide');
  const toggle = page.getByTestId('guide-explode-toggle');
  await toggle.focus();
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle).toContainText('exploded');
  await page.waitForTimeout(800);
  const r = await layoutReport(page);
  expect(r.crossings.every((c) => c === 0)).toBe(true);
});

test('queue: rows come from the live API (assets, product runs, gate evaluations)', async ({ page }) => {
  const runs: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && /\/v1\/(surface|contact|shader|motion|twin)\//.test(req.url())) runs.push(req.url());
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/guide/queue');
  const table = page.getByTestId('guide-queue-table');
  await expect(table).toBeVisible();
  await expect(page.getByTestId('guide-queue-worker')).toContainText('mock');
  await expect(table.getByText(/Inv [2-6] · PASS/).first()).toBeVisible();
  await expect(table.locator('[data-ghost="true"]').first()).toBeVisible();
  await expect.poll(() => runs.length).toBeGreaterThanOrEqual(5);
  await table.getByRole('button').first().click();
  await expect(page.getByTestId('guide-queue-detail')).toContainText(/[a-f0-9]{64}/);
});

test('deck: arrow keys move slides, the stage stays 16:9, and full screen toggles', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/guide/deck');
  const count = page.getByTestId('guide-deck-count');
  await expect(count).toHaveText('1 / 5');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(count).toHaveText('3 / 5');
  await expect(page).toHaveURL(/#s3$/);
  const slide = await page.locator('.slide.on').boundingBox();
  expect(slide).not.toBeNull();
  expect(Math.abs(slide!.width / slide!.height - 16 / 9)).toBeLessThan(0.01);
  const full = page.getByTestId('guide-deck-full');
  await full.click();
  await expect(full).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(full).toHaveAttribute('aria-pressed', 'false');
});

test('deck on a phone shows the slide text block', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/guide/deck#s4');
  await expect(page.getByTestId('guide-deck-notes')).toBeVisible();
  await expect(page.getByTestId('guide-deck-notes')).toContainText('What is not proven');
});
