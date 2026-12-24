/**
 * /guide routes: the scale-model pages (home, how it works, evidence, bundle
 * queue, deck). Loaded lazily from App.tsx so neither this code, its CSS nor
 * its fonts count against the initial bundle budget.
 */
import React from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { GuideLayout, GUIDE_BASE } from './GuideLayout';
import { GuideHome } from './pages/GuideHome';
import { GuideHow } from './pages/GuideHow';
import { GuideEvidence } from './pages/GuideEvidence';
import { GuideQueue } from './pages/GuideQueue';
import { GuideDeck } from './pages/GuideDeck';

const GuideNotFound: React.FC = () => (
  <section className="sec">
    <div className="wrap">
      <p className="eyebrow">404 · sheet not found</p>
      <h1 style={{ marginTop: 10, maxWidth: '22ch' }}>
        This sheet is not in the set. <em>The drawing was never made.</em>
      </h1>
      <div className="notice ghostbox hatch" style={{ maxWidth: 300, margin: '24px 0', minHeight: 120 }} aria-hidden="true" />
      <p className="cap">FIG. 0 — A ghost sheet: dashed and hatched because it does not exist. Rust: none.</p>
      <p style={{ marginTop: 20 }}>
        <Link className="cta" to={GUIDE_BASE}>
          Back to the model
        </Link>
      </p>
    </div>
  </section>
);

export const GuideRoutes: React.FC = () => (
  <Routes>
    <Route element={<GuideLayout />}>
      <Route index element={<GuideHome />} />
      <Route path="how" element={<GuideHow />} />
      <Route path="evidence" element={<GuideEvidence />} />
      <Route path="queue" element={<GuideQueue />} />
      <Route path="deck" element={<GuideDeck />} />
      <Route path="*" element={<GuideNotFound />} />
    </Route>
  </Routes>
);

export default GuideRoutes;
