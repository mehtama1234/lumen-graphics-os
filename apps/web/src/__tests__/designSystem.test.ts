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
  it('declares cascade order and light/dark --sd-* tokens in tokens.css', () => {
    const tokensCss = fs.readFileSync(
      path.join(SRC_ROOT, 'styles', 'tokens.css'),
      'utf-8',
    );
    expect(tokensCss).toContain('@layer sd.tokens, sd.components, sd.boards;');
    expect(tokensCss).toContain('@layer sd.tokens {');
    expect(tokensCss).toContain('[data-theme="research-light"]');
    expect(tokensCss).toContain('[data-theme="research-dark"]');
    expect(tokensCss).toContain('--sd-bg:');
    expect(tokensCss).toContain('--sd-surface:');
    expect(tokensCss).toContain('--sd-accent-1:');
  });

  it('wraps components.css in @layer sd.components with zero hardcoded hex colors', () => {
    const componentsCss = fs.readFileSync(
      path.join(SRC_ROOT, 'styles', 'components.css'),
      'utf-8',
    );
    expect(componentsCss).toContain('@layer sd.components {');
    expect(componentsCss.match(HEX_COLOR_RE) ?? []).toEqual([]);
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
