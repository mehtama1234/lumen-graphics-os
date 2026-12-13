import React from 'react';
import type { FundamentalLimit } from '../api/types';

export type ProductConceptId =
  | 'surface'
  | 'contact'
  | 'shader'
  | 'motion'
  | 'twin'
  | 'csg';

export type PillarConceptId =
  | 'lab01'
  | 'lab02'
  | 'lab03'
  | 'lab04'
  | 'lab05'
  | 'lab06'
  | 'lab07'
  | 'lab08';

export type ConceptId = 'studio' | ProductConceptId | PillarConceptId;

export interface ProductConcept {
  id: ProductConceptId;
  title: string;
  whyQuestion: string;
  plainAnswer: string;
  fundamentalLimit: FundamentalLimit;
  disproofTest: string;
}

export const LIMIT_LABELS: Record<FundamentalLimit, string> = {
  information: 'Information',
  waiting_or_movement: 'Waiting or Movement',
  feedback_or_delay: 'Feedback or Delay',
  sample_support: 'Sample Support',
  boundary_constraint: 'Boundary Constraint',
  incentive_or_proxy_gap: 'Incentive or Proxy Gap',
};

export const PRODUCT_CONCEPTS: Record<ProductConceptId, ProductConcept> = {
  surface: {
    id: 'surface',
    title: 'Surface',
    whyQuestion:
      'Why can one photo never prove whether a dark shape is black paint or white chalk in shadow?',
    plainAnswer:
      'A single view mixes shape, light, and paint into one pixel. Multiple angles and an area lock separate them without shrinking the shell.',
    fundamentalLimit: 'information',
    disproofTest:
      'Fails if non_manifold_edges > 0 or brdf_energy_max > 1.0, or if one uncalibrated photo recovers true roughness under new light.',
  },
  contact: {
    id: 'contact',
    title: 'Contact',
    whyQuestion:
      'Why does fast cloth punch through a solid wall when a physics step waits too long?',
    plainAnswer:
      'Late pushes act on stale positions and turn tiny overlap into runaway bounce. A smooth contact barrier stops surfaces before they cross.',
    fundamentalLimit: 'boundary_constraint',
    disproofTest:
      'Fails if max_penetration_mm > 0.0 or energy_drift_pct > 1.0%, or if explicit stepping stays overlap-free at large timesteps.',
  },
  shader: {
    id: 'shader',
    title: 'Shader',
    whyQuestion:
      'Why does a room render look noisy unless light rays aim toward bright windows first?',
    plainAnswer:
      'Each frame has only 16.6 ms to read memory and trace rays. Guiding rays toward bright paths removes speckle before the budget runs out.',
    fundamentalLimit: 'waiting_or_movement',
    disproofTest:
      'Fails if frame_time_ms > 16.6 or flux_error_pct > 2.0%, or if uniform random rays clear indoor noise inside 16.6 ms.',
  },
  motion: {
    id: 'motion',
    title: 'Motion',
    whyQuestion:
      'Why do a tall character’s feet slide on the floor when copying a shorter actor’s walk?',
    plainAnswer:
      'Limbs form a linked chain, so raw angle copies miss the ground. Locking foot plants and 3D camera anchors stops stride and loop drift.',
    fundamentalLimit: 'feedback_or_delay',
    disproofTest:
      'Fails if foot_skate_mm_s > 15.0 or joint_violations > 0, or if raw angle copying stays floor-locked across 0.7x–1.4x scales.',
  },
  twin: {
    id: 'twin',
    title: 'Twin',
    whyQuestion:
      'Why can a digital twin score well on raw pixel error yet look wrong to human eyes?',
    plainAnswer:
      'Uniform pixel averages waste work outside your gaze and miss color shifts. Gaze-focused shading, layered scenes, and ΔE2000 gates match human vision.',
    fundamentalLimit: 'incentive_or_proxy_gap',
    disproofTest:
      'Fails if delta_e2000 > 2.0, or if uniform pixel averages predict human color match across lighting changes.',
  },
  csg: {
    id: 'csg',
    title: 'Procedural CSG',
    whyQuestion:
      'Why do generated 3D parts float apart or fail to print when built without typed joints?',
    plainAnswer:
      'Unchecked scripts can run unsafe code or leave orphan parts floating. A strict syntax sandbox, typed joints, and shell checks keep assemblies solid.',
    fundamentalLimit: 'boundary_constraint',
    disproofTest:
      'Fails if any forbidden AST op runs, any part is disconnected, non_manifold_edges > 0, or brdf_energy_max > 1.0.',
  },
};

interface ConceptSvgProps {
  id: ConceptId;
  label: string;
  className?: string;
}

export const ConceptSvg: React.FC<ConceptSvgProps> = ({ id, label, className }) => {
  return (
    <svg
      viewBox="0 0 120 68"
      role="img"
      aria-label={label}
      className={className ? `lm-concept-svg ${className}` : 'lm-concept-svg'}
      data-testid={`concept-svg-${id}`}
    >
      <rect
        x="1"
        y="1"
        width="118"
        height="66"
        rx="8"
        fill="var(--sd-surface-alt)"
        stroke="var(--sd-border)"
        strokeWidth="1"
      />
      {renderArtwork(id)}
    </svg>
  );
};

function renderArtwork(id: ConceptId): React.ReactNode {
  switch (id) {
    case 'studio':
      return (
        <>
          <rect
            x="10"
            y="20"
            width="22"
            height="28"
            rx="4"
            fill="var(--sd-surface)"
            stroke="var(--sd-ink)"
            strokeWidth="1.4"
          />
          <line x1="15" y1="29" x2="27" y2="29" stroke="var(--sd-muted)" strokeWidth="1.4" />
          <line x1="15" y1="35" x2="24" y2="35" stroke="var(--sd-muted)" strokeWidth="1.4" />
          <line x1="32" y1="34" x2="43" y2="34" stroke="var(--sd-accent-1)" strokeWidth="1.5" />
          {[46, 53, 60, 67, 74, 81].map((x, idx) => (
            <rect
              key={x}
              x={x}
              y={idx % 2 === 0 ? 15 : 21}
              width="4"
              height={idx % 2 === 0 ? 38 : 26}
              rx="2"
              fill={idx % 2 === 0 ? 'var(--sd-accent-1)' : 'var(--sd-accent-2)'}
            />
          ))}
          <line x1="85" y1="34" x2="94" y2="34" stroke="var(--sd-ok)" strokeWidth="1.5" />
          <circle
            cx="103"
            cy="34"
            r="10"
            fill="var(--sd-surface)"
            stroke="var(--sd-ok)"
            strokeWidth="1.8"
          />
          <path
            d="M98.5 34.5 L101.8 37.8 L107.8 30.5"
            fill="none"
            stroke="var(--sd-ok)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );

    case 'surface':
    case 'lab04':
      return (
        <>
          <circle
            cx="64"
            cy="35"
            r="18"
            fill="var(--sd-accent-soft)"
            stroke="var(--sd-accent-1)"
            strokeWidth="1.8"
          />
          <ellipse
            cx="64"
            cy="35"
            rx="18"
            ry="6.5"
            fill="none"
            stroke="var(--sd-accent-2)"
            strokeWidth="1.1"
            strokeDasharray="3 2"
          />
          <circle cx="58" cy="29" r="3.5" fill="var(--sd-surface)" />
          <line x1="16" y1="16" x2="48" y2="29" stroke="var(--sd-ink)" strokeWidth="1.4" />
          <line x1="16" y1="52" x2="48" y2="41" stroke="var(--sd-accent-1)" strokeWidth="1.4" />
          <circle cx="15" cy="16" r="3" fill="var(--sd-ink)" />
          <circle cx="15" cy="52" r="3" fill="var(--sd-accent-1)" />
          <path
            d="M92 22 L106 22 L106 46 L92 46 Z"
            fill="var(--sd-surface)"
            stroke="var(--sd-ok)"
            strokeWidth="1.4"
          />
          <line x1="95" y1="30" x2="103" y2="30" stroke="var(--sd-ok)" strokeWidth="1.4" />
          <line x1="95" y1="38" x2="101" y2="38" stroke="var(--sd-muted)" strokeWidth="1.4" />
        </>
      );

    case 'lab01':
      return (
        <>
          <polygon
            points="32,16 50,26 44,48 20,48 14,26"
            fill="var(--sd-surface)"
            stroke="var(--sd-danger)"
            strokeWidth="1.4"
            strokeDasharray="3 2"
          />
          <line x1="56" y1="34" x2="68" y2="34" stroke="var(--sd-muted)" strokeWidth="1.5" />
          <polygon
            points="92,15 108,26 102,50 82,50 76,26"
            fill="var(--sd-accent-soft)"
            stroke="var(--sd-ok)"
            strokeWidth="1.8"
          />
          <circle cx="92" cy="34" r="2.5" fill="var(--sd-ok)" />
        </>
      );

    case 'contact':
    case 'lab02':
      return (
        <>
          <rect
            x="16"
            y="20"
            width="28"
            height="28"
            rx="5"
            fill="var(--sd-accent-soft)"
            stroke="var(--sd-accent-1)"
            strokeWidth="1.6"
          />
          <line
            x1="54"
            y1="10"
            x2="54"
            y2="58"
            stroke="var(--sd-ok)"
            strokeWidth="1.8"
            strokeDasharray="4 2"
          />
          <rect
            x="64"
            y="20"
            width="28"
            height="28"
            rx="5"
            fill="var(--sd-surface)"
            stroke="var(--sd-ink)"
            strokeWidth="1.6"
          />
          <path
            d="M44 34 L50 34 M64 34 L58 34"
            stroke="var(--sd-ok)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <line x1="98" y1="24" x2="108" y2="44" stroke="var(--sd-danger)" strokeWidth="1.5" />
          <line x1="108" y1="24" x2="98" y2="44" stroke="var(--sd-danger)" strokeWidth="1.5" />
        </>
      );

    case 'shader':
    case 'lab03':
      return (
        <>
          <rect
            x="12"
            y="14"
            width="10"
            height="40"
            rx="2"
            fill="var(--sd-accent-1)"
          />
          <line x1="22" y1="22" x2="80" y2="34" stroke="var(--sd-accent-1)" strokeWidth="1.6" />
          <line x1="22" y1="34" x2="80" y2="34" stroke="var(--sd-accent-1)" strokeWidth="1.8" />
          <line x1="22" y1="46" x2="80" y2="34" stroke="var(--sd-accent-2)" strokeWidth="1.4" />
          <line
            x1="22"
            y1="20"
            x2="66"
            y2="14"
            stroke="var(--sd-muted)"
            strokeWidth="1"
            strokeDasharray="2 3"
          />
          <circle
            cx="84"
            cy="34"
            r="7"
            fill="var(--sd-surface)"
            stroke="var(--sd-ink)"
            strokeWidth="1.6"
          />
          <rect x="98" y="16" width="10" height="36" rx="2" fill="var(--sd-surface)" stroke="var(--sd-border-strong)" strokeWidth="1.1" />
          <rect x="100" y="26" width="6" height="24" rx="1" fill="var(--sd-ok)" />
        </>
      );

    case 'motion':
    case 'lab06':
      return (
        <>
          <line x1="12" y1="54" x2="108" y2="54" stroke="var(--sd-border-strong)" strokeWidth="1.8" />
          <circle cx="42" cy="18" r="4" fill="var(--sd-accent-1)" />
          <path
            d="M42 22 L52 37 L44 52"
            fill="none"
            stroke="var(--sd-ink)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="44" cy="54" r="3.5" fill="var(--sd-ok)" />
          <path
            d="M72 34 A15 15 0 1 1 87 49"
            fill="none"
            stroke="var(--sd-accent-2)"
            strokeWidth="1.6"
          />
          <circle cx="87" cy="49" r="3" fill="var(--sd-ok)" />
        </>
      );

    case 'lab05':
      return (
        <>
          <ellipse
            cx="60"
            cy="34"
            rx="34"
            ry="18"
            fill="none"
            stroke="var(--sd-accent-1)"
            strokeWidth="1.6"
          />
          <circle cx="26" cy="34" r="3.5" fill="var(--sd-ink)" />
          <circle cx="60" cy="16" r="3.5" fill="var(--sd-accent-2)" />
          <circle cx="94" cy="34" r="3.5" fill="var(--sd-ink)" />
          <circle cx="60" cy="52" r="4" fill="var(--sd-ok)" />
          <line x1="60" y1="20" x2="60" y2="48" stroke="var(--sd-border-strong)" strokeWidth="1" strokeDasharray="2 2" />
        </>
      );

    case 'twin':
    case 'lab07':
      return (
        <>
          <circle cx="38" cy="34" r="20" fill="none" stroke="var(--sd-border-strong)" strokeWidth="1.2" strokeDasharray="3 2" />
          <circle cx="38" cy="34" r="12" fill="var(--sd-accent-soft)" stroke="var(--sd-accent-2)" strokeWidth="1.4" />
          <circle cx="38" cy="34" r="4.5" fill="var(--sd-accent-1)" />
          <rect x="72" y="16" width="34" height="9" rx="2" fill="var(--sd-surface)" stroke="var(--sd-ink)" strokeWidth="1.3" />
          <rect x="72" y="29" width="34" height="9" rx="2" fill="var(--sd-accent-soft)" stroke="var(--sd-accent-1)" strokeWidth="1.3" />
          <rect x="72" y="42" width="34" height="9" rx="2" fill="var(--sd-surface)" stroke="var(--sd-ok)" strokeWidth="1.4" />
        </>
      );

    case 'lab08':
      return (
        <>
          <rect x="14" y="18" width="32" height="32" rx="4" fill="var(--sd-accent-soft)" stroke="var(--sd-accent-1)" strokeWidth="1.4" />
          <circle cx="24" cy="28" r="2.5" fill="var(--sd-accent-1)" />
          <circle cx="36" cy="30" r="2.5" fill="var(--sd-accent-2)" />
          <circle cx="30" cy="40" r="2.5" fill="var(--sd-ink)" />
          <path d="M52 34 L68 34" stroke="var(--sd-ok)" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="74" y="18" width="32" height="32" rx="4" fill="var(--sd-surface)" stroke="var(--sd-ok)" strokeWidth="1.6" />
          <circle cx="90" cy="34" r="7" fill="none" stroke="var(--sd-ok)" strokeWidth="1.5" />
          <circle cx="90" cy="34" r="2.5" fill="var(--sd-ok)" />
        </>
      );

    case 'csg':
      return (
        <>
          <rect x="14" y="22" width="22" height="24" rx="4" fill="var(--sd-surface)" stroke="var(--sd-ink)" strokeWidth="1.5" />
          <rect x="49" y="14" width="22" height="18" rx="4" fill="var(--sd-accent-soft)" stroke="var(--sd-accent-1)" strokeWidth="1.5" />
          <rect x="49" y="38" width="22" height="18" rx="4" fill="var(--sd-surface)" stroke="var(--sd-accent-2)" strokeWidth="1.5" />
          <line x1="36" y1="30" x2="49" y2="23" stroke="var(--sd-accent-1)" strokeWidth="1.6" />
          <line x1="36" y1="38" x2="49" y2="47" stroke="var(--sd-accent-2)" strokeWidth="1.6" />
          <path
            d="M84 22 L96 17 L108 22 L108 36 C108 44 96 50 96 50 C96 50 84 44 84 36 Z"
            fill="var(--sd-surface)"
            stroke="var(--sd-ok)"
            strokeWidth="1.6"
          />
          <path
            d="M91 34 L94.5 37.5 L101.5 29.5"
            fill="none"
            stroke="var(--sd-ok)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );
  }
}

interface ProductWhyBannerProps {
  concept: ProductConcept;
}

export const ProductWhyBanner: React.FC<ProductWhyBannerProps> = ({ concept }) => (
  <div className="lm-why-banner" data-testid={`why-banner-${concept.id}`}>
    <ConceptSvg
      id={concept.id}
      label={`${concept.title} conceptual diagram`}
      className="lm-why-banner-svg"
    />
    <div className="lm-why-banner-copy">
      <p className="lm-why-question">{concept.whyQuestion}</p>
      <p className="lm-why-answer">{concept.plainAnswer}</p>
      <div className="lm-why-meta">
        <span className="sd-pill">
          Limit: {LIMIT_LABELS[concept.fundamentalLimit]} ({concept.fundamentalLimit})
        </span>
        <span className="lm-why-disproof">
          <strong>Disproof boundary:</strong> {concept.disproofTest}
        </span>
      </div>
    </div>
  </div>
);
