import React from 'react';
import { Link } from 'react-router-dom';
import { GHOSTS, HOME, MODEL } from '../content';
import { ModelFigure, useExplode } from '../ModelFigure';
import { TitleBlock } from '../ModelSvg';
import { GUIDE_BASE, Split } from '../GuideLayout';

const heroMaxH = () => Math.max(300, window.innerHeight - 64 - 40 - 170);

export const GuideHome: React.FC = () => {
  const [t, explode] = useExplode(0);
  const [on, setOn] = React.useState(false);
  const toggle = () => {
    const next = !on;
    setOn(next);
    explode(next);
  };

  return (
    <>
      <section className="dk hero">
        <div className="wrap hero-grid">
          <div>
            <p className="eyebrow">{HOME.eyebrow}</p>
            <h1>
              <Split parts={HOME.h1} />
            </h1>
            <p className="lead">{HOME.lead}</p>
            <div className="row">
              <button
                className="toggle"
                id="explode"
                type="button"
                aria-pressed={on}
                aria-controls="hero-fig"
                data-testid="guide-explode-toggle"
                onClick={toggle}
              >
                [ view : {on ? 'exploded' : 'assembled'} ]
              </button>
              <Link className="cta ghost" to={`${GUIDE_BASE}/how`}>
                How it works
              </Link>
            </div>
            <p className="sr" aria-live="polite">
              {on ? 'Exploded: each layer lifted apart so every part shows.' : 'Assembled.'}
            </p>
          </div>
          <ModelFigure
            id="hero-fig"
            t={t}
            focus={MODEL.focus}
            maxH={heroMaxH}
            detailCaption={`DETAIL A · 2:1 — ${MODEL.focusName}, the focus part, at twice the overview scale.`}
            footer={
              <>
                <p className="cap" style={{ maxWidth: '60ch' }}>
                  {HOME.cap}
                </p>
                <TitleBlock dwg="LG-01 MODEL" status="MODELLED" />
              </>
            }
          />
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <p className="eyebrow">Sheet 02 · what the repo cannot show yet</p>
          <h2 style={{ margin: '12px 0 28px', maxWidth: '28ch' }}>
            <Split parts={HOME.ghostH2} />
          </h2>
          <div className="grid g3">
            {GHOSTS.map((g) => (
              <article key={g.tag} className="card ghostcard hatch" data-testid={`guide-ghost-${g.tag}`}>
                <p className="eyebrow">Unknown · {g.tag}</p>
                <h3 className="on-paper">{g.name}</h3>
                <p className="on-paper">
                  <span className="mono" style={{ fontSize: 20 }}>
                    —
                  </span>{' '}
                  {g.why}
                </p>
                <p className="src on-paper">ghost tag · needs: {g.needs}</p>
              </article>
            ))}
          </div>
          <p style={{ marginTop: 20 }}>
            <Link to={`${GUIDE_BASE}/evidence`}>See every number and its source</Link>
          </p>
        </div>
      </section>

      <section className="dk sec">
        <div className="wrap grid g3">
          {HOME.always.map(([k, a, b]) => (
            <div key={k}>
              <p className="eyebrow">{k}</p>
              <p className="always">
                {a} <em>{b}</em>
              </p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
};

export default GuideHome;
