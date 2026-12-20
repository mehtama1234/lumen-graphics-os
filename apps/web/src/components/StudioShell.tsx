import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Kbd } from '@mehtama1234/signal-desk-ui';
import { FileUpload } from '@mehtama1234/signal-desk-ui/inputs';
import type { UploadedFile } from '@mehtama1234/signal-desk-ui/inputs';
import {
  createAsset,
  fetchAssets,
  fetchHealth,
  fetchResearchTrace,
} from '../api/client';
import type { AssetKind, AssetSourceType, ProductName } from '../api/types';
import { useStudioStore } from '../store/useStudioStore';
import { ProvenanceInspector, gatePillClass } from './ProvenanceInspector';

const CommandPaletteModal = lazy(() =>
  import('./CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal })),
);

interface NavProductItem {
  to: string;
  product: ProductName;
  label: string;
  desc: string;
}

const NAV_ITEMS: NavProductItem[] = [
  { to: '/surface', product: 'surface', label: 'Surface', desc: 'Watertight SDF + OpenPBR' },
  { to: '/contact', product: 'contact', label: 'Contact', desc: '60 Hz IPC/MPM Solver' },
  { to: '/shader', product: 'shader', label: 'Shader', desc: 'SSE Progressive Relight' },
  { to: '/motion', product: 'motion', label: 'Motion', desc: 'FK Retarget + Loop Drift' },
  { to: '/twin', product: 'twin', label: 'Twin', desc: 'OpenUSD + ΔE2000 Interop' },
];

const PRODUCT_TO_KIND: Record<ProductName, AssetKind> = {
  surface: 'mesh',
  contact: 'scene',
  shader: 'material',
  motion: 'motion',
  twin: 'twin',
};

function productFromPathname(pathname: string): ProductName {
  if (pathname.startsWith('/contact')) return 'contact';
  if (pathname.startsWith('/shader')) return 'shader';
  if (pathname.startsWith('/motion')) return 'motion';
  if (pathname.startsWith('/twin')) return 'twin';
  return 'surface';
}

export const StudioShell: React.FC = () => {
  const location = useLocation();
  const [pinCounter, setPinCounter] = useState(1);
  const [uploadFiles, setUploadFiles] = useState<UploadedFile[]>([]);
  const [uploadNotice, setUploadNotice] = useState('');

  const {
    theme,
    toggleTheme,
    assets,
    setAssets,
    addAsset,
    activeAssetSha,
    selectAssetSha,
    activeGateStatus,
    activeGateEvaluations,
    activeBundle,
    inspectorOpen,
    setInspectorOpen,
    inspectorTab,
    setInspectorTab,
    setActiveProduct,
    highlightedPillar,
    commandPaletteOpen,
    setCommandPaletteOpen,
  } = useStudioStore();

  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandPaletteOpen(!useStudioStore.getState().commandPaletteOpen);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [setCommandPaletteOpen]);

  const activeProduct = useMemo(
    () => productFromPathname(location.pathname),
    [location.pathname],
  );

  useEffect(() => {
    setActiveProduct(activeProduct);
  }, [activeProduct, setActiveProduct]);

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => fetchHealth(signal),
    staleTime: 30_000,
    retry: false,
  });

  const assetsQuery = useQuery({
    queryKey: ['assets'],
    queryFn: ({ signal }) => fetchAssets(signal),
    staleTime: 30_000,
    retry: false,
  });

  useEffect(() => {
    if (assetsQuery.data && assetsQuery.data.length > 0) {
      setAssets(assetsQuery.data);
    }
  }, [assetsQuery.data, setAssets]);

  const traceQuery = useQuery({
    queryKey: ['research-trace', activeProduct],
    queryFn: ({ signal }) => fetchResearchTrace(activeProduct, signal),
    staleTime: 60_000,
    retry: false,
  });

  const pinAssetMutation = useMutation({
    mutationFn: () => {
      const idx = pinCounter;
      const kind = PRODUCT_TO_KIND[activeProduct];
      return createAsset({
        name: `Pinned ${activeProduct.toUpperCase()} Asset ${idx}`,
        kind,
        payload_text: `lumen-graphics-os:${activeProduct}:pinned-asset:${idx}`,
        openusd_uri: `usd://lumen/pinned/${activeProduct}-${idx}.usda`,
      });
    },
    onSuccess: (record) => {
      setPinCounter((c) => c + 1);
      addAsset(record);
    },
  });

  const uploadAsset = async (upload: UploadedFile) => {
    if (!upload.file || !upload.type) return;
    setUploadNotice('');
    setUploadFiles((current) => current.map((item) => item.id === upload.id ? { ...item, status: 'uploading', progress: 20 } : item));
    try {
      const encoded = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('The file could not be read.'));
        reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
        reader.readAsDataURL(upload.file as File);
      });
      const ext = upload.name.split('.').pop()?.toLowerCase() ?? '';
      const kind: AssetKind = ext === 'obj' ? 'mesh' : ['usda', 'usdc', 'usd', 'usdz', 'glb', 'gltf'].includes(ext) ? 'scene' : 'raw';
      const record = await createAsset({ name: upload.name, kind, content_base64: encoded, declared_source_type: upload.type as AssetSourceType });
      addAsset(record);
      selectAssetSha(record.payload_sha256);
      setUploadNotice(`${record.name} saved · ${record.payload_sha256.slice(0, 12)} · ${upload.type} declared`);
      setUploadFiles((current) => current.filter((item) => item.id !== upload.id));
    } catch (error) {
      setUploadFiles((current) => current.map((item) => item.id === upload.id ? { ...item, status: 'rejected', why: error instanceof Error ? error.message : 'Upload failed. Check backend connection and sign-in.' } : item));
    }
  };

  return (
    <div className="lm-shell">
      <header className="lm-topbar">
        <div className="lm-brand-group">
            <NavLink to="/" className="lm-brand-mark" aria-label="Lumen Studio overview">LM</NavLink>
          <div className="lm-brand-text">
            <h1 className="lm-brand-title">Lumen Studio</h1>
            <span className="lm-brand-sub" data-testid="topbar-worker-mode">
              Graphics OS · {healthQuery.data ? `${healthQuery.data.worker_mode} worker · v${healthQuery.data.version}` : healthQuery.isLoading ? 'connecting to backend…' : 'backend unavailable'}
            </span>
          </div>
        </div>

        <div className="lm-topbar-meta">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label="Open command palette"
            data-testid="command-palette-trigger"
          >
            Jump <Kbd>⌘K</Kbd>
          </Button>

          <span
            className="lm-sha-pill"
            title={`Active Asset SHA-256: ${activeAssetSha}`}
            data-testid="active-asset-sha"
          >
            <span className="lm-sha-prefix">SHA-256</span>{' '}
            <span>{activeAssetSha.slice(0, 12)}</span>
          </span>

          <span
            className={gatePillClass(activeGateStatus)}
            data-testid="gate-status-pill"
          >
            Gate: {activeGateStatus}
          </span>

          <Button
            type="button"
            variant="secondary"
            className="lm-mobile-only"
            onClick={() => setInspectorOpen(!inspectorOpen)}
            aria-expanded={inspectorOpen}
            data-testid="mobile-inspector-toggle"
          >
            {inspectorOpen ? 'Close Inspector' : 'Inspector'}
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={toggleTheme}
            aria-label={
              theme === 'research-light'
                ? 'Switch to dark theme'
                : 'Switch to light theme'
            }
            data-testid="theme-toggle"
          >
            {theme === 'research-light' ? 'Dark Theme' : 'Light Theme'}
          </Button>
        </div>
      </header>

      <div className="lm-workspace">
        <nav className="lm-left-rail" aria-label="Lumen Graphics OS Products">
          <div className="sd-card">
            <span className="sd-eyebrow">Products</span>
            <ul className="lm-nav-list">
              <li>
                <NavLink
                  to="/"
                  end
                  className={({ isActive }) => `lm-nav-link ${isActive ? 'lm-nav-link--active' : ''}`}
                  data-testid="nav-home"
                >
                  <span className="lm-nav-name">Overview</span>
                  <span className="lm-nav-desc">Platform home</span>
                </NavLink>
              </li>
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      `lm-nav-link ${isActive ? 'lm-nav-link--active' : ''}`
                    }
                    data-testid={`nav-${item.product}`}
                  >
                    <span className="lm-nav-name">{item.label}</span>
                    <span className="lm-nav-desc">{item.desc}</span>
                  </NavLink>
                </li>
              ))}
              <li>
                <NavLink
                  to="/procedural-csg"
                  className={({ isActive }) =>
                    `lm-nav-link ${isActive ? 'lm-nav-link--active' : ''}`
                  }
                  data-testid="nav-csg"
                >
                  <span className="lm-nav-name">CSG · ADR-004</span>
                  <span className="lm-nav-desc">Typed-Mate Workbench</span>
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/conference"
                  className={({ isActive }) =>
                    `lm-nav-link ${isActive ? 'lm-nav-link--active' : ''}`
                  }
                  data-testid="nav-conference"
                >
                  <span className="lm-nav-name">Conference 2026</span>
                  <span className="lm-nav-desc">Keynote · Whitepaper · Course</span>
                </NavLink>
              </li>
            </ul>
          </div>

          <div className="sd-card lm-asset-queue-desktop">
            <div className="lm-asset-header">
              <span className="sd-eyebrow">Asset Queue</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => pinAssetMutation.mutate()}
                disabled={pinAssetMutation.isPending}
                data-testid="pin-asset-btn"
              >
                {pinAssetMutation.isPending ? 'Pinning...' : '+ Pin Asset'}
              </Button>
            </div>
            <p className="sd-body-sm">Upload to the tenant-scoped backend CAS. Source category is operator-declared and included in the signed provenance manifest.</p>
            <FileUpload accept={['png', 'jpg', 'jpeg', 'webp', 'usda', 'usdc', 'usd', 'usdz', 'obj', 'glb', 'gltf']} maxMB={20} files={uploadFiles}
              onAdd={(added) => { setUploadFiles((current) => [...current, ...added]); added.filter((item) => item.status !== 'rejected').forEach((item) => void uploadAsset(item)); }}
              onRemove={(id) => setUploadFiles((current) => current.filter((item) => item.id !== id))}
              onRetype={(id, type) => setUploadFiles((current) => current.map((item) => item.id === id ? { ...item, type } : item))}
              zoneNote="Files up to 20 MB are stored in the backend content-addressed asset store." />
            {uploadNotice && <p role="status" className="sd-body-sm">{uploadNotice}</p>}
            {assetsQuery.isError && <p role="status" className="sd-body-sm">Backend asset service is unavailable. Check your connection or sign-in.</p>}
            <ul className="lm-asset-list" data-testid="asset-queue">
              {assets.map((asset) => {
                const isActive = asset.payload_sha256 === activeAssetSha;
                return (
                  <li key={asset.payload_sha256}>
                    <button
                      type="button"
                      className={`lm-asset-btn ${isActive ? 'lm-asset-btn--active' : ''}`}
                      onClick={() => selectAssetSha(asset.payload_sha256)}
                    >
                      <span className="lm-asset-label">{asset.name}</span>
                      <span className="lm-asset-sha">
                        {asset.payload_sha256.slice(0, 16)}...
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        <main className="lm-stage" data-testid="studio-center-stage">
          <Outlet />
        </main>

        <ProvenanceInspector
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          activeTab={inspectorTab}
          onTabChange={setInspectorTab}
          activeAssetSha={activeAssetSha}
          activeGateStatus={activeGateStatus}
          gateEvaluations={activeGateEvaluations}
          bundle={activeBundle}
          trace={traceQuery.data}
          highlightedPillar={highlightedPillar}
        />
      </div>

      {commandPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPaletteModal />
        </Suspense>
      )}
    </div>
  );
};
