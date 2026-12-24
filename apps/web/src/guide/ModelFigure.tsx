import React from 'react';
import { MODEL } from './content';
import { buildModel, desktopScale, detailCrop, f1 } from './model';
import { ModelSvg, prefersReducedMotion, useElementWidth, useSafeId } from './ModelSvg';

export interface ModelFigureProps {
  /** explode factor 0..1 */
  t: number;
  focus: string;
  /** caption above the phone detail crop */
  detailCaption: string;
  footer: React.ReactNode;
  /** max height for the desktop drawing, read on every draw */
  maxH?: () => number;
  flat?: boolean;
  id?: string;
}

/**
 * The scale model: full labelled drawing on desktop; on phones an unlabelled
 * overview plus "Detail A", a crop of the focus part at twice the overview scale.
 */
export const ModelFigure: React.FC<ModelFigureProps> = ({ t, focus, detailCaption, footer, maxH, flat, id }) => {
  const uid = useSafeId();
  const deskRef = React.useRef<HTMLDivElement>(null);
  const mobRef = React.useRef<HTMLDivElement>(null);
  const cw = useElementWidth(deskRef);
  const mwMeasured = useElementWidth(mobRef);

  const desk = React.useMemo(() => buildModel(MODEL, { t, focus, idPrefix: `${uid}d` }), [t, focus, uid]);
  const k = React.useMemo(
    () => (cw ? desktopScale(MODEL, focus, cw, maxH ? maxH() : null) : 1),
    [cw, focus, maxH],
  );

  const ov = React.useMemo(() => buildModel(MODEL, { t, focus, labels: false, idPrefix: `${uid}o` }), [t, focus, uid]);
  const mw = mwMeasured || 326;
  const crop = React.useMemo(() => detailCrop(MODEL, { t, focus, mw, idPrefix: `${uid}c` }), [t, focus, mw, uid]);

  return (
    <figure className={`fig${flat ? ' flat' : ''}`} id={id} data-cross={desk.crossings}>
      <div className="fig-desk" ref={deskRef}>
        <ModelSvg m={desk} label={MODEL.alt} width={f1(desk.W * k)} height={f1(desk.H * k)} />
      </div>
      <div className="fig-mob" ref={mobRef}>
        <div className="ov">
          <ModelSvg m={ov} label={MODEL.alt} className="overview" />
        </div>
        <p className="cap" style={{ marginTop: 8 }}>
          {detailCaption}
        </p>
        <div className="dt">
          <ModelSvg
            m={crop.m}
            label={`Detail A at 2:1: ${MODEL.parts.find((p) => p.id === focus)?.label ?? MODEL.focusName}`}
            className="crop"
            viewBox={crop.viewBox}
            width={f1(crop.viewBox[2] * crop.scale)}
            height={f1(crop.viewBox[3] * crop.scale)}
          />
        </div>
      </div>
      <div className="figfoot">{footer}</div>
    </figure>
  );
};

/** Animate the explode factor towards `to` over 600 ms (ease-out); instant under reduced motion. */
export function useExplode(initial: number): [number, (on: boolean) => void] {
  const [t, setT] = React.useState(initial);
  const tRef = React.useRef(initial);
  const raf = React.useRef<number | null>(null);
  React.useEffect(() => () => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
  }, []);
  const explode = React.useCallback((on: boolean) => {
    const from = tRef.current;
    const to = on ? 1 : 0;
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      tRef.current = to;
      setT(to);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 600);
      const e = 1 - Math.pow(1 - p, 3);
      tRef.current = from + (to - from) * e;
      setT(tRef.current);
      raf.current = p < 1 ? requestAnimationFrame(step) : null;
    };
    raf.current = requestAnimationFrame(step);
  }, []);
  return [t, explode];
}
