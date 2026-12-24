import React from 'react';
import type { Box4, ModelResult, PathShape, TextShape, Tok } from './model';
import { f1 } from './model';

/** Token name -> CSS custom property from guide-tokens.css. */
export const tokVar = (t?: Tok): string => (t ? `var(--guide-${t})` : 'none');

const FONT: Record<TextShape['font'], string> = { mono: 'var(--guide-mono)', sans: 'var(--guide-sans)' };

const PathEl: React.FC<{ s: PathShape }> = ({ s }) => (
  <path
    d={s.d}
    style={{ fill: tokVar(s.fill), stroke: tokVar(s.stroke) }}
    strokeWidth={s.sw ?? 0}
    strokeDasharray={s.dash}
    clipPath={s.clip ? `url(#${s.clip})` : undefined}
    opacity={s.op}
    strokeLinejoin="round"
    strokeLinecap="round"
  />
);

const TextEl: React.FC<{ t: TextShape }> = ({ t }) => (
  <text
    x={f1(t.x)}
    y={f1(t.y)}
    fontSize={t.fs}
    fontWeight={t.fw}
    textAnchor={t.anchor}
    style={{ fill: tokVar(t.fill), fontFamily: FONT[t.font], fontVariantNumeric: 'tabular-nums lining-nums' }}
  >
    {t.text}
  </text>
);

export interface ModelSvgProps {
  m: ModelResult;
  label: string;
  className?: string;
  width?: number | string;
  height?: number | string;
  /** crop window; defaults to the whole drawing */
  viewBox?: Box4;
}

/** Renders a ModelResult. data-cross carries the leader/face crossing count (must be 0). */
export const ModelSvg: React.FC<ModelSvgProps> = ({ m, label, className, width, height, viewBox }) => {
  const vb = viewBox ?? m.vb;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className={`model${className ? ` ${className}` : ''}`}
      viewBox={vb.map(f1).join(' ')}
      width={width ?? f1(m.W)}
      height={height ?? f1(m.H)}
      role="img"
      aria-label={label}
      data-cross={m.crossings}
    >
      {m.clips.length > 0 && (
        <defs>
          {m.clips.map((c) => (
            <clipPath key={c.id} id={c.id}>
              <path d={c.d} />
            </clipPath>
          ))}
        </defs>
      )}
      {m.parts.map((p) => (
        <React.Fragment key={p.id}>
          {p.shadow && <PathEl s={p.shadow} />}
          <g className={`part${p.focus ? ' focus' : ''}`} data-part={p.id}>
            {p.shapes.map((s, i) => (
              <PathEl key={i} s={s} />
            ))}
            {p.texts.map((t, i) => (
              <TextEl key={i} t={t} />
            ))}
          </g>
        </React.Fragment>
      ))}
      <g className="leaders">
        {m.leaders.map((s, i) => (
          <PathEl key={i} s={s} />
        ))}
      </g>
      {m.labels.map((l) => (
        <g key={l.id} className={`lbl${l.focus ? ' f' : ''}`} data-label={l.id}>
          {l.texts.map((t, i) => (
            <TextEl key={i} t={t} />
          ))}
        </g>
      ))}
    </svg>
  );
};

/** Engineering title block (DWG / REV / SCALE / STATUS), drawn at 1.1x so the cell names stay >= 13 px. */
export const TitleBlock: React.FC<{
  dwg: string;
  status: string;
  rev?: string;
  scale?: string;
  w?: number;
  /** shrink (down to 280) to fit the parent; off inside the fixed-size deck stage */
  fit?: boolean;
}> = ({ dwg, status, rev = 'A', scale = 'NTS', w: wanted = 380, fit = true }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const avail = useElementWidth(ref, true);
  const w = fit && avail ? Math.max(280, Math.min(wanted, avail / 1.1)) : wanted;
  const cells: Array<[string, string]> = [
    ['DWG', dwg],
    ['REV', rev],
    ['SCALE', scale],
    ['STATUS', status],
  ];
  const cw = [0.34, 0.14, 0.2, 0.32];
  let xx = 0;
  let dividers = '';
  const texts: React.ReactNode[] = [];
  cells.forEach(([k, v], i) => {
    if (i) dividers += `M${f1(xx)} 0.75V45.25`;
    texts.push(
      <text key={`k${i}`} x={f1(xx + 8)} y={16} fontSize={12} letterSpacing={0.8} style={{ fill: tokVar('muted'), fontFamily: FONT.mono }}>
        {k}
      </text>,
      <text key={`v${i}`} x={f1(xx + 8)} y={36} fontSize={13} fontWeight={500} style={{ fill: tokVar('ink'), fontFamily: FONT.mono }}>
        {v}
      </text>,
    );
    xx += cw[i] * w;
  });
  return (
    <div className="tb" ref={ref}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${f1(w)} 46`}
        width={f1(w * 1.1)}
        height={f1(46 * 1.1)}
        role="img"
        aria-label={`Title block ${cells.map(([k, v]) => `${k} ${v}`).join(', ')}`}
      >
        <path d={`M0.75 0.75h${f1(w - 1.5)}v44.5h${f1(-(w - 1.5))}Z`} strokeWidth={1.5} style={{ fill: tokVar('paper'), stroke: tokVar('ink') }} />
        <path d={dividers} strokeWidth={1} style={{ fill: 'none', stroke: tokVar('ink') }} />
        {texts}
      </svg>
    </div>
  );
};

/**
 * Width of an element, kept current with ResizeObserver (falls back to window
 * resize where ResizeObserver is missing, e.g. jsdom). `ofParent` measures the
 * parent instead, for blocks that must not drive their own width.
 */
export function useElementWidth(ref: React.RefObject<HTMLElement | null>, ofParent = false): number {
  const [w, setW] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = ofParent ? ref.current?.parentElement : ref.current;
    if (!el) return undefined;
    const read = () => setW(el.getBoundingClientRect().width || el.clientWidth || 0);
    read();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(read);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, [ref, ofParent]);
  return w;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/** A clip-path-safe id prefix (useId returns colons). */
export function useSafeId(): string {
  return React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
}
