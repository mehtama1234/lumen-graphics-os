import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_ROOT = path.resolve(__dirname, '..');
const HEX_COLOR_RE = /#[0-9a-fA-F]{3,8}\b/g;

function walkFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

describe('Signal Desk UI Cascade Layers & Zero-Hex Isolation (ADR-003, Invariant 6)', () => {
  it('loads shared core styles and does not reimplement the shared button', () => {
    const entry = fs.readFileSync(path.join(SRC_ROOT, 'main.tsx'), 'utf-8');
    const componentsCss = fs.readFileSync(
      path.join(SRC_ROOT, 'styles', 'components.css'),
      'utf-8',
    );
    const shell = fs.readFileSync(
      path.join(SRC_ROOT, 'components', 'StudioShell.tsx'),
      'utf-8',
    );

    expect(entry).toContain("@mehtama1234/signal-desk-ui/css/core.css");
    expect(componentsCss).not.toMatch(/\.sd-btn(?:\s|\{|:)/);
    expect(shell).toContain("from '@mehtama1234/signal-desk-ui'");
  });

  it('uses shared Signal Desk form controls and keeps local settings styling out of kit selectors', () => {
    const twin = fs.readFileSync(path.join(SRC_ROOT, 'views', 'TwinView.tsx'), 'utf-8');
    const contact = fs.readFileSync(path.join(SRC_ROOT, 'views', 'ContactView.tsx'), 'utf-8');
    const appCss = fs.readFileSync(path.join(SRC_ROOT, 'styles', 'app.css'), 'utf-8');
    const componentsCss = fs.readFileSync(
      path.join(SRC_ROOT, 'styles', 'components.css'),
      'utf-8',
    );

    expect(twin).toContain('Checkbox, Select, TextField');
    expect(contact).toContain('Switch');
    expect(appCss).not.toContain('.lm-checkbox-row');
    expect(componentsCss).not.toMatch(/\.sd-control(?:\s|\{|:)/);
  });

  it('loads the shared core and vision token/cascade layers from Signal Desk', () => {
    const entry = fs.readFileSync(path.join(SRC_ROOT, 'main.tsx'), 'utf-8');
    expect(entry).toContain('@mehtama1234/signal-desk-ui/tokens.css');
    expect(entry).toContain('./styles/semantic-aliases.css');
    expect(entry).toContain("@mehtama1234/signal-desk-ui/css/core.css");
    expect(entry).toContain("@mehtama1234/signal-desk-ui/css/vision.css");
    expect(fs.existsSync(path.join(SRC_ROOT, 'styles', 'tokens.css'))).toBe(false);
  });

  it('wraps components.css in @layer sd.components with zero hardcoded hex colors', () => {
    const componentsCss = fs.readFileSync(
      path.join(SRC_ROOT, 'styles', 'components.css'),
      'utf-8',
    );
    expect(componentsCss).toContain('@layer sd.components {');
    expect(componentsCss.match(HEX_COLOR_RE) ?? []).toEqual([]);
  });

  it('maps Lumen semantic aliases only to public Signal Desk tokens', () => {
    const aliases = fs.readFileSync(
      path.join(SRC_ROOT, 'styles', 'semantic-aliases.css'),
      'utf-8',
    );
    expect(aliases).toContain('--sd-ink: var(--ink);');
    expect(aliases).toContain('--sd-bg: var(--page);');
    expect(aliases.match(HEX_COLOR_RE) ?? []).toEqual([]);
  });

  it('wraps app.css in @layer sd.boards with zero hardcoded hex colors', () => {
    const appCss = fs.readFileSync(path.join(SRC_ROOT, 'styles', 'app.css'), 'utf-8');
    expect(appCss).toContain('@layer sd.boards {');
    expect(appCss.match(HEX_COLOR_RE) ?? []).toEqual([]);
  });

  it('contains zero hardcoded hex colors in any .ts or .tsx file under apps/web/src', () => {
    const tsFiles = walkFiles(SRC_ROOT, ['.ts', '.tsx']);
    expect(tsFiles.length).toBeGreaterThan(0);

    const violations: Array<{ file: string; matches: string[] }> = [];
    for (const file of tsFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      const matches = content.match(HEX_COLOR_RE);
      if (matches && matches.length > 0) {
        violations.push({
          file: path.relative(SRC_ROOT, file),
          matches,
        });
      }
    }

    expect(violations).toEqual([]);
  });
});
