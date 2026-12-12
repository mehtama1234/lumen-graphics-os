/**
 * /s2s routes: the scale-model pages (home, how it works, evidence, bundle
 * queue, deck). Loaded lazily from App.tsx so neither this code, its CSS nor
 * its fonts count against the initial bundle budget.
 */
import React from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { S2SLayout, S2S_BASE } from './S2SLayout';
import { S2SHome } from './pages/S2SHome';
import { S2SHow } from './pages/S2SHow';
import { S2SEvidence } from './pages/S2SEvidence';
import { S2SQueue } from './pages/S2SQueue';
import { S2SDeck } from './pages/S2SDeck';

const S2SNotFound: React.FC = () => (
  <section className="sec">
    <div className="wrap">
      <p className="eyebrow">404 · sheet not found</p>
      <h1 style={{ marginTop: 10, maxWidth: '22ch' }}>
        This sheet is not in the set. <em>The drawing was never made.</em>
      </h1>
      <div className="notice ghostbox hatch" style={{ maxWidth: 300, margin: '24px 0', minHeight: 120 }} aria-hidden="true" />
      <p className="cap">FIG. 0 — A ghost sheet: dashed and hatched because it does not exist. Rust: none.</p>
      <p style={{ marginTop: 20 }}>
        <Link className="cta" to={S2S_BASE}>
          Back to the model
        </Link>
      </p>
    </div>
  </section>
);

export const S2SRoutes: React.FC = () => (
  <Routes>
    <Route element={<S2SLayout />}>
      <Route index element={<S2SHome />} />
      <Route path="how" element={<S2SHow />} />
      <Route path="evidence" element={<S2SEvidence />} />
      <Route path="queue" element={<S2SQueue />} />
      <Route path="deck" element={<S2SDeck />} />
      <Route path="*" element={<S2SNotFound />} />
    </Route>
  </Routes>
);

export default S2SRoutes;
