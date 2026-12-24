/**
 * Isometric (2.5D) scale-model engine for the /guide routes.
 *
 * Pure geometry: no DOM, no colours. Every fill and stroke is a token name that
 * the renderer maps to a CSS custom property declared in guide-tokens.css, so this
 * file holds zero colour literals.
 *
 * Projection (30 degrees): x = (X - Y) * cos30, y = (X + Y) * sin30 - Z.
 * Labels sit at 14 units; the renderer never draws the desktop model below
 * 0.93x, so label text is always >= 13 px on screen.
 */

export type Tok =
  | 'paper'
  | 'sand'
  | 'line'
  | 'ink'
  | 'muted'
  | 'ctl'
  | 'esp'
  | 'esp-top'
  | 'esp-side'
  | 'esp-seam'
  | 'peach'
  | 'rust'
  | 'hi'
  | 'tint'
  | 'contact'
  | 'ghost-fill';

export type Pt = [number, number];
export type Box4 = [number, number, number, number];

export interface PartSpec {
  id: string;
  kind?: 'ghost';
  /** footprint along X, footprint along Y, height */
  a: number;
  b: number;
  h: number;
  x: number;
  y: number;
  z: number;
  /** extra Y offset applied at full explode (t = 1) */
  dy?: number;
  /** extra Z offset applied at full explode (t = 1) */
  lift?: number;
  label?: string;
  note?: string;
  /** ghost parts: where the missing number would come from */
  source?: string;
  tag?: string;
  tone?: 'esp';
  side?: 'left' | 'right';
  /** seams: vertical on the left face, horizontal bands, top lines along X / Y */
  sx?: number;
  sz?: number;
  tx?: number;
  ty?: number;
  /** vent slots on the right face */
  slots?: number;
}

export interface ModelSpec {
  alt: string;
  focus: string;
  focusName: string;
  parts: PartSpec[];
}

export interface PathShape {
  d: string;
  fill?: Tok;
  stroke?: Tok;
  sw?: number;
  dash?: string;
  clip?: string;
  op?: number;
}

export interface TextShape {
  x: number;
  y: number;
  text: string;
  fs: number;
  fw: number;
  anchor: 'start' | 'end' | 'middle';
  fill: Tok;
  font: 'mono' | 'sans';
}

export interface PartDrawing {
  id: string;
  focus: boolean;
  shadow: PathShape | null;
  shapes: PathShape[];
  /** the "—" mark drawn on a ghost part */
  texts: TextShape[];
}

export interface LabelDrawing {
  id: string;
  focus: boolean;
  texts: TextShape[];
}

export interface ModelOptions {
  /** explode factor, 0 = assembled, 1 = exploded */
  t?: number;
  /** id of the part drawn in rust; defaults to spec.focus */
  focus?: string;
  /** draw leaders and labels (default true) */
  labels?: boolean;
  /** only label this part (used by the phone detail crop) */
  only?: string;
  /** prefix for clip-path ids so several drawings can share a page */
  idPrefix?: string;
  /** label size in drawing units (default 14); the phone crop sets it so text renders >= 13 px */
  labelFs?: number;
  /** tighter leader spacing, for the phone detail crop */
  compact?: boolean;
  /** wrap label lines at word breaks to this width in drawing units */
  labelMaxW?: number;
}

export interface ModelResult {
  W: number;
  H: number;
  vb: Box4;
  /** leader sample points that land inside another part's face; must be 0 */
  crossings: number;
  /** box around the focus part and its label, for the detail crop */
  fbox: Box4 | null;
  clips: Array<{ id: string; d: string }>;
  /** estimated width of the widest label block, in drawing units */
  labelW: number;
  parts: PartDrawing[];
  leaders: PathShape[];
  labels: LabelDrawing[];
}

const CO = 0.8660254;
const LABEL_FS = 14;
const LEADER_ROW = 44;

export const f1 = (v: number): number => Math.round(v * 10) / 10;

function iso(X: number, Y: number, Z = 0): Pt {
  return [(X - Y) * CO, (X + Y) * 0.5 - Z];
}

function poly(ps: Pt[]): string {
  return `M${ps.map((q) => `${f1(q[0])} ${f1(q[1])}`).join('L')}Z`;
}

function polyline(ps: Pt[]): string {
  return `M${ps.map((q) => `${f1(q[0])} ${f1(q[1])}`).join('L')}`;
}

function ellPath(cx: number, cy: number, rx: number, ry: number): string {
  return (
    `M${f1(cx - rx)} ${f1(cy)}a${f1(rx)} ${f1(ry)} 0 1 0 ${f1(2 * rx)} 0` +
    `a${f1(rx)} ${f1(ry)} 0 1 0 ${f1(-2 * rx)} 0Z`
  );
}

function lerp(A: Pt, B: Pt, t: number): Pt {
  return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
}

function bboxOf(ps: Pt[]): Box4 {
  const b: Box4 = [1e9, 1e9, -1e9, -1e9];
  for (const q of ps) {
    b[0] = Math.min(b[0], q[0]);
    b[1] = Math.min(b[1], q[1]);
    b[2] = Math.max(b[2], q[0]);
    b[3] = Math.max(b[3], q[1]);
  }
  return b;
}

function union(a: Box4, b: Box4): Box4 {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

/** Even-odd point-in-polygon test. */
export function inPoly(pt: Pt, vs: Pt[]): boolean {
  const [x, y] = pt;
  let ins = false;
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    const [xi, yi] = vs[i];
    const [xj, yj] = vs[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}

const MONO_ADV = 8.6;
const SANS_ADV = 7.6;

/** Greedy word wrap by estimated advance width; a single long word stays on its own line. */
function wrap(text: string, adv: number, maxW: number | undefined): string[] {
  if (!maxW || text.length * adv <= maxW) return [text];
  const out: string[] = [];
  let cur = '';
  for (const word of text.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && next.length * adv > maxW) {
      out.push(cur);
      cur = word;
    } else {
      cur = next;
    }
  }
  if (cur) out.push(cur);
  return out;
}

interface BoxGeom {
  top: Pt[];
  L: Pt[];
  R: Pt[];
  faces: Pt[][];
  anchor: Pt;
  side: 'left' | 'right';
  bbox: Box4;
}

/** Screen polygons of one box at its (already exploded) position. */
function geom(pt: PartSpec): BoxGeom {
  const { x, y, z, a, b, h } = pt;
  const top: Pt[] = [iso(x, y, z + h), iso(x + a, y, z + h), iso(x + a, y + b, z + h), iso(x, y + b, z + h)];
  const L: Pt[] = [iso(x, y + b, z + h), iso(x + a, y + b, z + h), iso(x + a, y + b, z), iso(x, y + b, z)];
  const R: Pt[] = [iso(x + a, y, z + h), iso(x + a, y + b, z + h), iso(x + a, y + b, z), iso(x + a, y, z)];
  const side = pt.side ?? 'right';
  const anchor =
    side === 'right' ? iso(x + a, y + b * 0.12, z + h * 0.3) : iso(x + a * 0.12, y + b, z + h * 0.3);
  return { top, L, R, faces: [L, R, top], anchor, side, bbox: bboxOf([...top, ...L, ...R]) };
}

function drawPart(g: BoxGeom, pt: PartSpec, focus: boolean, clips: ModelResult['clips'], clipId: string): PathShape[] {
  const o: PathShape[] = [];
  if (pt.kind === 'ghost') {
    const hull: Pt[] = [g.top[0], g.top[1], g.R[3], g.R[2], g.L[3], g.L[0]];
    const bb = g.bbox;
    let hatch = '';
    for (let k = bb[0] - 200; k < bb[2] + 50; k += 9) {
      hatch += `M${f1(k)} ${f1(bb[3])}L${f1(k + (bb[3] - bb[1]))} ${f1(bb[1])}`;
    }
    clips.push({ id: clipId, d: poly(hull) });
    o.push({ d: poly(g.L) + poly(g.R) + poly(g.top), fill: 'ghost-fill', stroke: 'ctl', sw: 1.5, dash: '5 4' });
    o.push({ d: hatch, stroke: 'ctl', sw: 1, clip: clipId, op: 0.5 });
    return o;
  }
  const stroke: Tok = focus ? 'rust' : 'ink';
  const sw = focus ? 2 : 1.5;
  const dark = pt.tone === 'esp';
  const tone: [Tok, Tok, Tok] = dark ? ['esp-top', 'esp', 'esp-side'] : ['paper', 'sand', 'line'];
  o.push({ d: poly(g.L), fill: tone[1], stroke, sw });
  o.push({ d: poly(g.R), fill: tone[2], stroke, sw });
  o.push({ d: poly(g.top), fill: tone[0], stroke, sw });

  let seams = '';
  if (pt.sx) {
    for (let i = 1; i < pt.sx; i++) {
      const A = lerp(g.L[0], g.L[1], i / pt.sx);
      const B = lerp(g.L[3], g.L[2], i / pt.sx);
      seams += `M${f1(A[0])} ${f1(A[1] + 1)}L${f1(B[0])} ${f1(B[1] - 1)}`;
    }
  }
  if (pt.sz) {
    for (let i = 1; i < pt.sz; i++) {
      const t = i / pt.sz;
      seams += polyline([lerp(g.L[0], g.L[3], t), lerp(g.L[1], g.L[2], t), lerp(g.R[0], g.R[3], t)]);
    }
  }
  if (pt.tx) {
    for (let i = 1; i < pt.tx; i++) {
      seams += polyline([lerp(g.top[0], g.top[1], i / pt.tx), lerp(g.top[3], g.top[2], i / pt.tx)]);
    }
  }
  if (pt.ty) {
    for (let i = 1; i < pt.ty; i++) {
      seams += polyline([lerp(g.top[0], g.top[3], i / pt.ty), lerp(g.top[1], g.top[2], i / pt.ty)]);
    }
  }
  if (seams) {
    o.push({ d: seams, stroke: dark ? 'esp-seam' : focus ? 'rust' : 'ctl', sw: 1, op: focus && !dark ? 0.6 : 1 });
  }
  if (pt.slots) {
    let s = '';
    for (let i = 0; i < pt.slots; i++) {
      const u = (i + 0.6) / (pt.slots + 0.2);
      const top = lerp(g.R[0], g.R[1], u);
      const bottom = lerp(g.R[3], g.R[2], u);
      s += polyline([lerp(top, bottom, 0.35), lerp(top, bottom, 0.65)]);
    }
    o.push({ d: s, stroke: dark ? 'peach' : 'ink', sw: 2 });
  }
  if (!dark) {
    o.push({ d: polyline([g.L[0], g.L[1], g.R[0]].map((q): Pt => [q[0], q[1] - 1.3])), stroke: 'hi', sw: 1 });
  }
  if (focus) o.push({ d: poly(g.L) + poly(g.R) + poly(g.top), fill: 'tint' });
  return o;
}

interface LeaderItem {
  pt: PartSpec;
  a: Pt;
  ly: number;
}

/** Lay out the model, its leaders and labels, and count leader/face crossings. */
export function buildModel(spec: ModelSpec, opt: ModelOptions = {}): ModelResult {
  const t = opt.t ?? 0;
  const focusId = opt.focus ?? spec.focus;
  const labels = opt.labels !== false;
  const prefix = opt.idPrefix ?? 'guide';
  const fs = opt.labelFs ?? LABEL_FS;
  const ls = fs / LABEL_FS;
  const gapOut = opt.compact ? 4 : 16;
  const gapIn = opt.compact ? 2 : 8;
  const gapText = opt.compact ? 3 : 6;

  const parts: PartSpec[] = spec.parts.map((pt) => ({
    ...pt,
    y: pt.y + (pt.dy ?? 0) * t,
    z: pt.z + (pt.lift ?? 0) * t,
  }));
  const G = new Map<string, BoxGeom>();
  for (const pt of parts) G.set(pt.id, geom(pt));
  const gOf = (id: string): BoxGeom => {
    const g = G.get(id);
    if (!g) throw new Error(`Unknown model part: ${id}`);
    return g;
  };

  let bb: Box4 = [1e9, 1e9, -1e9, -1e9];
  for (const pt of parts) bb = union(bb, gOf(pt.id).bbox);

  /* Leaders: a short sideways exit, an elbow, then the label row. */
  const left: LeaderItem[] = [];
  const right: LeaderItem[] = [];
  for (const pt of parts) {
    if (!pt.label || (opt.only && pt.id !== opt.only)) continue;
    const g = gOf(pt.id);
    (g.side === 'left' ? left : right).push({ pt, a: g.anchor, ly: 0 });
  }

  const segs: Array<{ id: string; pts: Pt[] }> = [];
  const leaders: PathShape[] = [];
  const labelGroups: LabelDrawing[] = [];
  let bb2: Box4 = [...bb];
  let fbox: Box4 | null = null;
  let labelW = 0;

  const lay = (list: LeaderItem[], dir: 1 | -1) => {
    list.sort((m, n) => m.a[1] - n.a[1]);
    let y = -1e9;
    for (const m of list) {
      m.ly = Math.max(m.a[1], y + LEADER_ROW);
      y = m.ly;
    }
    const N = list.length;
    const ob = opt.only && G.has(opt.only) ? gOf(opt.only).bbox : bb;
    const base = dir > 0 ? ob[2] + gapOut : ob[0] - gapOut;
    list.forEach((m, k) => {
      const ex = base + dir * 7 * (N - 1 - k);
      const lx = base + dir * 7 * N + dir * gapIn;
      const focus = m.pt.id === focusId;
      const ghost = m.pt.kind === 'ghost';
      const pts: Pt[] = [m.a, [ex, m.a[1]], [ex, m.ly], [lx, m.ly]];
      segs.push({ id: m.pt.id, pts });
      const col: Tok = focus ? 'rust' : ghost ? 'ctl' : 'muted';
      leaders.push({ d: polyline(pts), stroke: col, sw: focus ? 1.75 : 1.25, dash: ghost ? '4 3' : undefined });
      leaders.push({ d: ellPath(m.a[0], m.a[1], 3, 3), fill: col });

      const tx = lx + dir * gapText;
      const anchor = dir > 0 ? 'start' : 'end';
      const l1 = (m.pt.tag ? `${m.pt.tag}  ` : '') + (m.pt.label ?? '');
      const l2 = ghost ? `— · source: ${m.pt.source ?? 'not in repo'}` : m.pt.note ?? '';
      const maxW = opt.labelMaxW ? opt.labelMaxW / ls : undefined;
      const rows1 = wrap(l1, MONO_ADV, maxW);
      const rows2 = l2 ? wrap(l2, SANS_ADV, maxW) : [];
      const texts: TextShape[] = [];
      let yy = m.ly + 5 * ls;
      for (const r of rows1) {
        texts.push({ x: tx, y: yy, text: r, fs, fw: 500, anchor, fill: focus ? 'rust' : 'ink', font: 'mono' });
        yy += 17 * ls;
      }
      yy += 2 * ls;
      for (const r of rows2) {
        texts.push({ x: tx, y: yy, text: r, fs, fw: 400, anchor, fill: 'muted', font: 'sans' });
        yy += 17 * ls;
      }
      labelGroups.push({ id: m.pt.id, focus, texts });

      const w1 = Math.max(...rows1.map((r) => r.length * MONO_ADV), ...rows2.map((r) => r.length * SANS_ADV)) * ls;
      labelW = Math.max(labelW, w1);
      const bottom = yy - 11 * ls; // last baseline + descent, matching the original +30 for two lines
      const x0 = dir > 0 ? tx : tx - w1;
      const x1 = dir > 0 ? tx + w1 : tx;
      bb2 = union(bb2, [x0, m.ly - 14 * ls, x1, bottom]);
      if (focus) {
        const fb = gOf(m.pt.id).bbox;
        fbox = [
          Math.min(m.a[0], x0, fb[0]),
          Math.min(m.ly - 16 * ls, fb[1]),
          Math.max(m.a[0], x1, fb[2]),
          Math.max(bottom + 2 * ls, fb[3]),
        ];
      }
    });
  };
  if (labels) {
    lay(right, 1);
    lay(left, -1);
  }

  /* Crossing check: sample every leader every 2 units; a sample inside any face
     of another part (or of its own part past the first segment) is a crossing. */
  let crossings = 0;
  for (const s of segs) {
    for (let i = 0; i < s.pts.length - 1; i++) {
      const A = s.pts[i];
      const B = s.pts[i + 1];
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (len === 0) continue;
      for (let d = i === 0 ? 4 : 0; d <= len; d += 2) {
        const q: Pt = [A[0] + ((B[0] - A[0]) * d) / len, A[1] + ((B[1] - A[1]) * d) / len];
        for (const pt of parts) {
          if (pt.id === s.id && i === 0) continue;
          if (gOf(pt.id).faces.some((f) => inPoly(q, f))) crossings++;
        }
      }
    }
  }

  const pad = 14;
  const W = bb2[2] - bb2[0] + pad * 2;
  const H = bb2[3] - bb2[1] + pad * 2;
  const clips: ModelResult['clips'] = [];
  const drawn: PartDrawing[] = parts.map((pt, i) => {
    const cs = iso(pt.x + pt.a / 2, pt.y + pt.b / 2, 0);
    const shadow: PathShape | null =
      pt.z <= 0.01 ? { d: ellPath(cs[0] + 6, cs[1] + 4, (pt.a + pt.b) * 0.5, (pt.a + pt.b) * 0.2), fill: 'contact' } : null;
    const focus = pt.id === focusId;
    const g = gOf(pt.id);
    const texts: TextShape[] = [];
    if (pt.kind === 'ghost') {
      const c: Pt = [(g.top[0][0] + g.top[2][0]) / 2, (g.top[0][1] + g.top[2][1]) / 2];
      texts.push({ x: c[0], y: c[1] + 6, text: '—', fs: 18, fw: 400, anchor: 'middle', fill: 'muted', font: 'mono' });
    }
    return { id: pt.id, focus, shadow, shapes: drawPart(g, pt, focus, clips, `${prefix}-h${i}`), texts };
  });

  return {
    W,
    H,
    vb: [bb2[0] - pad, bb2[1] - pad, W, H],
    crossings,
    fbox,
    clips,
    labelW,
    parts: drawn,
    leaders,
    labels: labelGroups,
  };
}

/** Desktop draw scale: fit the wider of the two explode states, never below 0.93 (labels stay >= 13 px). */
export function desktopScale(spec: ModelSpec, focus: string, containerW: number, maxH: number | null): number {
  const a = buildModel(spec, { t: 0, focus });
  const b = buildModel(spec, { t: 1, focus });
  const WW = Math.max(a.W, b.W);
  const HH = Math.max(a.H, b.H);
  return Math.max(0.93, Math.min(containerW / WW, maxH ? maxH / HH : 1.5, 1.5));
}

export const MIN_DESKTOP_SCALE = 0.93;
export const MODEL_LABEL_FS = LABEL_FS;
/** Smallest on-screen label size the drawings allow, in CSS px. */
export const MIN_LABEL_PX = 13;

export interface DetailCrop {
  m: ModelResult;
  viewBox: Box4;
  /** on-screen scale of the crop; equals 2x the overview scale whenever it fits */
  scale: number;
  overviewScale: number;
  labelPx: number;
}

/**
 * Phone "Detail A": the focus part cropped at 2:1 against the unlabelled overview
 * drawn at `mw` px. The label is resized so it renders at >= 13 px at that scale,
 * and the leader is tightened so the crop still fits the screen at 2:1.
 */
export function detailCrop(spec: ModelSpec, opt: { t: number; focus: string; mw: number; idPrefix?: string }): DetailCrop {
  const ov = buildModel(spec, { t: opt.t, focus: opt.focus, labels: false });
  const overviewScale = Math.min(1, opt.mw / ov.W);
  const target = overviewScale * 2;
  const labelFs = Math.max(MIN_LABEL_PX / target, 6) + 0.05;
  const pad = 4;
  const base = { t: opt.t, focus: opt.focus, only: opt.focus, labelFs, compact: true, idPrefix: opt.idPrefix };
  const widthOf = (r: ModelResult) => (r.fbox ? r.fbox[2] - r.fbox[0] : r.vb[2]) + pad * 2;
  let m = buildModel(spec, base);
  const over = widthOf(m) - (opt.mw - 4) / target;
  if (over > 0) m = buildModel(spec, { ...base, labelMaxW: m.labelW - over });
  const f: Box4 = m.fbox ?? [m.vb[0], m.vb[1], m.vb[0] + m.vb[2], m.vb[1] + m.vb[3]];
  const w = f[2] - f[0] + pad * 2;
  const h = f[3] - f[1] + pad * 2;
  const scale = Math.min(target, (opt.mw - 4) / w);
  return { m, viewBox: [f[0] - pad, f[1] - pad, w, h], scale, overviewScale, labelPx: labelFs * scale };
}
