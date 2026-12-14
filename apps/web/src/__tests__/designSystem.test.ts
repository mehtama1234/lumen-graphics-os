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

describe('MML Plain-Language, First-Principles & Conceptual SVG Contract', () => {
  const BANNED_COPY_RE =
    /\b(?:revolutionary|paradigm[- ]shift|state[- ]of[- ]the[- ]art|holistic|unlocks?|seamless(?:ly)?|game[- ]changer|synerg(?:y|ies)|cutting[- ]edge|next[- ]gen|more robust|more efficient|works better|better performance|higher accuracy|more scalable)\b/gi;

  const VALID_LIMITS = new Set([
    'information',
    'waiting_or_movement',
    'feedback_or_delay',
    'sample_support',
    'boundary_constraint',
    'incentive_or_proxy_gap',
  ]);

  function avgWordsPerSentence(text: string): number {
    const sentences = text
      .split(/[.!?]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (sentences.length === 0) return 0;
    const totalWords = sentences.reduce(
      (sum, s) => sum + s.split(/\s+/).filter(Boolean).length,
      0,
    );
    return totalWords / sentences.length;
  }

  it('contains zero marketing clichés or circular result-words across apps/web/src', () => {
    const tsFiles = walkFiles(SRC_ROOT, ['.ts', '.tsx']).filter(
      (file) => !file.includes('__tests__'),
    );
    const violations: Array<{ file: string; matches: string[] }> = [];
    for (const file of tsFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      const matches = content.match(BANNED_COPY_RE);
      if (matches && matches.length > 0) {
        violations.push({ file: path.relative(SRC_ROOT, file), matches });
      }
    }
    expect(violations).toEqual([]);
  });

  it('enforces Why?, <=26w plain answer, valid fundamental limit, and disproof test on all 6 products and 8 SIGGRAPH pillars', async () => {
    const [{ PRODUCT_CONCEPTS }, { SIGGRAPH_2026_PILLARS }] = await Promise.all([
      import('../components/ConceptExplainer'),
      import('../api/fixtures'),
    ]);

    const productEntries = Object.values(PRODUCT_CONCEPTS);
    expect(productEntries).toHaveLength(6);
    for (const concept of productEntries) {
      expect(concept.whyQuestion.trim().endsWith('?')).toBe(true);
      expect(avgWordsPerSentence(concept.plainAnswer)).toBeLessThanOrEqual(26);
      expect(VALID_LIMITS.has(concept.fundamentalLimit)).toBe(true);
      expect(concept.disproofTest.trim().length).toBeGreaterThan(10);
    }

    expect(SIGGRAPH_2026_PILLARS).toHaveLength(8);
    for (const pillar of SIGGRAPH_2026_PILLARS) {
      expect(pillar.whyQuestion.trim().endsWith('?')).toBe(true);
      expect(avgWordsPerSentence(pillar.plainAnswer)).toBeLessThanOrEqual(26);
      expect(VALID_LIMITS.has(pillar.limit)).toBe(true);
      expect(pillar.disproofTest.trim().length).toBeGreaterThan(10);
    }
  });

  it('uses only var(--sd-*) tokens (zero rgb/hsl/hex literals) in ConceptExplainer.tsx', () => {
    const source = fs.readFileSync(
      path.join(SRC_ROOT, 'components', 'ConceptExplainer.tsx'),
      'utf-8',
    );
    expect(source).toContain('var(--sd-');
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });

  it('uses only var(--sd-*) tokens (zero rgb/hsl/hex literals) and @layer sd.boards in AdaptiveCsgSurgeonPanel', () => {
    const tsx = fs.readFileSync(
      path.join(SRC_ROOT, 'components', 'AdaptiveCsgSurgeonPanel.tsx'),
      'utf-8',
    );
    const css = fs.readFileSync(
      path.join(SRC_ROOT, 'components', 'adaptive-csg-surgeon.css'),
      'utf-8',
    );
    expect(tsx).toContain('var(--sd-');
    expect(tsx).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(css).toContain('@layer sd.boards');
    expect(css).toContain('var(--sd-');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });

  it('enforces 8x4 SIGGRAPH 2026 SOTA Atlas structure, <=26w problem sentences, 1-sentence failure boundaries, and lazy-only import in ProvenanceInspector', async () => {
    const { SIGGRAPH_SOTA_ATLAS } = await import('../data/siggraphSotaAtlas');
    const expectedIds = [
      'lab01',
      'lab02',
      'lab03',
      'lab04',
      'lab05',
      'lab06',
      'lab07',
      'lab08',
    ] as const;

    expect(Object.keys(SIGGRAPH_SOTA_ATLAS).sort()).toEqual([...expectedIds]);
    let totalSubtopics = 0;
    for (const id of expectedIds) {
      const entry = SIGGRAPH_SOTA_ATLAS[id];
      expect(entry.id).toBe(id);
      expect(entry.subtopics).toHaveLength(4);
      for (const item of entry.subtopics) {
        totalSubtopics += 1;
        expect(item.subtopic.trim().length).toBeGreaterThan(5);
        expect(avgWordsPerSentence(item.researchProblem)).toBeLessThanOrEqual(26);
        expect(item.solutionApproaches.length).toBeGreaterThanOrEqual(2);
        const boundarySentences = item.failureBoundary
          .trim()
          .split(/(?<=[.!?])\s+/)
          .filter(Boolean);
        expect(boundarySentences).toHaveLength(1);
      }
    }
    expect(totalSubtopics).toBe(32);

    const inspectorSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'components', 'ProvenanceInspector.tsx'),
      'utf-8',
    );
    expect(inspectorSrc).toMatch(/import\s+type\s+\{[^}]+\}\s+from\s+'\.\.\/data\/siggraphSotaAtlas'/);
    expect(inspectorSrc).not.toMatch(/import\s+(?!type\b)[^;]+from\s+'\.\.\/data\/siggraphSotaAtlas'/);
    expect(inspectorSrc).toContain("import('../data/siggraphSotaAtlas')");
  });
});

