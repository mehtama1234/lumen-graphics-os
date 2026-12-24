import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Kbd } from '@mehtama1234/signal-desk-ui';
import { SIGGRAPH_2026_PILLARS } from '../api/fixtures';
import { useStudioStore } from '../store/useStudioStore';

export interface CommandPaletteItem {
  id: string;
  group: 'Overview' | 'Lumen Products' | 'Workbenches' | 'SIGGRAPH 2026 Research Pillars';
  title: string;
  subtitle: string;
  route: string;
  badge: string;
  keywords: string;
  pillarSlug?: string;
}

const STATIC_ITEMS: CommandPaletteItem[] = [
  {
    id: 'home',
    group: 'Overview',
    title: 'Home — Lumen Platform Overview',
    subtitle: 'Connected workspace overview, BYO asset upload, and research index',
    route: '/',
    badge: 'Home',
    keywords: 'home overview platform start index',
  },
  {
    id: 'surface',
    group: 'Lumen Products',
    title: 'Surface — Watertight SDF & OpenPBR',
    subtitle: 'Area-locked Laplacian meshing and multi-angle BRDF separation',
    route: '/surface',
    badge: 'Product 01',
    keywords: 'surface mesh sdf brdf openpbr watertight geometry',
  },
  {
    id: 'contact',
    group: 'Lumen Products',
    title: 'Contact — 60 Hz IPC/MPM Solver',
    subtitle: 'Real-time WebSocket contact barrier vs Explicit Euler oscilloscope',
    route: '/contact',
    badge: 'Product 02',
    keywords: 'contact physics ipc mpm euler barrier 60hz oscilloscope',
  },
  {
    id: 'shader',
    group: 'Lumen Products',
    title: 'Shader — SSE Progressive Relighting',
    subtitle: 'Defensive mixture importance sampling and 16.6 ms frame-budget HUD',
    route: '/shader',
    badge: 'Product 03',
    keywords: 'shader relight sse path tracing importance sampling 16.6ms',
  },
  {
    id: 'motion',
    group: 'Lumen Products',
    title: 'Motion — FK Retarget & Loop Drift',
    subtitle: 'Floor-locked forward kinematics and 3D-memory loop anchoring',
    route: '/motion',
    badge: 'Product 04',
    keywords: 'motion fk retarget floor lock loop drift avatar',
  },
  {
    id: 'twin',
    group: 'Lumen Products',
    title: 'Twin — OpenUSD, ΔE2000 & Sightline Interop',
    subtitle: 'Foveated shading, perceptual color fidelity, and canonical bundle interop',
    route: '/twin',
    badge: 'Product 05',
    keywords: 'twin openusd deltae sightline interop foveated digital twin',
  },
  {
    id: 'csg',
    group: 'Workbenches',
    title: 'Procedural CSG Workbench (ADR-004)',
    subtitle: 'AST-sandboxed CSG scripts, typed mates, manifold & BRDF energy gate',
    route: '/procedural-csg',
    badge: 'ADR-004',
    keywords: 'csg procedural adr-004 typed mate peg_in_socket hinge_axis planar_flush coaxial ast',
  },
  {
    id: 'guide',
    group: 'Workbenches',
    title: 'Scale Model (/guide)',
    subtitle: 'Exploded architecture diagram, six invariants, and pinned codebase evidence',
    route: '/guide',
    badge: 'Guide',
    keywords: 'guide scale model architecture invariants evidence diagram',
  },
  {
    id: 'guide-queue',
    group: 'Workbenches',
    title: 'Live Bundle Queue (/guide/queue)',
    subtitle: 'Run pinned assets through all five backend pipelines and inspect gate receipts',
    route: '/guide/queue',
    badge: 'Guide Queue',
    keywords: 'guide queue live bundle runner pipeline receipts',
  },
];

const PILLAR_ITEMS: CommandPaletteItem[] = SIGGRAPH_2026_PILLARS.map((pillar) => ({
  id: pillar.id,
  group: 'SIGGRAPH 2026 Research Pillars',
  title: `${pillar.labId}: ${pillar.title}`,
  subtitle: `${pillar.subtheme} · limit: ${pillar.limit}`,
  route: pillar.route,
  badge: pillar.product.toUpperCase(),
  keywords: `${pillar.id} ${pillar.labId} ${pillar.slug} ${pillar.title} ${pillar.subtheme} ${pillar.product} ${pillar.limit} siggraph`,
  pillarSlug: pillar.slug,
}));

export const ALL_COMMAND_ITEMS: CommandPaletteItem[] = [...STATIC_ITEMS, ...PILLAR_ITEMS];

const GROUP_ORDER: CommandPaletteItem['group'][] = [
  'Overview',
  'Lumen Products',
  'Workbenches',
  'SIGGRAPH 2026 Research Pillars',
];

export const CommandPaletteModal: React.FC = () => {
  const navigate = useNavigate();
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    setHighlightedPillar,
    setInspectorTab,
    setInspectorOpen,
  } = useStudioStore();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_COMMAND_ITEMS;
    return ALL_COMMAND_ITEMS.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    );
  }, [query]);

  const groupedItems = useMemo(() => {
    const groups: Array<{ group: CommandPaletteItem['group']; items: CommandPaletteItem[] }> = [];
    for (const group of GROUP_ORDER) {
      const items = filteredItems.filter((item) => item.group === group);
      if (items.length > 0) {
        groups.push({ group, items });
      }
    }
    return groups;
  }, [filteredItems]);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [commandPaletteOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const selectItem = (item: CommandPaletteItem) => {
    setCommandPaletteOpen(false);
    if (item.pillarSlug) {
      setHighlightedPillar(item.pillarSlug);
      setInspectorTab('receipt');
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setInspectorOpen(true);
      }
    } else {
      setHighlightedPillar(null);
    }
    navigate(item.route);
  };

  if (!commandPaletteOpen) {
    return null;
  }

  const handleDialogKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setCommandPaletteOpen(false);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex((idx) => (idx + 1) % filteredItems.length);
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex((idx) => (idx - 1 + filteredItems.length) % filteredItems.length);
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const target = filteredItems[activeIndex];
      if (target) {
        selectItem(target);
      }
    }
  };

  let runningFlatIndex = -1;

  return (
    <div
      className="lm-cmd-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setCommandPaletteOpen(false);
        }
      }}
    >
      <div
        className="lm-cmd-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Lumen Studio Command Palette"
        data-testid="command-palette-dialog"
        onKeyDown={handleDialogKeyDown}
      >
        <div className="lm-cmd-header">
          <input
            ref={inputRef}
            type="text"
            className="sd-input lm-cmd-input"
            placeholder="Jump to Home, 5 Lumen products, ADR-004 CSG, or 8 SIGGRAPH 2026 pillars..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter studio routes and SIGGRAPH 2026 pillars"
            data-testid="command-palette-input"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setCommandPaletteOpen(false)}
            aria-label="Close command palette"
          >
            Esc
          </Button>
        </div>

        <div
          className="lm-cmd-list"
          role="listbox"
          aria-label="Command palette destinations"
          data-testid="command-palette-list"
        >
          {groupedItems.length === 0 ? (
            <p className="lm-cmd-empty">No matching destinations or SIGGRAPH pillars.</p>
          ) : (
            groupedItems.map(({ group, items }) => (
              <div key={group} className="lm-cmd-group">
                <div className="sd-combo__group">{group}</div>
                {items.map((item) => {
                  runningFlatIndex += 1;
                  const idx = runningFlatIndex;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      className={`lm-cmd-item ${isActive ? 'lm-cmd-item--active' : ''}`}
                      data-testid={`cmd-item-${item.id}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectItem(item)}
                    >
                      <span className="lm-cmd-item-main">
                        <span className="lm-cmd-item-title">{item.title}</span>
                        <span className="lm-cmd-item-sub">{item.subtitle}</span>
                      </span>
                      <span className="sd-badge">{item.badge}</span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="lm-cmd-footer">
          <span className="lm-cmd-hint">
            <Kbd>↑</Kbd> <Kbd>↓</Kbd> navigate · <Kbd>Enter</Kbd> jump · <Kbd>Esc</Kbd> close
          </span>
          <span className="lm-cmd-hint">{filteredItems.length} destinations</span>
        </div>
      </div>
    </div>
  );
};
