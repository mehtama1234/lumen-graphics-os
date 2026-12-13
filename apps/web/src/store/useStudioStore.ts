import { create } from 'zustand';
import { GOLDEN_ASSET_FALLBACKS } from '../api/fixtures';
import type {
  AssetRecord,
  EvidenceBundle,
  GateEvaluation,
  GateStatus,
  InspectorTab,
  ProductName,
  ProductResponse,
  ThemeMode,
} from '../api/types';

interface StudioState {
  theme: ThemeMode;
  activeProduct: ProductName;
  assets: AssetRecord[];
  activeAssetSha: string;
  activeGateStatus: GateStatus;
  activeGateEvaluations: GateEvaluation[];
  activeBundle: EvidenceBundle | null;
  activeCacheHit: boolean;
  inspectorOpen: boolean;
  inspectorTab: InspectorTab;
  highlightedPillar: string | null;
  commandPaletteOpen: boolean;

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setActiveProduct: (product: ProductName) => void;
  setAssets: (assets: AssetRecord[]) => void;
  addAsset: (asset: AssetRecord) => void;
  selectAssetSha: (sha: string) => void;
  setProductResult: (response: ProductResponse) => void;
  setLiveGateStatus: (status: GateStatus) => void;
  setInspectorOpen: (open: boolean) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setHighlightedPillar: (slug: string | null) => void;
  setCommandPaletteOpen: (open: boolean) => void;
}

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
  }
}

export const useStudioStore = create<StudioState>((set) => ({
  theme: 'research-light',
  activeProduct: 'surface',
  assets: [],
  activeAssetSha: GOLDEN_ASSET_FALLBACKS.surface.input_sha256,
  activeGateStatus: 'PASS',
  activeGateEvaluations: [],
  activeBundle: null,
  activeCacheHit: false,
  inspectorOpen: false,
  inspectorTab: 'provenance',
  highlightedPillar: null,
  commandPaletteOpen: false,

  setTheme: (theme) => {
    applyThemeToDocument(theme);
    set({ theme });
  },

  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode =
        state.theme === 'research-light' ? 'research-dark' : 'research-light';
      applyThemeToDocument(next);
      return { theme: next };
    }),

  setActiveProduct: (product) => set({ activeProduct: product }),

  setAssets: (assets) =>
    set((state) => ({
      assets,
      activeAssetSha:
        state.activeAssetSha ||
        assets[0]?.payload_sha256 ||
        GOLDEN_ASSET_FALLBACKS.surface.input_sha256,
    })),

  addAsset: (asset) =>
    set((state) => {
      const exists = state.assets.some((a) => a.payload_sha256 === asset.payload_sha256);
      const nextAssets = exists ? state.assets : [asset, ...state.assets];
      return {
        assets: nextAssets,
        activeAssetSha: asset.payload_sha256,
      };
    }),

  selectAssetSha: (sha) => set({ activeAssetSha: sha }),

  setProductResult: (response) =>
    set({
      activeProduct: response.product,
      activeGateStatus: response.gate_status,
      activeGateEvaluations: response.gate_evaluations,
      activeBundle: response.evidence_bundle,
      activeCacheHit: response.cache_hit,
      activeAssetSha: response.evidence_bundle.input_sha256,
    }),

  setLiveGateStatus: (status) => set({ activeGateStatus: status }),

  setInspectorOpen: (open) => set({ inspectorOpen: open }),

  setInspectorTab: (tab) => set({ inspectorTab: tab }),

  setHighlightedPillar: (slug) => set({ highlightedPillar: slug }),

  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
}));
