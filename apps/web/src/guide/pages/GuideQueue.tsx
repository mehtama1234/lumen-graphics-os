import React from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { fetchAssets, fetchHealth, runProductWithDefaults } from '../../api/client';
import type { AssetRecord, GateEvaluation, ProductName, ProductResponse } from '../../api/types';
import type { GateMetric } from '../content';
import { GATE_METRICS, QUEUE } from '../content';
import { Split } from '../GuideLayout';

/** Asset kind -> product pipeline (inverse of StudioShell's PRODUCT_TO_KIND). */
const KIND_TO_PRODUCT: Record<string, ProductName> = {
  mesh: 'surface',
  scene: 'contact',
  material: 'shader',
  motion: 'motion',
  twin: 'twin',
};

export const productForAsset = (a: AssetRecord): ProductName | null => KIND_TO_PRODUCT[a.kind] ?? null;

const fmt = (v: unknown): string => (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean' ? String(v) : '—');

/** A number the design wants but no endpoint serves: dashed tag, "—", and the missing source. */
export const Ghost: React.FC<{ why: string }> = ({ why }) => (
  <span className="ghosttag" data-ghost="true">
    <span aria-hidden="true">—</span>
    <span className="why">{why}</span>
  </span>
);

const Skel: React.FC = () => <span className="skel-cell" aria-hidden="true" />;

interface RunState {
  data?: ProductResponse;
  isPending: boolean;
  isFetching: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => unknown;
  enabled: boolean;
}

interface Row {
  key: string;
  asset: AssetRecord;
  product: ProductName | null;
  metric: GateMetric | null;
  first: boolean;
}

function gateFor(run: ProductResponse | undefined, invariant: number): GateEvaluation | undefined {
  return run?.gate_evaluations.find((g) => g.invariant_id === invariant);
}

const ValueCell: React.FC<{ run: RunState; row: Row }> = ({ run, row }) => {
  if (!row.metric) return <Ghost why={`no pipeline for kind “${row.asset.kind}”`} />;
  if (!run.enabled) return <Ghost why="not run yet" />;
  if (run.isPending) return <Skel />;
  if (run.isError) return <Ghost why="run failed" />;
  const v = run.data?.metrics[row.metric.metric];
  return v === undefined ? <Ghost why="metric not in response" /> : <span className="num">{fmt(v)}</span>;
};

const LimitCell: React.FC<{ run: RunState; row: Row }> = ({ run, row }) => {
  const m = row.metric;
  if (!m) return null;
  if (!m.limitKey) return <Ghost why={`limit not served · ${m.limitSource}`} />;
  if (!run.enabled) return <Ghost why="not run yet" />;
  if (run.isPending) return <Skel />;
  const v = gateFor(run.data, m.invariant)?.details[m.limitKey];
  return v === undefined ? <Ghost why={`limit not served · ${m.limitSource}`} /> : <span className="num">≤ {fmt(v)}</span>;
};

const GateCell: React.FC<{ run: RunState; row: Row }> = ({ run, row }) => {
  if (!row.metric || !run.enabled) return null;
  if (run.isPending) return <Skel />;
  const g = gateFor(run.data, row.metric.invariant);
  if (!g) return run.isError ? null : <Ghost why="gate not in response" />;
  return (
    <span className={g.passed ? 'gate-pass' : 'gate-fail'}>
      Inv {g.invariant_id} · {g.gate_status}
    </span>
  );
};

export const GuideQueue: React.FC = () => {
  const [q, setQ] = React.useState('');
  const [selKey, setSelKey] = React.useState<string | null>(null);
  const [manualRun, setManualRun] = React.useState(false);
  const headRef = React.useRef<HTMLHeadingElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);

  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => fetchHealth(signal),
    staleTime: 30_000,
    retry: false,
  });
  const assets = useQuery({
    queryKey: ['assets'],
    queryFn: ({ signal }) => fetchAssets(signal),
    staleTime: 30_000,
    retry: false,
  });

  /* Runs start on their own only against the simulated worker; anything else waits for a click. */
  const autoRun = health.data?.worker_mode === 'mock';
  const enabled = autoRun || manualRun;
  const runnable = React.useMemo(
    () =>
      (assets.data ?? []).flatMap((a) => {
        const product = productForAsset(a);
        return product ? [{ asset: a, product }] : [];
      }),
    [assets.data],
  );
  const runQueries = useQueries({
    queries: runnable.map(({ asset, product }) => ({
      queryKey: ['guide-run', product, asset.payload_sha256],
      queryFn: ({ signal }: { signal: AbortSignal }) => runProductWithDefaults(product, asset.payload_sha256, signal),
      enabled,
      staleTime: Infinity,
      retry: false,
    })),
  });
  const runOf = (sha: string): RunState => {
    const i = runnable.findIndex((r) => r.asset.payload_sha256 === sha);
    const r = i >= 0 ? runQueries[i] : undefined;
    return {
      data: r?.data,
      // A disabled query with no data is also "pending" in TanStack v5; only show skeletons while enabled.
      isPending: Boolean(r?.isPending) && enabled,
      isFetching: Boolean(r?.isFetching),
      isError: Boolean(r?.isError),
      error: (r?.error as Error | null) ?? null,
      refetch: () => r?.refetch(),
      enabled: Boolean(r) && enabled,
    };
  };

  const rows: Row[] = React.useMemo(
    () =>
      (assets.data ?? []).flatMap((asset): Row[] => {
        const product = productForAsset(asset);
        const metrics = product ? GATE_METRICS.filter((m) => m.product === product) : [];
        if (!metrics.length) return [{ key: `${asset.payload_sha256}:none`, asset, product, metric: null, first: true }];
        return metrics.map((metric, i) => ({ key: `${asset.payload_sha256}:${metric.metric}`, asset, product, metric, first: i === 0 }));
      }),
    [assets.data],
  );
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? rows.filter((r) => `${r.asset.name} ${r.metric?.metric ?? ''} ${r.product ?? ''}`.toLowerCase().includes(needle))
    : rows;
  const selected = rows.find((r) => r.key === selKey) ?? null;

  const retryAssets = async () => {
    await assets.refetch();
    headRef.current?.focus();
  };

  let view: React.ReactNode;
  if (assets.isPending) {
    view = (
      <div aria-busy="true" data-testid="guide-queue-loading">
        <p className="sr">Loading {QUEUE.noun}…</p>
        <div className="skel-rows" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((k) => (
            <div key={k} className="skel-row hatch">
              <span />
              <span />
              <span />
            </div>
          ))}
        </div>
        <p className="cap" style={{ marginTop: 12 }}>
          Loading — ghost rows stand in until GET /v1/assets answers.
        </p>
      </div>
    );
  } else if (assets.isError) {
    view = (
      <div className="notice errbox" role="alert" data-testid="guide-queue-error">
        <div>
          <p className="eyebrow">Error</p>
          <p className="msg">{QUEUE.error}</p>
          <p className="detail">{assets.error instanceof Error ? assets.error.message : String(assets.error)}</p>
        </div>
        <button className="cta" type="button" onClick={retryAssets} disabled={assets.isFetching} data-testid="guide-queue-retry">
          {assets.isFetching ? 'Retrying…' : 'Retry'}
        </button>
      </div>
    );
  } else if (rows.length === 0) {
    view = (
      <div className="notice ghostbox" data-testid="guide-queue-empty">
        <div>
          <p className="eyebrow">Empty</p>
          <p className="msg">{QUEUE.empty}</p>
        </div>
      </div>
    );
  } else if (shown.length === 0) {
    view = (
      <div className="notice ghostbox">
        <div>
          <p className="eyebrow">Empty</p>
          <p className="msg">
            No {QUEUE.noun} match “{q}”.
          </p>
        </div>
        <button
          className="cta ghost"
          type="button"
          onClick={() => {
            setQ('');
            searchRef.current?.focus();
          }}
        >
          Clear search
        </button>
      </div>
    );
  } else {
    view = (
      <>
        <p className="mono" style={{ fontSize: 13, margin: '0 0 8px' }} aria-live="polite">
          {shown.length} of {rows.length} {QUEUE.noun}
        </p>
        <div className="tbl-wrap">
          <table data-testid="guide-queue-table">
            <caption className="sr">Bundle queue: each pinned asset&apos;s key metrics against its gate</caption>
            <thead>
              <tr>
                <th scope="col">Asset</th>
                <th scope="col">Metric</th>
                <th scope="col">Run value</th>
                <th scope="col">Gate limit</th>
                <th scope="col">Gate</th>
                <th scope="col">Golden fixture</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const run = runOf(row.asset.payload_sha256);
                return (
                  <tr key={row.key} className={row.key === selKey ? 'sel' : undefined} data-testid={`guide-queue-row-${row.key}`}>
                    <td>
                      <button type="button" className="rowbtn" aria-pressed={row.key === selKey} onClick={() => setSelKey(row.key)}>
                        {row.asset.name}
                      </button>
                      {row.first && run.isError && (
                        <button className="cta ghost" type="button" style={{ marginTop: 8 }} onClick={() => run.refetch()}>
                          Retry run
                        </button>
                      )}
                    </td>
                    <td className="mono">{row.metric?.metric ?? '—'}</td>
                    <td className="mono">
                      <ValueCell run={run} row={row} />
                    </td>
                    <td className="mono">
                      <LimitCell run={run} row={row} />
                    </td>
                    <td className="mono">
                      <GateCell run={run} row={row} />
                    </td>
                    <td className="mono">{row.metric && <Ghost why={`no endpoint · ${row.metric.fixture}`} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {selected && <Detail row={selected} run={runOf(selected.asset.payload_sha256)} />}
      </>
    );
  }

  return (
    <section className="sec tight">
      <div className="wrap">
        <p className="eyebrow">{QUEUE.eyebrow}</p>
        <h1 ref={headRef} tabIndex={-1} style={{ marginTop: 10, maxWidth: '26ch' }}>
          <Split parts={QUEUE.h1} />
        </h1>
        <p className="lead">{QUEUE.lead}</p>
        <form className="controls" role="search" onSubmit={(e) => e.preventDefault()}>
          <div className="field" style={{ flex: '1 1 260px', maxWidth: 420 }}>
            <label htmlFor="guide-q">Search {QUEUE.noun}</label>
            <input
              id="guide-q"
              ref={searchRef}
              type="search"
              autoComplete="off"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              data-testid="guide-queue-search"
            />
            <span className="hint">Filters the list. Nothing leaves this page.</span>
          </div>
          <div className="field">
            <span className="mono" style={{ fontSize: 13, fontWeight: 500 }}>
              Worker
            </span>
            <div className="statusline" data-testid="guide-queue-worker">
              {health.isPending ? (
                <Skel />
              ) : health.isError ? (
                <Ghost why="GET /v1/health unavailable" />
              ) : (
                <span>
                  {health.data.worker_mode} · API {health.data.version}
                </span>
              )}
              {!autoRun && !manualRun && runnable.length > 0 && (
                <button className="cta" type="button" onClick={() => setManualRun(true)} data-testid="guide-queue-run">
                  Run gate checks
                </button>
              )}
            </div>
          </div>
        </form>
        <div id="guide-queue-view">{view}</div>
        <p className="cap" style={{ marginTop: 16 }}>
          {QUEUE.foot}
        </p>
      </div>
    </section>
  );
};

const Detail: React.FC<{ row: Row; run: RunState }> = ({ row, run }) => {
  const ref = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    ref.current?.focus();
  }, [row.key]);
  const c2pa = (row.asset.c2pa_manifest as { verified?: unknown }).verified;
  const b = run.data?.evidence_bundle;
  return (
    <aside ref={ref} tabIndex={-1} className="card detail-card" aria-label={`Selected: ${row.asset.name}`} data-testid="guide-queue-detail">
      <p className="eyebrow">Selected · from GET /v1/assets{row.product ? ` and the ${row.product} run` : ''}</p>
      <h3>{row.asset.name}</h3>
      <dl>
        <dt>payload_sha256</dt>
        <dd className="mono">{row.asset.payload_sha256}</dd>
        <dt>openusd_uri</dt>
        <dd className="mono">{row.asset.openusd_uri}</dd>
        <dt>c2pa verified</dt>
        <dd className="mono">{c2pa === undefined ? <Ghost why="not in asset record" /> : fmt(c2pa)}</dd>
        {row.product && (
          <>
            <dt>run gate</dt>
            <dd className="mono">{run.isPending ? <Skel /> : b ? fmt(run.data?.gate_status) : <Ghost why={run.isError ? 'run failed' : 'not run yet'} />}</dd>
            <dt>cache hit</dt>
            <dd className="mono">{run.data ? fmt(run.data.cache_hit) : <Ghost why="no run yet" />}</dd>
            <dt>bundle_sha256</dt>
            <dd className="mono">{b ? b.bundle_sha256 : <Ghost why="no run yet" />}</dd>
            <dt>review</dt>
            <dd className="mono">{b ? `${b.review_status} · claims_allowed ${fmt(b.claims_allowed)}` : <Ghost why="no run yet" />}</dd>
            <dt>gates</dt>
            <dd className="mono">
              {run.data ? run.data.gate_evaluations.map((g) => `Inv ${g.invariant_id} ${g.gate_status}`).join(' · ') : <Ghost why="no run yet" />}
            </dd>
            <dt>stored copy</dt>
            <dd>
              <Ghost why="GET /v1/interop/evidence-bundles/{sha} needs a service credential the browser does not hold" />
            </dd>
          </>
        )}
        {run.isError && run.error && (
          <>
            <dt>run error</dt>
            <dd className="mono">{run.error.message}</dd>
          </>
        )}
      </dl>
    </aside>
  );
};

export default GuideQueue;
