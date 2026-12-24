import React from 'react';
import { HOW, STEPS } from '../content';
import { ModelFigure } from '../ModelFigure';
import { TitleBlock } from '../ModelSvg';
import { Split } from '../GuideLayout';

export const GuideHow: React.FC = () => {
  const [open, setOpen] = React.useState<number | null>(null);
  const [focus, setFocus] = React.useState(STEPS[0].part);
  const focusName = STEPS.find((s) => s.part === focus)?.partName ?? '';

  const toggle = (k: number) => {
    const next = open === k ? null : k;
    setOpen(next);
    if (next !== null) setFocus(STEPS[next].part);
  };

  return (
    <section className="sec tight">
      <div className="wrap">
        <p className="eyebrow">Sheet 03 · how it works</p>
        <h1 style={{ marginTop: 10, maxWidth: '24ch' }}>
          <Split parts={HOW.h1} />
        </h1>
        <p className="lead">{HOW.lead}</p>
        <div className="grid how-grid">
          <ol className="steps">
            {STEPS.map((s, k) => {
              const isOpen = open === k;
              return (
                <li key={s.title} className={isOpen ? 'on' : undefined}>
                  <button
                    className="step-btn"
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`guide-step-${k + 1}`}
                    data-testid={`guide-step-${k + 1}`}
                    onClick={() => toggle(k)}
                  >
                    <span className="k">{String(k + 1).padStart(2, '0')}</span>
                    <span>{s.title}</span>
                  </button>
                  <div className="step-body" id={`guide-step-${k + 1}`} hidden={!isOpen}>
                    <p>{s.body}</p>
                    <p className="mono">Code: {s.src}</p>
                    <p className="mono">On the model: {s.partName}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          <ModelFigure
            t={1}
            focus={focus}
            flat
            detailCaption="DETAIL A · 2:1 — the part for the open step."
            footer={
              <>
                <p className="cap" aria-live="polite">
                  FIG. 2 — The model, exploded, with the open step&apos;s part in rust. Rust: {focusName}.
                </p>
                <TitleBlock dwg="LG-02 FLOW" status="MODELLED" />
              </>
            }
          />
        </div>
      </div>
    </section>
  );
};

export default GuideHow;
