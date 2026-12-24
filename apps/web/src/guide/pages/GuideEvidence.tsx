import React from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ClaimKind } from '../content';
import { CLAIMS, CLAIM_KINDS, CORRECTED, EVIDENCE } from '../content';
import { TitleBlock, tokVar, useSafeId } from '../ModelSvg';
import { Split } from '../GuideLayout';

/** Line swatch: solid = in code, dashed = re-run, dotted = docs, double = conflict, hatched box = unknown. */
const EvSwatch: React.FC<{ kind: ClaimKind }> = ({ kind }) => {
  const id = useSafeId();
  const ink = { stroke: tokVar('ink'), fill: 'none' };
  const ctl = { stroke: tokVar('ctl'), fill: 'none' };
  let body: React.ReactNode = null;
  if (kind === 'code') body = <path d="M0 12h64" strokeWidth={1.5} style={ink} />;
  if (kind === 'run') body = <path d="M0 12h64" strokeWidth={1.5} strokeDasharray="6 4" style={ink} />;
  if (kind === 'doc') body = <path d="M0 12h64" strokeWidth={1.5} strokeDasharray="1.5 3.5" style={ink} />;
  if (kind === 'conflict') body = <path d="M0 10h64M0 14h64" strokeWidth={1} style={ink} />;
  if (kind === 'unknown') {
    let hatch = '';
    for (let i = -14; i < 70; i += 8) hatch += `M${i} 19L${i + 14} 5`;
    body = (
      <>
        <defs>
          <clipPath id={`${id}u`}>
            <path d="M0 5h64v14h-64Z" />
          </clipPath>
        </defs>
        <path d="M0 5h64v14h-64Z" strokeWidth={1} strokeDasharray="4 3" style={ctl} />
        <path d={hatch} strokeWidth={1} clipPath={`url(#${id}u)`} style={ctl} />
      </>
    );
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 24" width={64} height={24} aria-hidden="true">
      {body}
    </svg>
  );
};

export const GuideEvidence: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const sel = params.get('c');
  const insRef = React.useRef<HTMLElement>(null);
  const selected = CLAIMS.find((c) => c.id === sel);
  const kindLabel = (k: ClaimKind) => CLAIM_KINDS.find((x) => x.kind === k)?.label ?? k;

  const counts = CLAIMS.reduce<Record<string, number>>((acc, c) => {
    acc[c.kind] = (acc[c.kind] ?? 0) + 1;
    return acc;
  }, {});
  const max = Math.max(1, ...CLAIM_KINDS.map((k) => counts[k.kind] ?? 0));

  const pick = (id: string) => {
    setParams({ c: id }, { replace: true });
    requestAnimationFrame(() => insRef.current?.focus());
  };

  return (
    <section className="sec tight">
      <div className="wrap">
        <p className="eyebrow">Sheet 04 · evidence</p>
        <h1 style={{ marginTop: 10, maxWidth: '26ch' }}>
          <Split parts={EVIDENCE.h1} />
        </h1>
        <p className="lead">{EVIDENCE.lead}</p>
        <div className="grid g2" style={{ marginTop: 28, alignItems: 'start' }}>
          <div className="sheet">
            <p className="eyebrow" style={{ marginBottom: 12 }}>
              Numbers by how we know them · counted from the table
            </p>
            <div className="evbars" data-testid="guide-evbars">
              {CLAIM_KINDS.map(({ kind, label }) => {
                const n = counts[kind] ?? 0;
                return (
                  <div key={kind} className={`evrow${kind === 'conflict' ? ' f' : ''}`}>
                    <span className="evk">{label}</span>
                    <span aria-hidden="true">
                      <EvSwatch kind={kind} />
                    </span>
                    <span className="evbar">
                      <span style={{ width: `${(n / max) * 100}%` }} className={`${kind}${kind === 'unknown' ? ' hatch' : ''}`} />
                    </span>
                    <span className="evn num">{n}</span>
                  </div>
                );
              })}
            </div>
            <div className="figfoot">
              <p className="cap" style={{ maxWidth: '60ch' }}>
                FIG. 3 — Counts are computed from the rows below. Solid: in the code. Dotted: stated in docs. Dashed: re-run
                here. Double: conflict. Rust: conflicts.
              </p>
              <TitleBlock dwg="LG-03 CLAIMS" status="COMPUTED" w={340} />
            </div>
          </div>
          <aside
            ref={insRef}
            tabIndex={-1}
            aria-live="polite"
            className="notice ghostbox ins"
            data-testid="guide-evidence-inspector"
          >
            {selected ? (
              <>
                <p className="eyebrow">
                  {selected.id} · {kindLabel(selected.kind)}
                </p>
                <p className="insv">{selected.value}</p>
                <p style={{ margin: '4px 0 8px' }}>{selected.claim}</p>
                <p className="mono" style={{ fontSize: 13 }}>
                  Source: {selected.src}
                </p>
                {selected.quote && <p className="quote">“{selected.quote}”</p>}
                {selected.note && <p style={{ margin: '8px 0 0', fontSize: 15 }}>{selected.note}</p>}
              </>
            ) : (
              <p>Pick a row to see where the number comes from.</p>
            )}
          </aside>
        </div>
        <div className="tbl-wrap" style={{ marginTop: 28 }}>
          <table data-testid="guide-evidence-table">
            <caption className="eyebrow">Every number on these pages, with its source file and line</caption>
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Claim</th>
                <th scope="col">Value</th>
                <th scope="col">Source</th>
                <th scope="col">How we know</th>
              </tr>
            </thead>
            <tbody>
              {CLAIMS.map((c) => (
                <tr key={c.id} className={c.id === sel ? 'sel' : undefined}>
                  <td className="mono">{c.id}</td>
                  <td>
                    <button type="button" className="rowbtn" aria-pressed={c.id === sel} onClick={() => pick(c.id)}>
                      {c.claim}
                    </button>
                  </td>
                  <td className="n">{c.value}</td>
                  <td className="mono src">{c.src}</td>
                  <td>
                    <span className={`kind k-${c.kind}`}>{kindLabel(c.kind)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <section aria-labelledby="guide-corrected-h" style={{ marginTop: 28 }} data-testid="guide-corrected">
          <h2 id="guide-corrected-h" className="eyebrow">
            Corrected · {CORRECTED.length} doc claims now match the code
          </h2>
          <ul className="corrected">
            {CORRECTED.map((x) => (
              <li key={x.id}>
                <span className="mono">{x.id}</span> {x.was} <strong>Now:</strong> {x.now}{' '}
                <span className="mono src">{x.where}</span>
              </li>
            ))}
          </ul>
        </section>
        <p className="cap" style={{ marginTop: 12 }}>
          {EVIDENCE.foot}
        </p>
      </div>
    </section>
  );
};

export default GuideEvidence;
