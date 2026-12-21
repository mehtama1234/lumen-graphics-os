import React, { useCallback, useEffect, useState } from 'react';

type TabId = 'deck' | 'whitepaper' | 'course';

interface GraphicsSlide {
  num: string;
  kicker: string;
  title: string;
  emphasis: string;
  thesis: string;
  metrics: Array<[string, string]>;
  visualLabels: [string, string, string, string];
  footnote: string;
  talkTrack: string;
}

const SLIDES: GraphicsSlide[] = [
  {
    num: '01',
    kicker: 'KEYNOTE · SIGGRAPH 2026 & LUMEN GRAPHICS OS',
    title: 'From triangles to verified physical worlds:',
    emphasis: 'the six-stage life of a virtual object.',
    thesis:
      'All 153 SIGGRAPH 2026 ACM TOG papers map onto describe, behave, look, capture, invent, and present—each bounded by one of six concrete physical limits.',
    metrics: [
      ['ACM TOG Papers', '153'],
      ['Deep Pillars', '8'],
      ['Zero-GPU Labs', '8 / 8'],
      ['Lumen Tests', '246'],
    ],
    visualLabels: ['Surface SDF', '60 Hz IPC', '16.6 ms Shader', 'OpenUSD Twin'],
    footnote: 'Evidence pinned across SIGGRAPH 2026 (153 papers), 8 MML briefs, and Lumen Graphics OS.',
    talkTrack:
      'Open with the six-stage arc so the audience sees why geometry, physics, light, capture, generation, and display are one unified pipeline.',
  },
  {
    num: '02',
    kicker: 'PILLAR 01 · GEOMETRY & SURFACE TRUTH',
    title: 'Loose triangle meshes look smooth in previews,',
    emphasis: 'yet crash printers and physics solvers.',
    thesis:
      'Watertight Signed Distance Fields enforce zero open boundary edges and consistent outward normals, paired with OpenPBR materials for identical cross-renderer shading.',
    metrics: [
      ['Open Edges', '0'],
      ['Material Spec', 'OpenPBR'],
      ['Lab 01 Status', 'PASS'],
      ['Lumen Product', 'Surface'],
    ],
    visualLabels: ['48 Open Cracks', 'Watertight SDF', 'OpenPBR Lock', '0 Open Edges'],
    footnote: 'Boundary constraint: every manifold edge must belong to exactly two faces.',
    talkTrack:
      'Preview screens draw triangles one by one without checking if neighboring edges meet, hiding cracks until a slicer or physics solver checks interior volume.',
  },
  {
    num: '03',
    kicker: 'PILLAR 02 · PHYSICAL SIMULATION & CONTACT',
    title: 'Explicit Euler steps past thin walls;',
    emphasis: '60 Hz IPC barriers hold 0 mm penetration.',
    thesis:
      'Incremental Potential Contact (IPC) and MPM place a smooth barrier potential at zero separation so cloth and rigid bodies never tunnel or explode at high stiffness.',
    metrics: [
      ['Solver Rate', '60 Hz'],
      ['Penetration', '0 mm'],
      ['Method', 'IPC / MPM'],
      ['Lumen Product', 'Contact'],
    ],
    visualLabels: ['Euler Tunnel', 'IPC Barrier', '60 Hz Step', '0 mm Overlap'],
    footnote: 'Feedback-delay limit: post-step collision checks always arrive too late for fast thin shells.',
    talkTrack:
      'Explain why stiffer penalty springs only cause larger bounce explosions, whereas an IPC barrier prevents penetration cleanly.',
  },
  {
    num: '04',
    kicker: 'PILLAR 03 · LIGHT TRANSPORT & GPU SHADING',
    title: 'Uniform rays waste 90% of compute on dark corners;',
    emphasis: 'importance sampling clears noise in 16.6 ms.',
    thesis:
      'Steering light samples toward bright emitters and specular lobes drives flux error below 2.0% inside a strict 60 FPS (16.6 ms) real-time frame budget.',
    metrics: [
      ['Frame Cap', '16.6 ms'],
      ['Flux Error', '<2.0%'],
      ['Target Rate', '60 FPS'],
      ['Lumen Product', 'Shader'],
    ],
    visualLabels: ['Uniform Noise', 'Bright Lobes', '16.6 ms Cap', '<2.0% Flux Err'],
    footnote: 'Waiting/movement limit: frame times above 16.6 ms trip GATED_BLOCKED.',
    talkTrack:
      'In a dark room lit by one small lamp, uniform rays miss the lamp 90% of the time; aiming rays toward bright lamps and dividing by sampling odds cuts noise cleanly.',
  },
  {
    num: '05',
    kicker: 'PILLAR 04 · INVERSE CAPTURE & MATERIALS',
    title: 'Baked shadows ruin relighting;',
    emphasis: 'four explicit passes lock silhouette geometry.',
    thesis:
      'Decomposing captured scenes into albedo, surface normals, roughness, and incoming light lets studios rotate sunlight while holding 98% pixel silhouette match.',
    metrics: [
      ['Control Passes', '4 Maps'],
      ['Silhouette IoU', '98%'],
      ['Lab 04 Status', 'PASS'],
      ['Lumen Product', 'Surface+Shader'],
    ],
    visualLabels: ['Baked Photo', 'Albedo+Normal', 'New Key Lamp', '98% Silhouette'],
    footnote: 'Information limit: unconditioned re-prompting shifts stitches and geometry on every edit.',
    talkTrack:
      'Because pixel brightness equals paint color times incoming light, splitting paint, surface tilt, roughness, and light lets you rotate the lamp without moving edges.',
  },
  {
    num: '06',
    kicker: 'PILLAR 05 · PROCEDURAL CSG & TYPED MATES (ADR-004)',
    title: 'Free-form 3D meshes hallucinate floating parts;',
    emphasis: 'typed CSG mates verify every assembly joint.',
    thesis:
      'Procedural CSG trees verified by explicit planar, coaxial, and pinned mates turn generated shapes into editable, manufacturable CAD assemblies.',
    metrics: [
      ['Mate Classes', '3 Types'],
      ['Floating Parts', '0'],
      ['Lab 05 Status', 'PASS'],
      ['Workbench', 'CSG Stage'],
    ],
    visualLabels: ['Floating Mesh', 'CSG Tree', 'Typed Mates', '0 Broken Joints'],
    footnote: 'Proxy-gap limit: visual turntable scores miss disconnected interior parts.',
    talkTrack:
      'CAD engineers need parametric part trees with verifiable coaxial and planar mates, not uneditable point clouds.',
  },
  {
    num: '07',
    kicker: 'PILLAR 06 · CHARACTER MOTION & AVATARS',
    title: 'Copying joint angles makes feet skate;',
    emphasis: 'contact-locked retargeting bounds loop drift.',
    thesis:
      'Forward-kinematics retargeting paired with explicit foot-contact pinning and cyclic loop-drift checks keeps avatars grounded across different limb lengths.',
    metrics: [
      ['Retargeting', 'FK + Pin'],
      ['Foot Slip', 'Clamped'],
      ['Lab 06 Status', 'PASS'],
      ['Lumen Product', 'Motion'],
    ],
    visualLabels: ['Raw Angles', 'Foot Pinning', 'Loop Drift Cap', 'Grounded Walk'],
    footnote: 'Sample-support limit: a 10% limb mismatch produces visible floor skate without contact locks.',
    talkTrack:
      'Show why copying hip and knee angles from a tall actor onto a shorter rig drags the feet across the floor unless ground contacts are locked.',
  },
  {
    num: '08',
    kicker: 'PILLAR 07 · DISPLAYS, PERCEPTION & STANDARDS',
    title: 'Equal RGB error looks huge in skin tones;',
    emphasis: 'ΔE2000 and OpenUSD keep displays honest.',
    thesis:
      'Perceptual ΔE2000 color-difference gates and OpenUSD scene-graph contracts ensure assets match across studio monitors, XR headsets, and physical prints.',
    metrics: [
      ['Color Gate', 'ΔE2000'],
      ['Scene Graph', 'OpenUSD'],
      ['Lab 07 Status', 'PASS'],
      ['Lumen Product', 'Twin'],
    ],
    visualLabels: ['Raw RGB Diff', 'ΔE2000 Gate', 'OpenUSD Graph', 'Calibrated Twin'],
    footnote: 'Incentive/proxy gap: raw RGB MSE disagrees with human visual perception.',
    talkTrack:
      'Point out that equal numeric RGB error is jarring in skin tones and invisible in deep shadows—perceptual gates measure what eyes actually see.',
  },
  {
    num: '09',
    kicker: 'PILLAR 08 · 3-TIER ADAPTIVE CSG SURGEON (ADR-005)',
    title: 'Cache verified CSG recipes in Tier 1,',
    emphasis: 'and reject any edit that breaks manifold rules.',
    thesis:
      'The 3-Tier Adaptive CSG Surgeon executes cached verified part trees in milliseconds, escalates novel geometry to Tier 2/3, and enforces an Anti-Degradation Guard.',
    metrics: [
      ['Tier 1 Speed', '~5 ms'],
      ['Guard Catch', '100%'],
      ['Skill Bank', 'Cross-Task'],
      ['Shared ADR', 'ADR-005/007'],
    ],
    visualLabels: ['Tier 1 ~5 ms', 'Tier 2 Repair', 'Tier 3 Search', '100% Guard'],
    footnote: 'Mirrors Sightline Vision OS ADR-007 for unified visual and geometric skill reuse.',
    talkTrack:
      'Connect Lumen ADR-005 directly to Sightline ADR-007: one 3-Tier Skill Bank architecture serves both Vision and Graphics.',
  },
  {
    num: '10',
    kicker: 'UNIFIED PLATFORM · LUMEN × SIGHTLINE',
    title: 'Chain SHA-256 receipts across every stage',
    emphasis: 'from capture to 60 Hz contact and 50 Hz reflex.',
    thesis:
      'Lumen Graphics OS (5 products, 246 tests) and Sightline Vision OS (7 products, 361 tests) share Merkle provenance so no unverified asset ever reaches hardware.',
    metrics: [
      ['Lumen Products', '5'],
      ['Sightline Prod', '7'],
      ['Verified Tests', '600+'],
      ['Lineage Proof', 'SHA-256'],
    ],
    visualLabels: ['Capture C2PA', 'Lumen Surface', 'IPC / Shader', 'SHA-256 Proof'],
    footnote: 'Every gate carries an explicit physical boundary, disproof test, and cryptographic receipt.',
    talkTrack:
      'Close with the unified promise: graphics and vision converge when every stage is governed by physical invariants and hash-chained provenance.',
  },
];

const SIGGRAPH_UNITS: Array<{
  num: string;
  question: string;
  mechanism: string;
  limit: string;
  disproof: string;
}> = [
  {
    num: 'Unit 01',
    question: 'Why do pretty neural meshes fail 3D printing and simulation?',
    mechanism: 'Watertight SDF remeshing (0 open edges) + OpenPBR material contracts (Lab 01).',
    limit: 'boundary_constraint',
    disproof: 'A mesh with 50 open boundary edges passes finite-element volume simulation cleanly.',
  },
  {
    num: 'Unit 02',
    question: 'Why does cloth tunnel through solid floors in fast motion?',
    mechanism: '60 Hz IPC/MPM barrier potentials prevent 0 mm solid interpenetration (Lab 02).',
    limit: 'feedback_or_delay',
    disproof: 'Explicit Euler with large step sizes holds 0 mm penetration on stiff cloth collisions.',
  },
  {
    num: 'Unit 03',
    question: 'Why aim light rays at bright directions instead of casting evenly?',
    mechanism: 'Importance-sampled progressive relighting clears <2.0% flux error within 16.6 ms (Lab 03).',
    limit: 'waiting_or_movement',
    disproof: 'Uniform hemisphere sampling matches importance-sampled variance at identical 16.6 ms cost.',
  },
  {
    num: 'Unit 04',
    question: 'Why do rotated lights leave old shadows painted on walls?',
    mechanism: 'Inverse capture splits albedo, normals, roughness, and light passes (Lab 04).',
    limit: 'information',
    disproof: 'Single-pass text relighting rotates sunlight 180° while holding 98% silhouette IoU.',
  },
  {
    num: 'Unit 05',
    question: 'Why do generated 3D objects float apart when animated?',
    mechanism: 'Procedural CSG trees + typed planar/coaxial/pinned mate gates (ADR-004, Lab 05).',
    limit: 'incentive_or_proxy_gap',
    disproof: 'Unconstrained mesh generation produces zero floating components across 100 assemblies.',
  },
  {
    num: 'Unit 06',
    question: 'Why do character feet skate across the floor after retargeting?',
    mechanism: 'Contact-locked FK retargeting + cyclic loop-drift bounds (Lab 06).',
    limit: 'sample_support',
    disproof: 'Copying raw joint angles onto a 20% shorter skeleton produces 0 mm foot slip.',
  },
  {
    num: 'Unit 07',
    question: 'Why do two screens with identical RGB numbers look different?',
    mechanism: 'Perceptual ΔE2000 color gates + OpenUSD scene-graph contracts (Lab 07).',
    limit: 'incentive_or_proxy_gap',
    disproof: 'Equal RGB MSE produces identical human visual mismatch across skin tones and shadows.',
  },
  {
    num: 'Unit 08',
    question: 'How do you keep procedural CSG synthesis fast without breaking joints?',
    mechanism: '3-Tier Adaptive CSG Surgeon (~5 ms Skill Bank + 100% Anti-Degradation Guard, ADR-005, Lab 08).',
    limit: 'waiting_or_movement · boundary_constraint',
    disproof: 'Tier 1 cached part recipes fail mate validation on repeated assemblies 95% of the time.',
  },
];

const IsoGraphicsDiagram: React.FC<{ labels: [string, string, string, string] }> = ({ labels }) => (
  <svg
    viewBox="0 0 460 220"
    style={{ width: '100%', height: 'auto', display: 'block' }}
    role="img"
    aria-label={`2.5D isometric graphics diagram: ${labels.join(', ')}`}
  >
    <polygon points="22,126 84,156 84,108 22,78" fill="var(--sand)" stroke="var(--ink, currentColor)" strokeWidth="1.4" />
    <polygon points="146,126 84,156 84,108 146,78" fill="var(--page)" stroke="var(--ink, currentColor)" strokeWidth="1.4" />
    <polygon points="84,48 146,78 84,108 22,78" fill="var(--paper)" stroke="var(--ink, currentColor)" strokeWidth="1.4" />
    <text x="84" y="82" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">{labels[0]}</text>

    <line x1="150" y1="102" x2="174" y2="102" stroke="currentColor" strokeWidth="1.5" />

    <polygon points="178,126 242,158 242,106 178,74" fill="var(--rust)" fillOpacity="0.24" stroke="var(--rust)" strokeWidth="1.6" />
    <polygon points="306,126 242,158 242,106 306,74" fill="var(--rust)" fillOpacity="0.1" stroke="var(--rust)" strokeWidth="1.6" />
    <polygon points="242,42 306,74 242,106 178,74" fill="var(--rust)" fillOpacity="0.16" stroke="var(--rust)" strokeWidth="1.6" />
    <text x="242" y="78" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--rust)">{labels[1]}</text>

    <line x1="310" y1="102" x2="334" y2="102" stroke="var(--rust)" strokeWidth="1.5" strokeDasharray="4 3" />

    <polygon points="338,126 392,152 392,108 338,82" fill="var(--sand)" stroke="var(--ink, currentColor)" strokeWidth="1.4" />
    <polygon points="446,126 392,152 392,108 446,82" fill="var(--page)" stroke="var(--ink, currentColor)" strokeWidth="1.4" />
    <polygon points="392,56 446,82 392,108 338,82" fill="var(--paper)" stroke="var(--ink, currentColor)" strokeWidth="1.4" />
    <text x="392" y="86" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">{labels[2]}</text>

    <text x="230" y="198" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--rust)">{labels[3]}</text>
  </svg>
);

export const ConferenceView: React.FC = () => {
  const [tab, setTab] = useState<TabId>('deck');
  const [slideIdx, setSlideIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(true);

  const prev = useCallback(() => setSlideIdx((i) => Math.max(0, i - 1)), []);
  const next = useCallback(() => setSlideIdx((i) => Math.min(SLIDES.length - 1, i + 1)), []);

  useEffect(() => {
    if (tab !== 'deck') return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, next, prev]);

  const slide = SLIDES[slideIdx]!;

  return (
    <section className="lumen-page" data-testid="lumen-conference-view" aria-label="SIGGRAPH 2026 & Lumen Conference Suite">
      <header className="sd-card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <span className="sd-pill">SIGGRAPH 2026 · LUMEN GRAPHICS CONFERENCE SUITE</span>
          <h1 style={{ margin: '6px 0 4px' }}>From Triangles to Verified Physical Worlds</h1>
          <p style={{ margin: 0, opacity: 0.78 }}>
            153 ACM TOG papers · 8 deep pillars · 8 Zero-GPU labs · ADR-004 CSG Mates · ADR-005 3-Tier Surgeon
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} role="tablist" aria-label="SIGGRAPH conference views">
          <button type="button" role="tab" aria-selected={tab === 'deck'} className="sd-btn" onClick={() => setTab('deck')}>
            10-Slide Keynote
          </button>
          <button type="button" role="tab" aria-selected={tab === 'whitepaper'} className="sd-btn" onClick={() => setTab('whitepaper')}>
            6-Chapter Whitepaper
          </button>
          <button type="button" role="tab" aria-selected={tab === 'course'} className="sd-btn" onClick={() => setTab('course')}>
            8-Unit Course
          </button>
        </div>
      </header>

      {tab === 'deck' && (
        <div className="sd-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="sd-pill">SLIDE {slide.num} / 10 · {slide.kicker}</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="sd-btn" onClick={() => setShowNotes((v) => !v)}>
                {showNotes ? 'Hide Talk Track' : 'Show Talk Track'}
              </button>
              <button type="button" className="sd-btn" onClick={prev} disabled={slideIdx === 0}>
                ← Prev
              </button>
              <button type="button" className="sd-btn" onClick={next} disabled={slideIdx === SLIDES.length - 1}>
                Next →
              </button>
              <button type="button" className="sd-btn" onClick={() => window.print()}>
                Export Handout
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20, alignItems: 'center' }}>
            <div>
              <h2 style={{ margin: '0 0 8px' }}>
                {slide.title} <em>{slide.emphasis}</em>
              </h2>
              <p style={{ margin: '0 0 14px', opacity: 0.8 }}>{slide.thesis}</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {slide.metrics.map(([label, val]) => (
                  <div key={label} className="sd-card" style={{ padding: '10px 12px' }}>
                    <strong style={{ display: 'block', fontSize: 18 }}>{val}</strong>
                    <span style={{ fontSize: 12, opacity: 0.75 }}>{label}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="sd-card">
              <IsoGraphicsDiagram labels={slide.visualLabels} />
            </div>
          </div>

          <p style={{ margin: 0, fontSize: 13, opacity: 0.75 }}>{slide.footnote}</p>

          {showNotes && (
            <div className="sd-card" role="note" aria-label="Presenter talk track">
              <strong>Presenter Talk Track (Slide {slide.num}):</strong> {slide.talkTrack}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 6 }}>
            {SLIDES.map((s, i) => (
              <button
                key={s.num}
                type="button"
                className="sd-btn"
                aria-current={i === slideIdx ? 'step' : undefined}
                onClick={() => setSlideIdx(i)}
              >
                {s.num} · {s.kicker.split('·')[0]?.trim()}
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'whitepaper' && (
        <article className="sd-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <h2 style={{ margin: 0 }}>SIGGRAPH 2026 · 6-Chapter Technical Whitepaper</h2>
            <button type="button" className="sd-btn" onClick={() => window.print()}>
              Print / Export PDF
            </button>
          </div>
          <div>
            <h3>§1 · Geometry &amp; Surface Truth (Surface)</h3>
            <p>Watertight SDFs enforce zero open boundary edges and consistent outward normals paired with OpenPBR materials so assets render identically across engines.</p>
          </div>
          <div>
            <h3>§2 · 60 Hz IPC/MPM Contact (Contact)</h3>
            <p>Incremental Potential Contact inserts a smooth infinite-wall barrier at zero separation so fast cloth and rigid bodies never tunnel or explode.</p>
          </div>
          <div>
            <h3>§3 · Importance-Sampled Light Transport (Shader)</h3>
            <p>Aiming rays toward bright emitters and specular lobes clears flux error below 2.0% within a hard 16.6 ms (60 FPS) budget.</p>
          </div>
          <div>
            <h3>§4 · Inverse Capture &amp; Material Decomposition</h3>
            <p>Splitting photos into albedo, normals, roughness, and light enables relighting while locking 98% of silhouette geometry.</p>
          </div>
          <div>
            <h3>§5 · Procedural CSG &amp; 3-Tier Adaptive Surgeon (ADR-004 / ADR-005)</h3>
            <p>Typed planar, coaxial, and pinned mates verify every joint; the 3-Tier Skill Bank executes cached part trees in ~5 ms while blocking manifold regressions.</p>
          </div>
          <div>
            <h3>§6 · Character Motion, ΔE2000 &amp; OpenUSD Digital Twins (Motion + Twin)</h3>
            <p>Contact-locked FK retargeting prevents foot skate; ΔE2000 color gates and OpenUSD contracts align studio monitors, headsets, and factory hardware with SHA-256 provenance.</p>
          </div>
        </article>
      )}

      {tab === 'course' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
          {SIGGRAPH_UNITS.map((u) => (
            <div key={u.num} className="sd-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="sd-pill">{u.num} · {u.limit}</span>
              <h3 style={{ margin: 0 }}>{u.question}</h3>
              <p style={{ margin: 0, opacity: 0.8 }}>{u.mechanism}</p>
              <p style={{ margin: 0, fontSize: 13 }}>
                <strong>Disproof test:</strong> {u.disproof}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default ConferenceView;
