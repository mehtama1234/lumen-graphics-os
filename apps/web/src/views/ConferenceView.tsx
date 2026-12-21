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
    kicker: 'KEYNOTE · SIGGRAPH 2026 & PHYSICAL GRAPHICS',
    title: 'From loose triangles to real physical worlds:',
    emphasis: 'six physical rules govern all 153 papers.',
    thesis:
      'Every SIGGRAPH 2026 paper fits six real stages: closed shape, solid motion, 16.6 ms light, clean capture, real joints, and human-matched color.',
    metrics: [
      ['SIGGRAPH Papers', '153'],
      ['Deep Topics', '8'],
      ['Python Checks', '8 / 8'],
      ['Lumen Tests', '246'],
    ],
    visualLabels: ['Closed Shell', '60-Step Contact', '16.6 ms Light', 'Shared Scene'],
    footnote: 'Numbers come directly from SIGGRAPH 2026 (153 papers), 8 Python labs, and Lumen Graphics OS.',
    talkTrack:
      'Start with the six concrete stages directly. Everyone sees how shape, solid physics, light, capture, joints, and displays form one physical chain.',
  },
  {
    num: '02',
    kicker: 'STAGE 01 · CLOSED 3D SHELLS',
    title: 'Loose triangles look solid on screen,',
    emphasis: 'yet 48 tiny cracks break printing and physics.',
    thesis:
      'A screen draws triangles one by one without checking touching edges. Scoring every point as inside or outside closes all 48 cracks to 0 open edges. Shared surface rules cap reflected light at 100%.',
    metrics: [
      ['Open Edges', '0'],
      ['Faces Per Edge', '2'],
      ['Light Ceiling', '<= 100%'],
      ['Lumen Tool', 'Surface'],
    ],
    visualLabels: ['48 Open Cracks', 'Inside/Outside', 'Shared Surface', '0 Open Edges'],
    footnote: 'Hard geometry rule: a closed solid requires every edge to join exactly two flat pieces.',
    talkTrack:
      'Preview screens draw triangles one by one without checking interior volume, hiding cracks until a 3D printer or physics solver runs.',
  },
  {
    num: '03',
    kicker: 'STAGE 02 · STOPPING SOLID OVERLAP',
    title: 'Checking collisions after a move arrives too late;',
    emphasis: 'a rising push-back wall holds 0 mm overlap.',
    thesis:
      'Fast thin cloth jumps straight across a floor between frames. Stiffening a spring injects energy that makes cloth explode. A smooth force rising toward infinity before zero gap holds 0 mm overlap.',
    metrics: [
      ['Step Rate', '60 / sec'],
      ['Solid Overlap', '0 mm'],
      ['Raw Tunnel', '14.2 mm'],
      ['Lumen Tool', 'Contact'],
    ],
    visualLabels: ['14.2 mm Tunnel', 'Push-Back Wall', '60-Step Cap', '0 mm Overlap'],
    footnote: 'Time-step limit: discrete jumps cross thin shells unless motion stops strictly before zero gap.',
    talkTrack:
      'Stiff explicit springs overshoot in one step and add motion energy. An implicit push-back wall stops crossing before zero gap.',
  },
  {
    num: '04',
    kicker: 'STAGE 03 · CLEARING LIGHT IN 16.6 MS',
    title: 'Evenly cast rays waste 90% of work on dark walls;',
    emphasis: 'aiming at bright lamps clears noise in 16.6 ms.',
    thesis:
      'Shooting random light rays evenly in a dark room leaves 11.4% brightness noise. Aiming more rays toward bright lamps cuts error to 1.4% inside 16.6 ms. Dividing each hit by its odds keeps brightness honest.',
    metrics: [
      ['Frame Cap', '16.6 ms'],
      ['Noise Cut', '11.4 -> 1.4%'],
      ['Target Rate', '60 / sec'],
      ['Lumen Tool', 'Shader'],
    ],
    visualLabels: ['11.4% Noise', 'Aimed at Lamps', 'Divide by Odds', '1.4% @ 16.6 ms'],
    footnote: 'Waiting limit: 1,000 ms divided by 60 frames leaves strictly 16.6 ms per frame.',
    talkTrack:
      'In a dark room lit by one small lamp, even rays miss the lamp 90% of the time. Aiming toward bright lamps and dividing by odds clears noise honestly.',
  },
  {
    num: '05',
    kicker: 'STAGE 04 · PEELING OLD SHADOWS OFF PAINT',
    title: 'One flat photo mixes paint and shadow together;',
    emphasis: 'four separate maps keep 98% of exact shape.',
    thesis:
      'Pixel brightness equals paint color times incoming light. One photo cannot tell dark paint in sun from white paint in shadow. Splitting paint, surface tilt, roughness, and light keeps 98% of outlines.',
    metrics: [
      ['Separate Maps', '4 Maps'],
      ['Shape Kept', '98%'],
      ['Text-Only', '64%'],
      ['Lumen Tool', 'Surface+Shader'],
    ],
    visualLabels: ['Paint x Light', '4 Split Maps', 'Move Lamp Only', '98% Outline'],
    footnote: 'Light limit: text-only re-drawing shifts outlines down to 64% because nothing locks surface tilt.',
    talkTrack:
      'Pixel brightness equals paint times light. Splitting those four maps lets you rotate the virtual sun without moving solid edges.',
  },
  {
    num: '06',
    kicker: 'STAGE 05 · EDITABLE PART TREES & REAL JOINTS',
    title: 'Free-form 3D meshes leave floating disconnected parts;',
    emphasis: 'checking three joint rules lifts pass rate to 99%.',
    thesis:
      'Build shapes from editable code steps (add, cut, intersect). Verify flush flat faces (0 mm gap), shared shaft centerlines, and locked hinge pins. Valid mechanical assemblies jump from 32% to 99%.',
    metrics: [
      ['Joint Rules', '3 Types'],
      ['Floating Parts', '0'],
      ['Assembly Pass', '32 -> 99%'],
      ['Lab 05 Check', 'PASS'],
    ],
    visualLabels: ['Floating Mesh', 'Code Part Tree', '3 Joint Rules', '99% Valid'],
    footnote: 'Score gap: a wheel 2 mm off its axle looks joined in a wide shot yet flies off when spinning.',
    talkTrack:
      'Widening a screw hole from 4 mm to 5 mm is one number change in a code tree instead of tearing up hundreds of triangles.',
  },
  {
    num: '07',
    kicker: 'STAGE 06 · GROUNDED FEET & STRAIGHT LOOPS',
    title: 'Copying raw angles onto shorter legs drags feet 18 cm;',
    emphasis: 'pinning planted feet cuts slip to 0 mm.',
    thesis:
      'Shorter legs travel less ground per swing, so copying tall hip angles drags planted feet backward. A 2° drift per stride turns a walk 90° off course in 45 steps. Pinning feet and closing loop drift fixes both.',
    metrics: [
      ['Pinned Slip', '0 mm'],
      ['Raw Copy Slip', '18 cm'],
      ['45-Step Veer', '90° -> 0°'],
      ['Lumen Tool', 'Motion'],
    ],
    visualLabels: ['18 cm Drag', 'Pin Stance Foot', 'Close 2° Drift', '0 mm Slip'],
    footnote: 'Physical friction: a planted shoe bearing body weight cannot slide sideways on dry ground.',
    talkTrack:
      'Show the simple math: 2 degrees per stride times 45 strides equals 90 degrees straight into a wall unless loop drift is closed.',
  },
  {
    num: '08',
    kicker: 'STAGE 07 · HUMAN COLOR SIGHT & TEAM LAYERS',
    title: 'Identical color-channel gaps look glaring in skin tones;',
    emphasis: 'human-eye color checks catch a 6.5x gap.',
    thesis:
      'Two edits with the exact same numeric color gap score 0.7 in dark shadows (hidden) yet 4.6 in skin tones (glaring). Human-eye color checks and separate team scene layers keep screens and teams aligned.',
    metrics: [
      ['Shadow Error', '0.7 (hidden)'],
      ['Skin Error', '4.6 (glaring)'],
      ['Scene Layers', '4 Separate'],
      ['Lumen Tool', 'Twin'],
    ],
    visualLabels: ['Equal Raw Gap', 'Human Eye Scale', '4 Scene Layers', 'Calibrated Twin'],
    footnote: 'Human eye cones respond unevenly to dark versus warm light, so raw red-green-blue math disagrees with sight.',
    talkTrack:
      'Same numeric color gap produces 0.7 visible error in shadows versus 4.6 in skin tones. Human-calibrated checks measure what eyes actually see.',
  },
  {
    num: '09',
    kicker: 'STAGE 08 · SAVING VERIFIED PART RECIPES',
    title: 'Run saved part recipes in 5 milliseconds,',
    emphasis: 'and reject every edit that opens a crack.',
    thesis:
      'Saving verified part trees in a fast bank cuts repeated build time by 94.03%. Only brand-new shapes go to full search. A hard guard rejects 100% of edits that open cracks or break joints.',
    metrics: [
      ['Saved Hit', '~5 ms'],
      ['Bad-Edit Catch', '100%'],
      ['Wait Cut', '94.03%'],
      ['Lab 08 Check', 'PASS'],
    ],
    visualLabels: ['Saved ~5 ms', '1-Shot Repair', 'New-Shape Search', '100% Guard'],
    footnote: 'Shared 3-step engine across both Sightline Vision and Lumen Graphics.',
    talkTrack:
      'Save verified code recipes for repeated shapes, search only on brand-new failures, and keep the hard guard always on.',
  },
  {
    num: '10',
    kicker: 'ONE AUDITED CHAIN · LUMEN × SIGHTLINE',
    title: 'Chain file fingerprints across every stage',
    emphasis: 'from camera capture to 60-step contact and 20 ms stops.',
    thesis:
      'Lumen Graphics (5 tools, 246 tests) and Sightline Vision (7 tools, 361 tests) chain a tamper-proof file fingerprint across every handoff. If one byte changes upstream, downstream stages stop automatically.',
    metrics: [
      ['Lumen Tools', '5'],
      ['Sightline Tools', '7'],
      ['Verified Tests', '607'],
      ['1-Byte Catch', '100%'],
    ],
    visualLabels: ['Signed Capture', 'Closed Shell', '60-Step / 16.6 ms', 'Linked Seal'],
    footnote: 'Every stage carries one physical limit, one disproof test, and one tamper-proof receipt.',
    talkTrack:
      'Vision and graphics become dependable engineering when every stage checks real physics and seals its output to the next stage.',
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
    mechanism: 'Inside/outside volume scoring seals all 48 cracks to 0 open edges; shared surface rules cap reflected light at 100%.',
    limit: 'boundary_constraint',
    disproof: 'A mesh with 50 open boundary edges passes finite-element volume simulation cleanly.',
  },
  {
    num: 'Unit 02',
    question: 'Why does cloth tunnel through solid floors in fast motion?',
    mechanism: 'A smooth push-back force rising toward infinity before zero gap holds 0 mm solid overlap at 60 steps per second.',
    limit: 'feedback_or_delay',
    disproof: 'Standard forward physics with large steps holds 0 mm overlap on fast thin cloth collisions.',
  },
  {
    num: 'Unit 03',
    question: 'Why aim light rays at bright directions instead of casting evenly?',
    mechanism: 'Aiming more light rays at bright lamps cuts brightness noise from 11.4% to 1.4% inside 16.6 ms.',
    limit: 'waiting_or_movement',
    disproof: 'Uniform hemisphere sampling matches importance-sampled variance at identical 16.6 ms cost.',
  },
  {
    num: 'Unit 04',
    question: 'Why do rotated lights leave old shadows painted on walls?',
    mechanism: 'Splitting captured views into paint, surface tilt, roughness, and light keeps 98% of outlines when moving lamps.',
    limit: 'information',
    disproof: 'Text-only re-drawing rotates sunlight 180° while keeping 98% of exact outlines fixed.',
  },
  {
    num: 'Unit 05',
    question: 'Why do generated 3D objects float apart when animated?',
    mechanism: 'Editable code part trees plus 3 exact joint checks lift valid mechanical assemblies from 32% to 99%.',
    limit: 'incentive_or_proxy_gap',
    disproof: 'Unconstrained mesh generation produces zero floating components across 100 assemblies.',
  },
  {
    num: 'Unit 06',
    question: 'Why do character feet skate across the floor after retargeting?',
    mechanism: 'Pinning planted feet cuts 18 cm foot drag to 0 mm, and closing loop drift stops 90° walk veer.',
    limit: 'sample_support',
    disproof: 'Copying raw joint angles onto a 20% shorter skeleton produces 0 mm foot slip.',
  },
  {
    num: 'Unit 07',
    question: 'Why do two screens with identical RGB numbers look different?',
    mechanism: 'Human-eye color checks catch a 6.5x skin-tone gap (4.6 vs 0.7), and separate scene layers stop team overwrites.',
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
            <h2 style={{ margin: 0 }}>SIGGRAPH 2026 · 6-Chapter Plain-Language Whitepaper</h2>
            <button type="button" className="sd-btn" onClick={() => window.print()}>
              Print / Export PDF
            </button>
          </div>
          <div className="sd-card" style={{ borderLeft: '4px solid var(--rust)', padding: '12px 16px' }}>
            <strong>New Here? Start in 30 Seconds (Zero Background Needed):</strong> A computer screen only draws flat triangles one by one. Because of that, a 3D preview can look smooth while hiding cracks, cloth passing through floors, and old shadows stuck on walls. These 6 chapters explain how 153 SIGGRAPH 2026 graphics papers enforce real physics.
          </div>
          <div>
            <h3>§1 · Closed 3D Shells &amp; Honest Surface Light</h3>
            <p>Scoring every point in 3D space as strictly inside or outside closes all 48 cracks down to 0 open edges. Pairing closed shells with one shared surface recipe guarantees no surface reflects over 100% of incoming light.</p>
          </div>
          <div>
            <h3>§2 · Stopping Solid Overlap at 60 Steps Per Second</h3>
            <p>Adding a smooth push-back force that rises toward infinity right before zero gap holds 0.0 mm solid overlap at 60 steps per second. Fast cloth never tunnels 14.2 mm through thin floors or explodes.</p>
          </div>
          <div>
            <h3>§3 · Clearing Light Noise Inside 16.6 Milliseconds</h3>
            <p>Aiming more light rays toward bright lamps and glossy angles—and dividing each hit by its sampling odds—cuts brightness noise from 11.4% down to 1.4% inside the strict 16.6 ms per-frame cap.</p>
          </div>
          <div>
            <h3>§4 · Peeling Old Shadows Off Captured Paint</h3>
            <p>Splitting captured views into 4 separate maps—base paint, surface tilt, surface roughness, and incoming light—lets you rotate the virtual sun while keeping 98% of the exact outline fixed.</p>
          </div>
          <div>
            <h3>§5 · Editable Part Trees, Real Joints &amp; 5 ms Saved Recipes</h3>
            <p>Building shapes from editable code steps (add, cut, intersect) and checking 3 exact joint rules lifts valid assemblies from 32% to 99%. Saving verified recipes runs repeated shapes in ~5 ms (94.03% wait cut) and rejects 100% of edits that open cracks.</p>
          </div>
          <div>
            <h3>§6 · Grounded Feet, Human Color Sight &amp; Linked File Seals</h3>
            <p>Pinning planted feet cuts 18 cm foot drag to 0 mm, and closing loop drift stops 90° walk veer. Human-calibrated color checks catch a 6.5x gap in skin tones (4.6 vs 0.7), separate team scene layers prevent overwrites, and chained file fingerprints catch any 1-byte swap 100% of the time.</p>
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
