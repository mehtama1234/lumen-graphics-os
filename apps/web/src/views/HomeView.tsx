import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileUpload } from '@mehtama1234/signal-desk-ui/inputs';
import type { UploadedFile } from '@mehtama1234/signal-desk-ui/inputs';
import { createAsset, fetchAssets, fetchHealth } from '../api/client';
import type { AssetKind, AssetSourceType } from '../api/types';
import { useStudioStore } from '../store/useStudioStore';
import './home.css';

const PRODUCTS = [
  { path: '/surface', number: '01', title: 'Surface', name: 'Reconstruct geometry', body: 'Build watertight surfaces and inspect area, topology, and material response.', label: 'Geometry · OpenPBR' },
  { path: '/contact', number: '02', title: 'Contact', name: 'Simulate interaction', body: 'Run contact dynamics with live telemetry and safety gates.', label: 'Physics · 60 Hz stream' },
  { path: '/shader', number: '03', title: 'Shader', name: 'Relight materials', body: 'Explore progressive relighting with streamed convergence and energy checks.', label: 'Materials · SSE' },
  { path: '/motion', number: '04', title: 'Motion', name: 'Retarget movement', body: 'Evaluate floor lock, joint constraints, and loop drift for motion assets.', label: 'Animation · FK' },
  { path: '/twin', number: '05', title: 'Twin', name: 'Verify a digital twin', body: 'Check OpenUSD composition, perceptual color, and Sightline interoperability.', label: 'Interop · OpenUSD' },
];

function fileKind(name: string): AssetKind {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'obj') return 'mesh';
  if (['usda', 'usdc', 'usd', 'usdz', 'glb', 'gltf'].includes(ext ?? '')) return 'scene';
  return 'raw';
}

export const HomeView: React.FC = () => {
  const navigate = useNavigate();
  const { addAsset, selectAssetSha } = useStudioStore();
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

  return <section className="lm-home" aria-label="Lumen platform overview">
    <section className="lm-home-hero" aria-labelledby="home-title">
      <div className="lm-home-hero-copy">
        <span className="sd-eyebrow">Lumen Graphics OS · Visual systems workbench</span>
        <h2 id="home-title">From source asset to<br /><em>verified visual output.</em></h2>
        <p>One connected workspace for geometry, physical interaction, materials, motion, and digital twins. Every run carries measurable gates and traceable evidence.</p>
        <div className="lm-home-actions">
          <Link className="lm-home-primary" to="/surface">Open the studio <span aria-hidden="true">↗</span></Link>
          <a className="lm-home-secondary" href="#workflows">Explore workflows</a>
        </div>
      </div>
      <div className="lm-home-hero-art" aria-hidden="true">
        <div className="lm-orbit lm-orbit-a" /><div className="lm-orbit lm-orbit-b" />
        <div className="lm-core-shape"><span>LM</span></div>
        <span className="lm-art-label lm-art-label-a">GEOMETRY</span><span className="lm-art-label lm-art-label-b">PHYSICS</span><span className="lm-art-label lm-art-label-c">PROVENANCE</span>
      </div>
      <div className={`lm-backend-status ${health.data ? 'is-live' : ''}`} role="status">
        <span className="lm-status-dot" />
        {health.data ? `Backend connected · ${health.data.worker_mode} worker` : health.isLoading ? 'Connecting to backend…' : 'Backend unavailable · check sign-in or service URL'}
      </div>
    </section>

    <section id="workflows" className="lm-home-section">
      <div className="lm-home-section-head"><div><span className="sd-eyebrow">Five connected workflows</span><h3>Choose a stage of the pipeline</h3></div><span className="lm-home-index">01 — 05</span></div>
      <div className="lm-product-grid">{PRODUCTS.map((product) => <Link className="lm-product-card" to={product.path} key={product.path}>
        <span className="lm-product-number">{product.number}</span><span className="lm-product-label">{product.label}</span>
        <h4>{product.title}</h4><strong>{product.name}</strong><p>{product.body}</p><span className="lm-product-link">Open workflow <span aria-hidden="true">↗</span></span>
      </Link>)}</div>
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
