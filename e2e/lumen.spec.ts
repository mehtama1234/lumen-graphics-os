import {
  expect,
  test,
  type Locator,
  type Page,
  type Request,
  type Response,
} from '@playwright/test';

interface RuntimeGuards {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  assertClean: () => void;
}

const SHA256_REGEX = /[a-f0-9]{64}/;
const SHORT_OR_FULL_SHA_REGEX = /[a-f0-9]{8,64}/i;
const PASS_GATE_REGEX = /\bPASS\b/i;
const NON_PASS_GATE_REGEX = /GATED_BLOCKED|SAFE_HOLD|CALIBRATION_REQUIRED/i;
const ANY_GATE_REGEX = /PASS|GATED_BLOCKED|SAFE_HOLD|CALIBRATION_REQUIRED/i;
const WS_CONNECTED_REGEX = /connected|live|60\s*hz|streaming|open/i;

function attachRuntimeGuards(page: Page): RuntimeGuards {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('response', (res: Response) => {
    if (res.status() >= 400) {
      failedRequests.push(`HTTP ${res.status()} ${res.url()}`);
    }
  });

  page.on('requestfailed', (req: Request) => {
    const url = req.url();
    const reason = req.failure()?.errorText ?? 'unknown';
    // Ignore benign ERR_ABORTED on live WebSocket or SSE streams during route navigation/unmount
    if (
      reason.includes('ERR_ABORTED') &&
      (url.includes('/v1/contact/stream') || url.includes('/v1/shader/relight'))
    ) {
      return;
    }
    failedRequests.push(`FAILED (${reason}) ${url}`);
  });

  return {
    consoleErrors,
    pageErrors,
    failedRequests,
    assertClean: () => {
      expect(consoleErrors, `Unexpected console.error: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Unexpected pageerror: ${pageErrors.join(' | ')}`).toEqual([]);
      expect(failedRequests, `Unexpected failed requests: ${failedRequests.join(' | ')}`).toEqual(
        [],
      );
    },
  };
}

/**
 * Sets a toggle control (<input type="checkbox">, <button role="switch">, or <button aria-pressed>)
 * to the desired boolean state without coupling to a specific DOM tag implementation.
 */
async function setToggleState(locator: Locator, desired: boolean): Promise<void> {
  await expect(locator).toBeVisible();
  const state = await locator.evaluate((el) => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'input' && (el as HTMLInputElement).type === 'checkbox') {
      return { known: true, active: (el as HTMLInputElement).checked };
    }
    const ariaChecked = el.getAttribute('aria-checked');
    if (ariaChecked === 'true' || ariaChecked === 'false') {
      return { known: true, active: ariaChecked === 'true' };
    }
    const ariaPressed = el.getAttribute('aria-pressed');
    if (ariaPressed === 'true' || ariaPressed === 'false') {
      return { known: true, active: ariaPressed === 'true' };
    }
    const descendantCheckbox = el.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement | null;
    if (descendantCheckbox) {
      return { known: true, active: descendantCheckbox.checked };
    }
    const descendantSwitch = el.querySelector('[role="switch"][aria-checked], [aria-pressed]');
    if (descendantSwitch) {
      const descChecked = descendantSwitch.getAttribute('aria-checked');
      if (descChecked === 'true' || descChecked === 'false') {
        return { known: true, active: descChecked === 'true' };
      }
      const descPressed = descendantSwitch.getAttribute('aria-pressed');
      if (descPressed === 'true' || descPressed === 'false') {
        return { known: true, active: descPressed === 'true' };
      }
    }
    return { known: false, active: false };
  });

  if (!state.known || state.active !== desired) {
    await locator.click();
  }
}

const ROUTES = [
  { product: 'surface', path: '/surface', navTestId: 'nav-surface', viewTestId: 'surface-view' },
  { product: 'contact', path: '/contact', navTestId: 'nav-contact', viewTestId: 'contact-view' },
  { product: 'shader', path: '/shader', navTestId: 'nav-shader', viewTestId: 'shader-view' },
  { product: 'motion', path: '/motion', navTestId: 'nav-motion', viewTestId: 'motion-view' },
  { product: 'twin', path: '/twin', navTestId: 'nav-twin', viewTestId: 'twin-view' },
] as const;

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
] as const;

const THEMES = ['research-light', 'research-dark'] as const;

test.describe('Tier 1 — Root Redirect & Smoke Health', () => {
  test('root / redirects to /surface and renders provenance, C2PA badge, and 5-rung Why-Ladder', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });

    await expect(page).toHaveURL(/\/surface$/);
    await expect(page.getByTestId('surface-view')).toBeVisible();
    await expect(page.getByTestId('gate-status-pill')).toBeVisible();
    await expect(page.getByTestId('active-asset-sha')).toBeVisible();
    await expect(page.getByTestId('c2pa-badge')).toBeVisible();
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);
    await expect(page.getByTestId('why-ladder-list').locator('li')).toHaveCount(5);

    guards.assertClean();
  });
});

test.describe('Tier 2 — Route, Viewport, and Theme Matrix (5 x 2 x 2)', () => {
  for (const viewport of VIEWPORTS) {
    for (const theme of THEMES) {
      test(`all 5 routes render cleanly on ${viewport.name} (${viewport.width}x${viewport.height}) in ${theme}`, async ({
        page,
      }) => {
        const guards = attachRuntimeGuards(page);
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto('/surface', { waitUntil: 'load' });
        await expect(page.getByTestId('surface-view')).toBeVisible();

        if (theme === 'research-dark') {
          await page.getByTestId('theme-toggle').click();
        }

        for (const route of ROUTES) {
          await test.step(`${route.path} (${viewport.name}, ${theme})`, async () => {
            await page.getByTestId(route.navTestId).click();
            await expect(page).toHaveURL(new RegExp(`${route.path}$`));
            await expect(page.getByTestId(route.viewTestId)).toBeVisible();

            const activeTheme = await page.evaluate(
              () => document.documentElement.dataset.theme ?? '',
            );
            expect(activeTheme).toBe(theme);

            if (route.product === 'contact') {
              await expect(page.getByTestId('contact-ws-status')).toBeVisible();
              await expect(page.getByTestId('contact-ws-status')).toContainText(
                WS_CONNECTED_REGEX,
              );
            }

            const overflow = await page.evaluate(() => ({
              scrollWidth: document.documentElement.scrollWidth,
              clientWidth: document.documentElement.clientWidth,
            }));
            expect(
              overflow.scrollWidth,
              `Horizontal overflow on ${route.path} (${viewport.name}, ${theme}): scrollWidth=${overflow.scrollWidth} > clientWidth=${overflow.clientWidth}`,
            ).toBeLessThanOrEqual(overflow.clientWidth);

            guards.assertClean();
          });
        }
      });
    }
  }
});

test.describe('Tier 2 — Mobile Inspector Drawer (390x844)', () => {
  test('opens mobile inspector drawer via mobile-inspector-toggle, verifies provenance & 5-rung Why-Ladder, and closes cleanly', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/surface', { waitUntil: 'load' });
    await expect(page.getByTestId('surface-view')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Area Lock' })).toBeAttached();

    const toggle = page.getByTestId('mobile-inspector-toggle');
    await expect(toggle).toBeVisible();
    await toggle.click();

    const drawer = page.getByTestId('inspector-drawer');
    await expect(drawer).toBeVisible();
    await expect(page.getByTestId('c2pa-badge')).toBeVisible();
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);
    await expect(page.getByTestId('why-ladder-list').locator('li')).toHaveCount(5);

    const inspectorTabs = drawer.getByRole('tab');
    await expect(inspectorTabs).toHaveCount(3);
    await inspectorTabs.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(inspectorTabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('gate-scorecard')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(inspectorTabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('research-receipt-card')).toBeVisible();

    const closeBtn = page.getByTestId('inspector-close-btn');
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();

    await expect
      .poll(async () => {
        if ((await drawer.count()) === 0) {
          return true;
        }
        return await drawer.evaluate((el) => {
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          const hiddenAttr = el.getAttribute('aria-hidden') === 'true';
          const hiddenStyle = style.display === 'none' || style.visibility === 'hidden';
          const offscreen =
            rect.left >= window.innerWidth - 1 ||
            rect.right <= 1 ||
            rect.top >= window.innerHeight - 1 ||
            rect.bottom <= 1;
          return hiddenAttr || hiddenStyle || offscreen;
        });
      })
      .toBe(true);

    guards.assertClean();
  });
});

test.describe('Tier 3 — Per-Product Interactive Flows & Non-Compensatory Gates', () => {
  test('/surface: toggling area lock and running reconstruction updates gate evaluation and canonical bundle SHA-256', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/surface', { waitUntil: 'load' });
    await expect(page.getByTestId('surface-view')).toBeVisible();
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);

    const initialSha = (await page.getByTestId('bundle-sha256').innerText()).trim();
    const initialGate = (await page.getByTestId('gate-status-pill').innerText()).trim();

    await setToggleState(page.getByTestId('surface-area-lock-toggle'), false);
    await page.getByTestId('surface-run-btn').click();

    await expect
      .poll(async () => {
        const sha = (await page.getByTestId('bundle-sha256').innerText()).trim();
        const gate = (await page.getByTestId('gate-status-pill').innerText()).trim();
        return sha !== initialSha || gate !== initialGate;
      })
      .toBe(true);
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);
    await expect(page.getByTestId('gate-status-pill')).toContainText(ANY_GATE_REGEX);

    await setToggleState(page.getByTestId('surface-area-lock-toggle'), true);
    await page.getByTestId('surface-run-btn').click();

    await expect(page.getByTestId('gate-status-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);

    guards.assertClean();
  });

  test('/contact: 60 Hz WebSocket streams telemetry and toggling IPC barrier drives non-compensatory gate transition & recovery', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/contact', { waitUntil: 'load' });
    await expect(page.getByTestId('contact-view')).toBeVisible();

    await expect(page.getByTestId('contact-ws-status')).toContainText(WS_CONNECTED_REGEX);
    await expect(page.getByTestId('gate-status-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('contact-barrier-toggle')).toHaveAttribute('role', 'switch');

    await setToggleState(page.getByTestId('contact-barrier-toggle'), false);
    await expect(page.getByTestId('gate-status-pill')).toContainText(NON_PASS_GATE_REGEX);

    await setToggleState(page.getByTestId('contact-barrier-toggle'), true);
    await expect(page.getByTestId('gate-status-pill')).toContainText(PASS_GATE_REGEX);

    guards.assertClean();
  });

  test('/shader: SSE /v1/shader/relight streams progressive passes and toggling importance sampling updates Evidence Bundle', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/shader', { waitUntil: 'load' });
    await expect(page.getByTestId('shader-view')).toBeVisible();

    await setToggleState(page.getByTestId('shader-importance-toggle'), true);
    await page.getByTestId('shader-relight-btn').click();
    await expect(page.getByTestId('shader-progress')).toBeVisible();
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);
    const firstSha = (await page.getByTestId('bundle-sha256').innerText()).trim();

    await setToggleState(page.getByTestId('shader-importance-toggle'), false);
    await page.getByTestId('shader-relight-btn').click();
    await expect(page.getByTestId('shader-progress')).toBeVisible();
    await expect
      .poll(async () => (await page.getByTestId('bundle-sha256').innerText()).trim())
      .not.toBe(firstSha);
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);
    await expect(page.getByTestId('gate-status-pill')).toContainText(ANY_GATE_REGEX);

    await setToggleState(page.getByTestId('shader-importance-toggle'), true);
    await page.getByTestId('shader-relight-btn').click();
    await expect(page.getByTestId('gate-status-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);

    guards.assertClean();
  });

  test('/motion: disabling floor lock triggers non-compensatory gate violation and re-enabling restores PASS', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/motion', { waitUntil: 'load' });
    await expect(page.getByTestId('motion-view')).toBeVisible();

    await setToggleState(page.getByTestId('motion-floor-lock-toggle'), false);
    await page.getByTestId('motion-run-btn').click();
    await expect(page.getByTestId('gate-status-pill')).toContainText(NON_PASS_GATE_REGEX);
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);

    await setToggleState(page.getByTestId('motion-floor-lock-toggle'), true);
    await page.getByTestId('motion-run-btn').click();
    await expect(page.getByTestId('gate-status-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);

    guards.assertClean();
  });

  test('/twin: verifies ΔE2000 & Sightline interop readout and foveated toggle updates canonical Evidence Bundle', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/twin', { waitUntil: 'load' });
    await expect(page.getByTestId('twin-view')).toBeVisible();

    await page.getByLabel('Color Profile').selectOption('Rec2020');
    await page.getByLabel('USD Layer Override').fill('/World/Materials/Override');

    await setToggleState(page.getByTestId('twin-foveated-toggle'), true);
    await page.getByTestId('twin-run-btn').click();

    const twinView = page.getByTestId('twin-view');
    await expect(twinView).toContainText(/ΔE2000|Delta\s*E/i);
    await expect(twinView).toContainText(/Sightline/i);
    await expect(page.getByTestId('gate-status-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);
    const firstSha = (await page.getByTestId('bundle-sha256').innerText()).trim();

    await setToggleState(page.getByTestId('twin-foveated-toggle'), false);
    await page.getByTestId('twin-run-btn').click();

    await expect
      .poll(async () => (await page.getByTestId('bundle-sha256').innerText()).trim())
      .not.toBe(firstSha);
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);
    await expect(page.getByTestId('gate-status-pill')).toContainText(ANY_GATE_REGEX);

    guards.assertClean();
  });
});

test.describe('Tier 4 — Cross-Product Stateful Asset Pinning Workflow', () => {
  test('pinning a new content-addressed asset persists active-asset-sha across all 5 products with valid Evidence Bundles', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/surface', { waitUntil: 'load' });
    await expect(page.getByTestId('surface-view')).toBeVisible();

    const activeAssetSha = page.getByTestId('active-asset-sha');
    await expect(activeAssetSha).toBeVisible();
    await expect(activeAssetSha).toContainText(SHORT_OR_FULL_SHA_REGEX);
    const initialAssetSha = (await activeAssetSha.innerText()).trim();

    await page.getByTestId('pin-asset-btn').click();

    await expect
      .poll(async () => (await activeAssetSha.innerText()).trim())
      .not.toBe(initialAssetSha);
    await expect(activeAssetSha).toContainText(SHORT_OR_FULL_SHA_REGEX);
    const pinnedAssetSha = (await activeAssetSha.innerText()).trim();

    const traversalOrder = [
      ROUTES[1], // /contact
      ROUTES[2], // /shader
      ROUTES[3], // /motion
      ROUTES[4], // /twin
      ROUTES[0], // /surface
    ];

    for (const route of traversalOrder) {
      await test.step(`verify pinned asset on ${route.path}`, async () => {
        await page.getByTestId(route.navTestId).click();
        await expect(page).toHaveURL(new RegExp(`${route.path}$`));
        await expect(page.getByTestId(route.viewTestId)).toBeVisible();
        await expect(activeAssetSha).toHaveText(pinnedAssetSha);
        await expect(page.getByTestId('c2pa-badge')).toBeVisible();
        await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);
      });
    }

    guards.assertClean();
  });
});
