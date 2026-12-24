import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { DeckSlide } from '../content';
import { DECK, DECK_GHOSTS, DECK_HONESTY, DECK_HOW, DECK_PROOF, MODEL } from '../content';
import { buildModel } from '../model';
import { ModelSvg, TitleBlock } from '../ModelSvg';
import { Split } from '../GuideLayout';

const STAGE_W = 960;
const STAGE_H = 540;
const pad2 = (n: number) => String(n).padStart(2, '0');

/** The slide body as plain list items, for the phone slide-text block. */
function slideItems(k: number): string[] {
  switch (DECK[k].title) {
    case 'How':
      return DECK_HOW;
    case 'Proof':
      return DECK_PROOF.map(([v, l, s]) => `${v} · ${l} · ${s}`);
    case 'What is not proven':
      return DECK_GHOSTS.map(([n, s]) => `— · ${n} · ${s}`);
    case 'Where the record disagrees':
      return DECK_HONESTY.map(([v, l, s]) => `${v} · ${l} · ${s}`);
    default:
      return [];
  }
}

const Art: React.FC<{ slide: DeckSlide; model: ReturnType<typeof buildModel> }> = ({ slide, model }) => {
  switch (slide.title) {
    case 'Title':
      return (
        <div className="art">
          <ModelSvg m={model} label={MODEL.alt} />
        </div>
      );
    case 'How':
      return (
        <ol className="big">
          {DECK_HOW.map((s, i) => (
            <li key={s}>
              <b>{i + 1}</b>
              {s}
            </li>
          ))}
        </ol>
      );
    case 'Proof':
    case 'Where the record disagrees':
      return (
        <div className="nums">
          {(slide.title === 'Proof' ? DECK_PROOF : DECK_HONESTY).map(([v, l, s]) => (
            <div key={l}>
              <b>{v}</b>
              <span>{l}</span>
              <code>{s}</code>
            </div>
          ))}
        </div>
      );
    case 'What is not proven':
      return (
        <div className="ghosts">
          {DECK_GHOSTS.map(([n, s]) => (
            <div key={n} className="g hatch">
              <b>—</b>
              <span>{n}</span>
              <code>{s}</code>
            </div>
          ))}
        </div>
      );
    default:
      return null;
  }
};

export const GuideDeck: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const n = DECK.length;
  const fromHash = Math.max(0, Math.min(n - 1, (parseInt(location.hash.slice(2), 10) || 1) - 1));
  const [i, setI] = React.useState(fromHash);
  const [full, setFull] = React.useState(false);
  const shellRef = React.useRef<HTMLDivElement>(null);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const stageRef = React.useRef<HTMLDivElement>(null);
  const model = React.useMemo(() => buildModel(MODEL, { labels: false, t: 0, idPrefix: 'deck' }), []);

  const go = React.useCallback(
    (k: number) => {
      const next = Math.max(0, Math.min(n - 1, k));
      setI(next);
      navigate({ hash: `#s${next + 1}` }, { replace: true });
    },
    [n, navigate],
  );

  /* Keep the stage 16:9: scale the 960x540 slide to the box (or the screen when full). */
  const fit = React.useCallback(() => {
    const shell = shellRef.current;
    const box = boxRef.current;
    const stage = stageRef.current;
    if (!shell || !box || !stage) return;
    const rot = full && window.innerHeight > window.innerWidth;
    shell.classList.toggle('rot', rot);
    const W = rot ? window.innerHeight : full ? window.innerWidth : box.clientWidth;
    const H = rot ? window.innerWidth - 60 : full ? window.innerHeight - 140 : Math.max(200, window.innerHeight - 64 - 76 - 24);
    const s = Math.max(0.1, Math.min(W / STAGE_W, H / STAGE_H));
    box.style.height = `${Math.round(STAGE_H * s * 10) / 10}px`;
    box.style.width = full ? `${Math.round(STAGE_W * s * 10) / 10}px` : '';
    stage.style.transform = `scale(${s})`;
    stage.style.left = full ? '0px' : `${Math.round(((box.clientWidth - STAGE_W * s) / 2) * 10) / 10}px`;
  }, [full]);

  React.useLayoutEffect(() => {
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        go(i + 1);
        e.preventDefault();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        go(i - 1);
        e.preventDefault();
      } else if (e.key === 'Escape' && full) {
        setFull(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [go, i, full]);

  React.useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement && full && !shellRef.current?.classList.contains('rot')) setFull(false);
      else fit();
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, [full, fit]);

  const toggleFull = () => {
    if (full) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
      setFull(false);
      return;
    }
    const shell = shellRef.current;
    const req = shell?.requestFullscreen ? shell.requestFullscreen() : Promise.reject(new Error('no fullscreen'));
    req.then(
      () => {
        const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        if (o?.lock) o.lock('landscape').catch(() => undefined);
        setFull(true);
      },
      () => setFull(true),
    );
  };

  const cur = DECK[i];
  const items = slideItems(i);

  return (
    <>
      <h1 className="sr">Lumen Graphics OS deck</h1>
      <div
        ref={shellRef}
        className={`deck-shell${full ? ' full' : ''}`}
        aria-label="Deck. Use the left and right arrow keys."
        data-testid="guide-deck"
      >
        <div className="wrap">
          <div className="stage-box" ref={boxRef}>
            <div className="stage" ref={stageRef}>
              {DECK.map((s, k) => (
                <section
                  key={s.title}
                  className={`slide ${s.dark ? 'dkS' : 'ltS'}${k === i ? ' on' : ''}`}
                  data-title={s.title}
                  aria-roledescription="slide"
                  aria-label={`${k + 1} of ${n}: ${s.title}`}
                  aria-hidden={k !== i}
                >
                  <p className="eyebrow">{s.eyebrow}</p>
                  <h2>
                    <Split parts={s.h2} />
                  </h2>
                  <Art slide={s} model={model} />
                  <div className="sfoot">
                    <span className="count">
                      {pad2(k + 1)} / {pad2(n)}
                    </span>
                    {s.cap && (
                      <p className="cap" style={{ maxWidth: '40ch' }}>
                        {s.cap}
                      </p>
                    )}
                    <TitleBlock dwg={`LG-D${pad2(k + 1)}`} status="PROPOSED" w={340} fit={false} />
                  </div>
                </section>
              ))}
            </div>
          </div>
          <div className="deck-bar">
            <button className="cta" type="button" onClick={() => go(i - 1)} data-testid="guide-deck-prev">
              ← Previous
            </button>
            <div className="dots">
              {DECK.map((s, k) => (
                <button
                  key={s.title}
                  className="dot"
                  type="button"
                  aria-label={`Slide ${k + 1}: ${s.title}`}
                  aria-current={k === i}
                  onClick={() => go(k)}
                >
                  {k + 1}
                </button>
              ))}
            </div>
            <span className="dcount" aria-live="polite" data-testid="guide-deck-count">
              {i + 1} / {n}
            </span>
            <button className="cta" type="button" onClick={() => go(i + 1)} data-testid="guide-deck-next">
              Next →
            </button>
          </div>
          <div className="deck-tools">
            <button className="cta ghost" type="button" aria-pressed={full} onClick={toggleFull} data-testid="guide-deck-full">
              {full ? 'Exit full screen' : 'Full screen'}
            </button>
          </div>
          <section className="dnotes" aria-live="polite" aria-label="Slide text" data-testid="guide-deck-notes">
            <p className="eyebrow">
              Slide {i + 1} of {n} · {cur.eyebrow}
            </p>
            <h2>
              {cur.h2[0]} {cur.h2[1]}
            </h2>
            {items.length > 0 && (
              <ol>
                {items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ol>
            )}
            {cur.cap && <p className="cap">{cur.cap}</p>}
          </section>
          <p className="cap deck-hint">Arrow keys move between slides. Slides stay 16:9 at every width.</p>
        </div>
      </div>
    </>
  );
};

export default GuideDeck;
