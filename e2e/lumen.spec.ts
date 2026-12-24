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
  { product: 'home', path: '/', navTestId: 'nav-home', viewTestId: 'home-view' },
  { product: 'surface', path: '/surface', navTestId: 'nav-surface', viewTestId: 'surface-view' },
  { product: 'contact', path: '/contact', navTestId: 'nav-contact', viewTestId: 'contact-view' },
  { product: 'shader', path: '/shader', navTestId: 'nav-shader', viewTestId: 'shader-view' },
  { product: 'motion', path: '/motion', navTestId: 'nav-motion', viewTestId: 'motion-view' },
  { product: 'twin', path: '/twin', navTestId: 'nav-twin', viewTestId: 'twin-view' },
  { product: 'csg', path: '/procedural-csg', navTestId: 'nav-csg', viewTestId: 'csg-view' },
] as const;

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
] as const;

const THEMES = ['research-light', 'research-dark'] as const;

test.describe('Tier 1 — Platform Home & Surface Provenance Smoke Health', () => {
  test('root / renders HomeView cleanly and navigates to /surface with provenance, C2PA badge, and 5-rung Why-Ladder', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });

    await expect(page.getByTestId('home-view')).toBeVisible();
    await page.getByTestId('nav-surface').click();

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

test.describe('Tier 2 — Route, Viewport, and Theme Matrix (8 x 2 x 2)', () => {
  for (const viewport of VIEWPORTS) {
    for (const theme of THEMES) {
      test(`all 7 Studio routes + /guide render cleanly on ${viewport.name} (${viewport.width}x${viewport.height}) in ${theme}`, async ({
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
            if (route.path === '/') {
              await expect(page).toHaveURL(/\/$/);
            } else {
              await expect(page).toHaveURL(new RegExp(`${route.path}$`));
            }
            const view = page.getByTestId(route.viewTestId);
            await expect(view).toBeVisible();
            await expect(view.locator('svg.lm-concept-svg').first()).toBeVisible();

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

        await test.step(`/guide (${viewport.name}, ${theme})`, async () => {
          await page.goto('/guide', { waitUntil: 'load' });
          await expect(page.locator('.guide')).toBeVisible();
          const overflow = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          }));
          expect(
            overflow.scrollWidth,
            `Horizontal overflow on /guide (${viewport.name}, ${theme}): scrollWidth=${overflow.scrollWidth} > clientWidth=${overflow.clientWidth}`,
          ).toBeLessThanOrEqual(overflow.clientWidth);
          guards.assertClean();
        });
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
    await expect(page.getByTestId('contact-gate-pill')).toContainText(/INVARIANT 3 PASS/i);
    await expect(page.getByTestId('contact-mode-ipc')).toBeVisible();
    await expect(page.getByTestId('contact-mode-euler')).toBeVisible();
    await expect(page.getByTestId('contact-barrier-toggle')).toHaveAttribute('role', 'switch');

    await setToggleState(page.getByTestId('contact-barrier-toggle'), false);
    await expect(page.getByTestId('gate-status-pill')).toContainText(NON_PASS_GATE_REGEX);
    await expect(page.getByTestId('contact-gate-pill')).toContainText(/SAFE_HOLD/i);
    await expect(page.getByTestId('contact-safe-hold-banner')).toBeVisible();

    await setToggleState(page.getByTestId('contact-barrier-toggle'), true);
    await expect(page.getByTestId('gate-status-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('contact-gate-pill')).toContainText(/INVARIANT 3 PASS/i);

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
    await expect(page.getByTestId('twin-interop-inspector')).toBeVisible();

    guards.assertClean();
  });

  test('Cmd+K command palette jumps across Home, ADR-004 CSG workbench, /guide, and SIGGRAPH 2026 pillars on desktop & mobile', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/surface', { waitUntil: 'load' });
    await expect(page.getByTestId('surface-view')).toBeVisible();

    // Open via keyboard shortcut Control+k on desktop
    await page.keyboard.press('Control+k');
    await expect(page.getByTestId('command-palette-dialog')).toBeVisible();

    // Jump to ADR-004 CSG Workbench (/procedural-csg)
    await page.getByTestId('command-palette-input').fill('ADR-004');
    await page.getByTestId('cmd-item-csg').click();
    await expect(page).toHaveURL(/\/procedural-csg$/);
    await expect(page.getByTestId('csg-view')).toBeVisible();

    // Reopen via topbar button and jump to SIGGRAPH 2026 Lab 07 pillar
    await page.getByTestId('command-palette-trigger').click();
    await expect(page.getByTestId('command-palette-dialog')).toBeVisible();
    await page.getByTestId('command-palette-input').fill('Lab 07');
    await page.getByTestId('cmd-item-lab07').click();
    await expect(page).toHaveURL(/\/twin$/);
    await expect(page.getByTestId('twin-view')).toBeVisible();
    await expect(page.getByTestId('highlighted-pillar-badge')).toContainText(
      'displays-perception-and-standards',
    );

    // Verify lazy-loaded SIGGRAPH 2026 SOTA Atlas expands and renders cleanly
    const sotaAtlas = page.getByTestId('siggraph-sota-atlas');
    await expect(sotaAtlas).toBeVisible();
    await sotaAtlas.locator('summary').click();
    await expect(sotaAtlas).toHaveAttribute('open', '');
    await expect(sotaAtlas.getByTestId('sota-pillar-lab07')).toBeVisible();
    await expect(sotaAtlas).toContainText('Perceptual ΔE2000 + HDR Tone Mapping');
    await expect(sotaAtlas).toContainText('Discrete Laplacian + Neural SDF');
    await expect(sotaAtlas).toContainText('IPC Barrier + MPM Contact');
    await expect(sotaAtlas).toContainText('OpenUSD Digital Twins + Sightline Interop');
    await expect(sotaAtlas).toContainText('Research Problem:');
    await expect(sotaAtlas).toContainText('Failure Boundary:');
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(hasOverflow).toBe(false);

    // Reopen and jump to /guide Scale Model
    await page.getByTestId('command-palette-trigger').click();
    await expect(page.getByTestId('command-palette-dialog')).toBeVisible();
    await page.getByTestId('command-palette-input').fill('Scale Model');
    await page.getByTestId('cmd-item-guide').click();
    await expect(page).toHaveURL(/\/guide$/);
    await expect(page.locator('.guide')).toBeVisible();

    // Mobile (390x844) Cmd+K test back in Studio
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/surface', { waitUntil: 'load' });
    await expect(page.getByTestId('surface-view')).toBeVisible();
    await page.getByTestId('command-palette-trigger').click();
    await expect(page.getByTestId('command-palette-dialog')).toBeVisible();
    await page.getByTestId('command-palette-input').fill('Home');
    await page.getByTestId('cmd-item-home').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('home-view')).toBeVisible();

    guards.assertClean();
  });

  test('/procedural-csg (and /csg alias): live ADR-004 Procedural CSG workbench verifies PASS, Disconnected Mate, AST Injection, and recovery', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Verify /csg alias resolves cleanly
    await page.goto('/csg', { waitUntil: 'load' });
    await expect(page.getByTestId('csg-view')).toBeVisible();

    // Verify canonical /procedural-csg route
    await page.goto('/procedural-csg', { waitUntil: 'load' });
    await expect(page.getByTestId('csg-view')).toBeVisible();

    // Initial valid connected assembly -> PASS
    await expect(page.getByTestId('csg-gate-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('csg-connectivity-pill')).toContainText(/ASSEMBLY CONNECTED/i);
    await expect(page.getByTestId('gate-status-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('csg-ast-status')).toContainText(/SAFE/i);
    await expect(page.getByTestId('csg-connectivity-status')).toContainText(/CONNECTED/i);
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);

    // Disconnected mate preset -> GATED_BLOCKED
    await page.getByTestId('csg-preset-disconnected').click();
    await expect(page.getByTestId('csg-gate-pill')).toContainText(NON_PASS_GATE_REGEX);
    await expect(page.getByTestId('csg-connectivity-pill')).toContainText(/DISCONNECTED GRAPH/i);
    await expect(page.getByTestId('gate-status-pill')).toContainText(NON_PASS_GATE_REGEX);
    await expect(page.getByTestId('csg-connectivity-status')).toContainText(/DISCONNECTED/i);

    // AST injection preset -> GATED_BLOCKED with forbidden_import
    await page.getByTestId('csg-preset-ast-injection').click();
    await expect(page.getByTestId('csg-gate-pill')).toContainText(NON_PASS_GATE_REGEX);
    await expect(page.getByTestId('csg-ast-status')).toContainText(/REJECTED/i);
    await expect(page.getByTestId('csg-ast-status')).toContainText(/forbidden_import/i);

    // Recovery back to valid connected assembly -> PASS
    await page.getByTestId('csg-preset-valid').click();
    await expect(page.getByTestId('csg-gate-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('csg-connectivity-pill')).toContainText(/ASSEMBLY CONNECTED/i);
    await expect(page.getByTestId('gate-status-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('bundle-sha256')).toHaveText(SHA256_REGEX);

    guards.assertClean();
  });

  test('/procedural-csg: ADR-005 Adaptive CSG Surgeon 3-tier routing, Anti-Degradation Guard, Cross-Task SVG, and Skill Bank (desktop light & dark)', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto('/procedural-csg', { waitUntil: 'load' });
    await expect(page.getByTestId('adaptive-csg-surgeon-panel')).toBeVisible();

    const svg = page.getByTestId('cross-task-composition-svg');
    await expect(svg).toBeVisible();
    const svgBox = await svg.boundingBox();
    expect(svgBox).not.toBeNull();
    expect(svgBox!.width).toBeGreaterThan(200);
    expect(svgBox!.height).toBeGreaterThan(60);

    // Live Skill Bank populated with all 4 seeded skills
    const skillBank = page.getByTestId('csg-skill-bank-list');
    await expect(skillBank).toBeVisible();
    await expect(skillBank).toContainText('non_manifold_seam');
    await expect(skillBank).toContainText('reflective_albedo_blowup');
    await expect(skillBank).toContainText('disconnected_hinge_mate');
    await expect(skillBank).toContainText('recosplat_pose_drift_handoff');

    // Scenario 1: Watertight Scan -> Tier 1 Fast Compiled 12 ms
    await page.getByTestId('adaptive-scenario-watertight').click();
    await expect(page.getByTestId('adaptive-tier-badge')).toContainText('FAST_COMPILED_SURFACE');
    await expect(page.getByTestId('adaptive-gate-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('adaptive-latency-readout')).toContainText('12 ms');
    await expect(page.getByTestId('adaptive-bundle-sha256')).toHaveText(SHA256_REGEX);

    // Scenario 2: Non-Manifold Seam -> Tier 2 Distilled Skill Hit 35 ms
    await page.getByTestId('adaptive-scenario-seam').click();
    await expect(page.getByTestId('adaptive-tier-badge')).toContainText('DISTILLED_CSG_SKILL_HIT');
    await expect(page.getByTestId('adaptive-gate-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('adaptive-latency-readout')).toContainText('35 ms');
    await expect(page.getByTestId('adaptive-csg-surgeon-panel')).toContainText(
      'skill-non-manifold-seam',
    );

    // Scenario 3: ReCoSplat Drift Handoff -> Tier 3 Agentic CSG Surgeon PASS + promotion
    await page.getByTestId('adaptive-scenario-recosplat').click();
    await expect(page.getByTestId('adaptive-tier-badge')).toContainText('AGENTIC_CSG_SURGEON');
    await expect(page.getByTestId('adaptive-gate-pill')).toContainText(PASS_GATE_REGEX);
    await expect(page.getByTestId('adaptive-bundle-sha256')).toHaveText(SHA256_REGEX);
    await expect(skillBank).toContainText('recosplat_drift_novel_voxel_seam');

    // Scenario 4: BRDF Energy Blowup -> Anti-Degradation Guard Preserves Baseline
    await page.getByTestId('adaptive-scenario-brdf-blowup').click();
    await expect(page.getByTestId('adaptive-tier-badge')).toContainText('AGENTIC_CSG_SURGEON');
    await expect(page.getByTestId('adaptive-gate-pill')).toContainText(/GATED_BLOCKED/i);
    await expect(page.getByTestId('adaptive-guard-banner')).toBeVisible();
    await expect(page.getByTestId('adaptive-guard-banner')).toContainText(/Baseline Preserved/i);

    // Toggle to research-dark and confirm layout & zero horizontal overflow
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'research-dark');
    await expect(svg).toBeVisible();
    const darkOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(darkOverflow).toBe(true);

    guards.assertClean();
  });

  test('/procedural-csg: ADR-005 Adaptive CSG Surgeon mobile (390x844) light & dark without overflow', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto('/procedural-csg', { waitUntil: 'load' });
    await expect(page.getByTestId('adaptive-csg-surgeon-panel')).toBeVisible();
    await expect(page.getByTestId('cross-task-composition-svg')).toBeVisible();
    await expect(page.getByTestId('csg-skill-bank-list')).toContainText('non_manifold_seam');

    // Light theme zero overflow
    const lightOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(lightOverflow).toBe(true);

    // Anti-Degradation Guard works on mobile
    await page.getByTestId('adaptive-scenario-brdf-blowup').click();
    await expect(page.getByTestId('adaptive-gate-pill')).toContainText(/GATED_BLOCKED/i);
    await expect(page.getByTestId('adaptive-guard-banner')).toBeVisible();

    // Dark theme zero overflow on mobile
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'research-dark');
    const darkOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(darkOverflow).toBe(true);

    guards.assertClean();
  });

  test('enhanced SIGGRAPH lab toys render cleanly (Contact oscilloscope, Shader 16.6 ms HUD + scrubber)', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto('/contact', { waitUntil: 'load' });
    await expect(page.getByTestId('contact-oscilloscope')).toBeVisible();
    await expect(page.getByTestId('contact-preset-euler')).toBeVisible();
    await expect(page.getByTestId('contact-mode-ipc')).toBeVisible();
    await expect(page.getByTestId('contact-mode-euler')).toBeVisible();
    await expect(page.getByTestId('contact-gate-pill')).toContainText(/INVARIANT 3 PASS/i);

    await page.goto('/shader', { waitUntil: 'load' });
    await expect(page.getByTestId('shader-frame-budget-hud')).toContainText('16.6 ms');
    await expect(page.getByTestId('shader-pass-scrubber')).toBeVisible();
    await expect(page.getByTestId('relight-gate-pill')).toContainText(/PASS \(60 FPS\)/i);
    await expect(page.getByLabel('Scrub progressive relighting pass')).toBeVisible();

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
      ROUTES[2], // /contact
      ROUTES[3], // /shader
      ROUTES[4], // /motion
      ROUTES[5], // /twin
      ROUTES[1], // /surface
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
