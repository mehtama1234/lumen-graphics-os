import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileUpload } from '@mehtama1234/signal-desk-ui/inputs';
import type { UploadedFile } from '@mehtama1234/signal-desk-ui/inputs';
import { createAsset, fetchAssets, fetchHealth } from '../api/client';
import { SIGGRAPH_2026_PILLARS } from '../api/fixtures';
import type { AssetKind, AssetSourceType } from '../api/types';
import {
  ConceptSvg,
  LIMIT_LABELS,
  PRODUCT_CONCEPTS,
  type PillarConceptId,
  type ProductConceptId,
} from '../components/ConceptExplainer';
import { useStudioStore } from '../store/useStudioStore';
import './home.css';

const PRODUCTS: Array<{
  id: ProductConceptId;
  path: string;
  number: string;
  title: string;
  name: string;
  label: string;
}> = [
  { id: 'surface', path: '/surface', number: '01', title: 'Surface', name: 'Reconstruct geometry', label: 'Geometry · OpenPBR' },
  { id: 'contact', path: '/contact', number: '02', title: 'Contact', name: 'Simulate interaction', label: 'Physics · 60 Hz stream' },
  { id: 'shader', path: '/shader', number: '03', title: 'Shader', name: 'Relight materials', label: 'Materials · SSE' },
  { id: 'motion', path: '/motion', number: '04', title: 'Motion', name: 'Retarget movement', label: 'Animation · FK' },
  { id: 'twin', path: '/twin', number: '05', title: 'Twin', name: 'Verify a digital twin', label: 'Interop · OpenUSD' },
  { id: 'csg', path: '/procedural-csg', number: '06', title: 'Procedural CSG', name: 'Assemble typed parts', label: 'ADR-004 · AST Sandbox' },
];

function fileKind(name: string): AssetKind {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'obj') return 'mesh';
  if (['usda', 'usdc', 'usd', 'usdz', 'glb', 'gltf'].includes(ext ?? '')) return 'scene';
  return 'raw';
}

export const HomeView: React.FC = () => {
  const navigate = useNavigate();
  const {
    addAsset,
    selectAssetSha,
    setCommandPaletteOpen,
    setHighlightedPillar,
    setInspectorTab,
  } = useStudioStore();
  const health = useQuery({ queryKey: ['health'], queryFn: ({ signal }) => fetchHealth(signal), retry: false, staleTime: 30_000 });
  const assets = useQuery({ queryKey: ['assets'], queryFn: ({ signal }) => fetchAssets(signal), retry: false, staleTime: 30_000 });
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [notice, setNotice] = useState('');

  const upload = async (item: UploadedFile) => {
    if (!item.file || !item.type) return;
    setFiles((current) => current.map((file) => file.id === item.id ? { ...file, status: 'uploading', progress: 20 } : file));
    try {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read this file.'));
        reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
        reader.readAsDataURL(item.file as File);
      });
      const record = await createAsset({ name: item.name, kind: fileKind(item.name), content_base64: content, declared_source_type: item.type as AssetSourceType });
      addAsset(record);
      selectAssetSha(record.payload_sha256);
      setNotice(`${record.name} is stored and ready · SHA-256 ${record.payload_sha256.slice(0, 12)}`);
      setFiles((current) => current.filter((file) => file.id !== item.id));
      await assets.refetch();
    } catch (error) {
      setFiles((current) => current.map((file) => file.id === item.id ? { ...file, status: 'rejected', why: error instanceof Error ? error.message : 'Upload failed. Check backend connection and sign-in.' } : file));
    }
  };

  return <section className="lm-home" aria-label="Lumen platform overview" data-testid="home-view">
    <section className="lm-home-hero" aria-labelledby="home-title">
      <div className="lm-home-hero-copy">
        <span className="sd-eyebrow">Lumen Graphics OS · Visual systems workbench</span>
        <h2 id="home-title">From source asset to<br /><em>verified visual output.</em></h2>
        <p className="lm-home-why-lead">
          <strong>Why do 3D assets look right in one tool yet tear, slide, or drift in another?</strong>{' '}
          Hidden limits in shape, contact, light, motion, and color break silently without physical gates. Lumen checks every run against signed receipts before output ships.
        </p>
        <div className="lm-home-actions">
          <Link className="lm-home-primary" to="/surface">Open the studio <span aria-hidden="true">↗</span></Link>
          <Link className="lm-home-secondary" to="/procedural-csg">Procedural CSG (ADR-004) <span aria-hidden="true">↗</span></Link>
          <Link className="lm-home-secondary" to="/guide">Scale Model (/guide) <span aria-hidden="true">↗</span></Link>
          <button type="button" className="lm-home-secondary lm-home-cmd-btn" onClick={() => setCommandPaletteOpen(true)}>
            Command Palette (⌘K)
          </button>
        </div>
      </div>
      <div className="lm-home-hero-art">
        <ConceptSvg
          id="studio"
          label="Lumen Studio pipeline from source asset through six physical gates to a signed receipt"
          className="lm-home-hero-svg"
        />
        <span className="lm-art-label lm-art-label-a">GEOMETRY</span>
        <span className="lm-art-label lm-art-label-b">PHYSICS</span>
        <span className="lm-art-label lm-art-label-c">PROVENANCE</span>
      </div>
      <div className={`lm-backend-status ${health.data ? 'is-live' : ''}`} role="status">
        <span className="lm-status-dot" />
        {health.data ? `Backend connected · ${health.data.worker_mode} worker` : health.isLoading ? 'Connecting to backend…' : 'Backend unavailable · check sign-in or service URL'}
      </div>
    </section>

    <section id="workflows" className="lm-home-section">
      <div className="lm-home-section-head"><div><span className="sd-eyebrow">Six connected workflows</span><h3>Choose a stage of the pipeline</h3></div><span className="lm-home-index">01 — 06</span></div>
      <div className="lm-product-grid">{PRODUCTS.map((product) => {
        const concept = PRODUCT_CONCEPTS[product.id];
        return <Link className="lm-product-card" to={product.path} key={product.path} data-testid={`home-card-${product.id}`}>
          <div className="lm-product-card-top">
            <span className="lm-product-number">{product.number}</span>
            <span className="lm-product-label">{product.label}</span>
          </div>
          <ConceptSvg
            id={product.id}
            label={`${product.title} conceptual diagram`}
            className="lm-product-card-svg"
          />
          <h4>{product.title}</h4>
          <strong>{concept.whyQuestion}</strong>
          <p>{concept.plainAnswer}</p>
          <span className="sd-pill lm-product-limit-pill">
            Limit: {LIMIT_LABELS[concept.fundamentalLimit]} ({concept.fundamentalLimit})
          </span>
          <p className="lm-product-disproof">
            <strong>Disproof:</strong> {concept.disproofTest}
          </p>
          <span className="lm-product-link">Open workflow <span aria-hidden="true">↗</span></span>
        </Link>;
      })}</div>
    </section>

    <section className="lm-home-section" aria-label="SIGGRAPH 2026 Research Pillars">
      <div className="lm-home-section-head"><div><span className="sd-eyebrow">SIGGRAPH 2026 Research Grounding</span><h3>Eight pinned research pillars</h3></div><span className="lm-home-index">LAB 01 — LAB 08</span></div>
      <div className="lm-pillar-strip">
        {SIGGRAPH_2026_PILLARS.map((pillar) => (
          <button
            key={pillar.id}
            type="button"
            className="lm-pillar-chip"
            data-testid={`home-pillar-${pillar.id}`}
            onClick={() => {
              setHighlightedPillar(pillar.slug);
              setInspectorTab('receipt');
              navigate(pillar.route);
            }}
          >
            <div className="lm-pillar-chip-head">
              <span className="lm-product-number">{pillar.labId}</span>
              <span className="sd-pill">Limit: {pillar.limit}</span>
            </div>
            <ConceptSvg
              id={pillar.id as PillarConceptId}
              label={`${pillar.labId} ${pillar.title} diagram`}
              className="lm-pillar-svg"
            />
            <strong>{pillar.title}</strong>
            <p className="lm-pillar-why">{pillar.whyQuestion}</p>
            <p className="lm-pillar-answer">{pillar.plainAnswer}</p>
            <small className="lm-pillar-disproof">
              <strong>Disproof:</strong> {pillar.disproofTest}
            </small>
          </button>
        ))}
      </div>
    </section>

    <section className="lm-home-lower">
      <div className="lm-home-upload sd-card">
        <span className="sd-eyebrow">Bring your own source</span><h3>Start with an asset</h3>
        <p>Upload a supported image, mesh, or scene file. It is stored in the tenant-scoped content-addressed store; source category is your declaration and is included in the signed provenance manifest.</p>
        <FileUpload accept={['png', 'jpg', 'jpeg', 'webp', 'usda', 'usdc', 'usd', 'usdz', 'obj', 'glb', 'gltf']} maxMB={20} files={files}
          onAdd={(added) => { setFiles((current) => [...current, ...added]); added.filter((item) => item.status !== 'rejected').forEach((item) => void upload(item)); }}
          onRemove={(id) => setFiles((current) => current.filter((item) => item.id !== id))}
          onRetype={(id, type) => setFiles((current) => current.map((item) => item.id === id ? { ...item, type } : item))}
          zoneNote="Up to 20 MB per file. Supported formats are listed above." />
        {notice && <p className="lm-home-notice" role="status">{notice}</p>}
      </div>
      <div className="lm-home-assets sd-card">
        <div className="lm-home-section-head"><div><span className="sd-eyebrow">Backend asset library</span><h3>Recent assets</h3></div><span className="lm-home-count">{assets.data?.length ?? '—'}</span></div>
        {assets.isError ? <p role="status" className="lm-home-muted">Asset service unavailable. Sign in or check the configured backend URL.</p> : assets.isLoading ? <p className="lm-home-muted">Loading assets…</p> : assets.data?.length ? <ul>{assets.data.slice(0, 5).map((asset) => <li key={asset.payload_sha256}><button onClick={() => { selectAssetSha(asset.payload_sha256); navigate('/surface'); }}><span><strong>{asset.name}</strong><small>{asset.kind} · {asset.payload_sha256.slice(0, 12)}</small></span><span aria-hidden="true">↗</span></button></li>)}</ul> : <p className="lm-home-muted">No assets yet. Upload one to begin, or open a workflow to explore the seeded fixtures.</p>}
        <Link to="/surface" className="lm-assets-link">Go to asset queue <span aria-hidden="true">→</span></Link>
      </div>
    </section>
  </section>;
};
